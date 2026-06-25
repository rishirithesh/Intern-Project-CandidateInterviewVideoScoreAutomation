// app/api/evaluate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import { createWriteStream } from "fs";
import { pipeline } from "stream/promises";
import { Readable } from "stream";
import path from "path";
import os from "os";
import { runPythonAnalysis } from "@/lib/python-runner";
import { evaluateWithLLM } from "@/lib/llm-evaluator";
import type { FullEvaluation } from "@/types/evaluation";

function normalizeDuration(primary: unknown, fallback: unknown): number {
  const parsedPrimary = Number(primary);
  if (Number.isFinite(parsedPrimary) && parsedPrimary > 0) {
    return Math.round(parsedPrimary * 10) / 10;
  }

  const parsedFallback = Number(fallback);
  if (Number.isFinite(parsedFallback) && parsedFallback > 0) {
    return Math.round(parsedFallback * 10) / 10;
  }

  return 0;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 3600; // 60 min
const MAX_VIDEO_BYTES = 1.5 * 1024 * 1024 * 1024; // 1.5 GB

export async function POST(req: NextRequest) {
  const startTime = Date.now();

  // Parse multipart form data
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("video") as File | null;
  if (!file) {
    return NextResponse.json({ error: "No video file provided" }, { status: 400 });
  }

  // Validate file type and size
  const allowedTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo", "video/mpeg"];
  if (!allowedTypes.includes(file.type) && !file.name.match(/\.(mp4|webm|mov|avi|mkv)$/i)) {
    return NextResponse.json({ error: "Invalid file type. Please upload a video file." }, { status: 400 });
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return NextResponse.json({ error: "Video size exceeds 1.5GB limit." }, { status: 413 });
  }

  // Save to temp file
  const ext = file.name.split(".").pop() || "mp4";
  const tempPath = path.join(os.tmpdir(), `video_eval_${Date.now()}.${ext}`);

  try {
    // Convert the browser File's ReadableStream to a Node Readable (cast to any to satisfy TS)
    // This streams the upload directly to disk without buffering the entire file in memory.
    // Fallback: if fromWeb is not available, this will throw and be caught below.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const webStream: any = (file as any).stream ? (file as any).stream() : null;
    if (!webStream) throw new Error("File streaming not supported in this environment");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fileStream = Readable.fromWeb(webStream as any) as any;
    const outStream = createWriteStream(tempPath);
    await pipeline(fileStream, outStream);
  } catch (error) {
    return NextResponse.json({ error: "Failed to save video file" }, { status: 500 });
  }

  let pythonMs = 0;
  let llmMs = 0;

  try {
    // Step 1: Python analysis
    const pythonStart = Date.now();
    // Run Python analysis but guard with a timeout to avoid hanging the request.
    // If python analysis fails or times out, continue with conservative defaults
    // so the LLM can still run (less accurate) instead of failing the whole request.
    let analysisResult: any = null;
    try {
      const pythonPromise = runPythonAnalysis(tempPath);
      analysisResult = await Promise.race([
        pythonPromise,
        new Promise((_, reject) => setTimeout(() => reject(new Error("Python analysis timeout after 180000ms")), 180000)),
      ]);
      pythonMs = Date.now() - pythonStart;
      console.log("[evaluate] Python analysis completed", { pythonMs });
    } catch (pyErr) {
      pythonMs = Date.now() - pythonStart;
      console.error("[evaluate] Python analysis failed or timed out:", String(pyErr));
      // Conservative fallback analysis result — usable by the LLM evaluator
      analysisResult = {
        transcript: "",
        duration: 0,
        detected_language: null,
        audio_metrics: {
          speech_rate_wpm: 0,
          average_pause_duration: 0,
          pause_frequency: 0,
          filler_word_count: 0,
          pitch_variance: 0,
          pitch_mean_hz: 0,
          energy_variance: 0,
          energy_mean: 0,
          monotony_score: 0,
          speaking_consistency: 0,
          total_words: 0,
          audio_duration_seconds: 0,
          error: String(pyErr),
        },
        video_metrics: {
          face_visibility_percentage: 0,
          eye_contact_percentage: 0,
          head_movement_score: 0,
          posture_stability_score: 0,
          lighting_score: 0,
          background_quality_score: 0,
          distraction_score: 0,
          frames_analyzed: 0,
          face_detected_frames: 0,
          error: String(pyErr),
        },
        error: String(pyErr),
      } as any;
      console.log("[evaluate] Continuing with fallback analysis result so LLM can run");
    }

    const durationSeconds = normalizeDuration(
      analysisResult.duration,
      analysisResult.audio_metrics.audio_duration_seconds
    );

    const hasMetrics =
      analysisResult.audio_metrics &&
      analysisResult.video_metrics &&
      (analysisResult.audio_metrics.audio_duration_seconds > 0 || analysisResult.video_metrics.frames_analyzed > 0);

    if (!analysisResult.transcript && !hasMetrics) {
      return NextResponse.json(
        { error: `Analysis failed: ${analysisResult.error || "No transcript or metrics available."}` },
        { status: 500 }
      );
    }

    if (analysisResult.duration !== durationSeconds) {
      console.warn("Normalized duration from analysis result", {
        original: analysisResult.duration,
        audio_duration_seconds: analysisResult.audio_metrics.audio_duration_seconds,
        normalized: durationSeconds,
      });
    }

    // Step 2: LLM evaluation (guarded by a timeout)
    const llmStart = Date.now();
    console.log("[evaluate] Starting LLM evaluation");
    const llmPromise = evaluateWithLLM(
      analysisResult.transcript,
      analysisResult.audio_metrics,
      analysisResult.video_metrics,
      durationSeconds
    );
    const evaluation = (await Promise.race([
      llmPromise,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("LLM evaluation timeout after 180000ms")), 180000)),
    ])) as import("@/types/evaluation").EvaluationResult;
    llmMs = Date.now() - llmStart;
    console.log("[evaluate] LLM evaluation completed", { llmMs });

    const result: FullEvaluation = {
      video_filename: file.name,
      processed_at: new Date().toISOString(),
      duration_seconds: durationSeconds,
      transcript: analysisResult.transcript,
      detected_language: analysisResult.detected_language,
      audio_metrics: analysisResult.audio_metrics,
      video_metrics: analysisResult.video_metrics,
      evaluation,
      processing_metadata: {
        python_analysis_ms: pythonMs,
        llm_evaluation_ms: llmMs,
        total_ms: Date.now() - startTime,
      },
    };

    return NextResponse.json(result);
  } catch (err) {
    console.error("Evaluation error:", err);
    return NextResponse.json(
      { error: String(err instanceof Error ? err.message : err) },
      { status: 500 }
    );
  } finally {
    // Cleanup temp file
    try {
      await unlink(tempPath);
    } catch {}
  }
}
