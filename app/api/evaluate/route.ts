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

function buildCorsHeaders(req: NextRequest) {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean);
  const origin = req.headers.get("origin");
  const isAllowedOrigin = origin ? allowedOrigins.includes(origin) : false;

  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  if (isAllowedOrigin) {
    headers["Access-Control-Allow-Origin"] = origin!;
    headers["Vary"] = "Origin";
  }

  return headers;
}

function jsonResponse(body: unknown, init: Parameters<typeof NextResponse.json>[1] = {}, headers: Record<string, string>) {
  return NextResponse.json(body, { ...init, headers: { ...(init.headers || {}), ...headers } });
}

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

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  let tempPath: string | null = null;
  const responseHeaders = buildCorsHeaders(req);

  try {
    // Parse multipart form data
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch (error) {
      console.error("[evaluate] Form data parsing failed:", error);
      return jsonResponse({ error: "Invalid form data" }, { status: 400 }, responseHeaders);
    }

    const file = formData.get("video") as File | null;
    if (!file) {
      return jsonResponse({ error: "No video file provided" }, { status: 400 }, responseHeaders);
    }

    // Validate file type and size
    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo", "video/mpeg"];
    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(mp4|webm|mov|avi|mkv)$/i)) {
      return jsonResponse({ error: "Invalid file type. Please upload a video file." }, { status: 400 }, responseHeaders);
    }
    if (file.size > MAX_VIDEO_BYTES) {
      return jsonResponse({ error: "Video size exceeds 1.5GB limit." }, { status: 413 }, responseHeaders);
    }

    // Save to temp file
    const ext = file.name.split(".").pop() || "mp4";
    tempPath = path.join(os.tmpdir(), `video_eval_${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`);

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
      console.log("[evaluate] Video file saved:", { tempPath, size: file.size });
    } catch (error) {
      console.error("[evaluate] File save failed:", error);
      return jsonResponse({ error: "Failed to save video file" }, { status: 500 }, responseHeaders);
    }

    let pythonMs = 0;
    let llmMs = 0;

    try {
      // Step 1: Python analysis
      const pythonStart = Date.now();
      let analysisResult: any = null;
      try {
        const pythonPromise = runPythonAnalysis(tempPath);
        analysisResult = await Promise.race([
          pythonPromise,
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error("Python analysis timeout after 180000ms")), 180_000)
          ),
        ]);
        pythonMs = Date.now() - pythonStart;
        console.log("[evaluate] Python analysis completed", { pythonMs, hasTranscript: !!analysisResult.transcript });
      } catch (pyErr) {
        pythonMs = Date.now() - pythonStart;
        const errMsg = String(pyErr);
        console.error("[evaluate] Python analysis failed or timed out:", errMsg);
        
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
            error: errMsg.slice(0, 200),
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
            error: errMsg.slice(0, 200),
          },
          error: errMsg,
        } as any;
        console.log("[evaluate] Using fallback analysis, continuing with LLM evaluation");
      }

      const durationSeconds = normalizeDuration(
        analysisResult.duration,
        analysisResult.audio_metrics?.audio_duration_seconds
      );

      const hasMetrics =
        analysisResult.audio_metrics &&
        analysisResult.video_metrics &&
        (analysisResult.audio_metrics.audio_duration_seconds > 0 || analysisResult.video_metrics.frames_analyzed > 0);

      // Only reject if we have absolutely nothing (no metrics AND no duration)
      // Allow LLM to run with fallback data even if Python analysis failed
      if (!hasMetrics && durationSeconds === 0) {
        console.error("[evaluate] Cannot proceed: no metrics and no duration from any source");
        return jsonResponse(
          { error: `Analysis failed: ${analysisResult.error || "No video metrics or duration available"}` },
          { status: 500 },
          responseHeaders
        );
      }

      if (analysisResult.error) {
        console.warn("[evaluate] Analysis had errors but continuing with partial data:", analysisResult.error);
      }

      if (analysisResult.duration !== durationSeconds) {
        console.warn("[evaluate] Normalized duration from analysis result", {
          original: analysisResult.duration,
          audio_duration_seconds: analysisResult.audio_metrics?.audio_duration_seconds,
          normalized: durationSeconds,
        });
      }

      // Step 2: LLM evaluation (guarded by a timeout)
      const llmStart = Date.now();
      console.log("[evaluate] Starting LLM evaluation");
      let evaluation: import("@/types/evaluation").EvaluationResult;
      
      try {
        const llmPromise = evaluateWithLLM(
          analysisResult.transcript,
          analysisResult.audio_metrics,
          analysisResult.video_metrics,
          durationSeconds
        );
        evaluation = (await Promise.race([
          llmPromise,
          new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error("LLM evaluation timeout after 120000ms")), 120_000)
          ),
        ])) as import("@/types/evaluation").EvaluationResult;
        llmMs = Date.now() - llmStart;
        console.log("[evaluate] LLM evaluation completed", { llmMs });
      } catch (llmErr) {
        llmMs = Date.now() - llmStart;
        const errMsg = String(llmErr);
        console.error("[evaluate] LLM evaluation failed:", errMsg);
        
        // Return a helpful error with partial results
        return jsonResponse(
          {
            error: "LLM evaluation failed. This may be due to Ollama not responding. Make sure Ollama is running.",
            details: errMsg.slice(0, 300),
            suggestion: "Try setting OLLAMA_CPU_ONLY=true to disable GPU discovery timeout issues",
          },
          { status: 503 },
          responseHeaders
        );
      }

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

      console.log("[evaluate] Evaluation complete", { 
        filename: file.name,
        totalTime: `${Date.now() - startTime}ms`,
      });
      return jsonResponse(result, {}, responseHeaders);
    } catch (err) {
      console.error("[evaluate] Evaluation error:", err);
      const msg = err instanceof Error ? err.message : String(err);
      return jsonResponse(
        { error: msg, suggestion: "Check server logs for details" },
        { status: 500 },
        responseHeaders
      );
    }
  } catch (err) {
    console.error("[evaluate] Unexpected error:", err);
    const msg = err instanceof Error ? err.message : String(err);
    return jsonResponse({ error: msg }, { status: 500 }, responseHeaders);
  } finally {
    // Cleanup temp file
    if (tempPath) {
      try {
        await unlink(tempPath);
        console.log("[evaluate] Cleaned up temp file:", tempPath);
      } catch (cleanupErr) {
        console.warn("[evaluate] Failed to clean up temp file:", tempPath, cleanupErr);
        // Non-fatal, continue
      }
    }
  }
}
