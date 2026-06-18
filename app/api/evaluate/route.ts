// app/api/evaluate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { writeFile, unlink } from "fs/promises";
import path from "path";
import os from "os";
import { runPythonAnalysis } from "@/lib/python-runner";
import { evaluateWithLLM } from "@/lib/llm-evaluator";
import type { FullEvaluation } from "@/types/evaluation";

export const maxDuration = 600; // 10 min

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

  // Validate file type
  const allowedTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo", "video/mpeg"];
  if (!allowedTypes.includes(file.type) && !file.name.match(/\.(mp4|webm|mov|avi|mkv)$/i)) {
    return NextResponse.json({ error: "Invalid file type. Please upload a video file." }, { status: 400 });
  }

  // Save to temp file
  const ext = file.name.split(".").pop() || "mp4";
  const tempPath = path.join(os.tmpdir(), `video_eval_${Date.now()}.${ext}`);

  try {
    const bytes = await file.arrayBuffer();
    await writeFile(tempPath, Buffer.from(bytes));
  } catch {
    return NextResponse.json({ error: "Failed to save video file" }, { status: 500 });
  }

  let pythonMs = 0;
  let llmMs = 0;

  try {
    // Step 1: Python analysis
    const pythonStart = Date.now();
    const analysisResult = await runPythonAnalysis(tempPath);
    pythonMs = Date.now() - pythonStart;

    if (analysisResult.error && !analysisResult.transcript) {
      return NextResponse.json(
        { error: `Analysis failed: ${analysisResult.error}` },
        { status: 500 }
      );
    }

    // Step 2: LLM evaluation
    const llmStart = Date.now();
    const evaluation = await evaluateWithLLM(
      analysisResult.transcript,
      analysisResult.audio_metrics,
      analysisResult.video_metrics,
      analysisResult.duration
    );
    llmMs = Date.now() - llmStart;

    const result: FullEvaluation = {
      video_filename: file.name,
      processed_at: new Date().toISOString(),
      duration_seconds: analysisResult.duration,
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
