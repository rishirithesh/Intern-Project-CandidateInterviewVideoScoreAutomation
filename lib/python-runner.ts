// lib/python-runner.ts
import { spawn } from "child_process";
import path from "path";
import type { PythonAnalysisResult } from "@/types/evaluation";

export async function runPythonAnalysis(
  videoPath: string
): Promise<PythonAnalysisResult> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(process.cwd(), "scripts", "analyze.py");

    const proc = spawn("python3", [scriptPath, videoPath], {
      timeout: 300_000, // 5 min timeout
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (d: Buffer) => {
      stdout += d.toString();
    });

    proc.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
    });

    proc.on("close", () => {
      if (!stdout.trim()) {
        reject(new Error(`Python analysis produced no output. stderr: ${stderr.slice(0, 500)}`));
        return;
      }
      try {
        // Find JSON in output
        const jsonStart = stdout.indexOf("{");
        const jsonEnd = stdout.lastIndexOf("}");
        if (jsonStart === -1 || jsonEnd === -1) {
          reject(new Error(`No JSON found in Python output: ${stdout.slice(0, 200)}`));
          return;
        }
        const jsonStr = stdout.slice(jsonStart, jsonEnd + 1);
        const result = JSON.parse(jsonStr) as PythonAnalysisResult;
        resolve(result);
      } catch (e) {
        reject(new Error(`Failed to parse Python output: ${e}. Raw: ${stdout.slice(0, 200)}`));
      }
    });

    proc.on("error", (err) => {
      reject(new Error(`Failed to spawn Python: ${err.message}`));
    });
  });
}
