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
    const analysisResult = await runPythonAnalysis(tempPath);
    pythonMs = Date.now() - pythonStart;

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

    // Step 2: LLM evaluation
    const llmStart = Date.now();
    const evaluation = await evaluateWithLLM(
      analysisResult.transcript,
      analysisResult.audio_metrics,
      analysisResult.video_metrics,
      durationSeconds
    );
    llmMs = Date.now() - llmStart;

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
