// lib/python-runner.ts
import { spawn } from "child_process";
import path from "path";
import type { PythonAnalysisResult } from "@/types/evaluation";

export async function runPythonAnalysis(
  videoPath: string
): Promise<PythonAnalysisResult> {
  const scriptPath = path.join(process.cwd(), "scripts", "analyze.py");
  const pythonCommands = process.platform === "win32"
    ? ["python", "py", "python3"]
    : ["python3", "python"];

  async function runCommand(command: string): Promise<PythonAnalysisResult> {
    return new Promise((resolve, reject) => {
      const proc = spawn(command, [scriptPath, videoPath], {
        timeout: 1_200_000, // 20 min timeout
      });

      let stdout = "";
      let stderr = "";

      proc.stdout.on("data", (d: Buffer) => {
        stdout += d.toString();
      });

      proc.stderr.on("data", (d: Buffer) => {
        stderr += d.toString();
      });

      proc.on("close", (code, signal) => {
        const parsePayload = (content: string) => {
          const jsonStart = content.indexOf("{");
          const jsonEnd = content.lastIndexOf("}");
          if (jsonStart === -1 || jsonEnd === -1) {
            return null;
          }
          const jsonStr = content.slice(jsonStart, jsonEnd + 1);
          try {
            return JSON.parse(jsonStr) as PythonAnalysisResult;
          } catch {
            return null;
          }
        };

        const stdoutResult = parsePayload(stdout);
        if (stdoutResult) {
          resolve(stdoutResult);
          return;
        }

        const stderrResult = parsePayload(stderr);
        if (stderrResult) {
          resolve(stderrResult);
          return;
        }

        if (!stdout.trim() && !stderr.trim()) {
          reject(new Error(`Python analysis produced no output. command=${command} exit=${code ?? signal}.`));
          return;
        }

        const message = `Python analysis failed: command=${command} exit=${code ?? signal}. stderr=${stderr.slice(0, 500)} stdout=${stdout.slice(0, 500)}`;
        if (code !== 0) {
          reject(new Error(message));
          return;
        }

        reject(new Error(`No JSON found in Python output. ${message}`));
      });

      proc.on("error", (err) => {
        reject(err);
      });
    });
  }

  let lastError: Error | null = null;
  for (const command of pythonCommands) {
    try {
      return await runCommand(command);
    } catch (error) {
      if (error instanceof Error && /ENOENT/.test(error.message)) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }

  throw new Error(`Unable to run Python. Tried commands: ${pythonCommands.join(", ")}. ${lastError?.message || "Unknown error."}`);
}
