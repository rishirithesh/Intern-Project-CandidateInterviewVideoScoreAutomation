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
        timeout: 180_000, // 3 min hard timeout
      });

      let stdout = "";
      let stderr = "";

      console.log(`[python-runner] spawn ${command} ${scriptPath} "${videoPath}"`);

      proc.stdout.on("data", (d: Buffer) => {
        stdout += d.toString();
        // Stream partial output to server logs for debugging (trim large output)
        try {
          const s = d.toString();
          if (s.includes("progress")) {
            console.log("[python-runner progress]", s.slice(0, 500));
          }
        } catch {}
      });

      proc.stderr.on("data", (d: Buffer) => {
        stderr += d.toString();
        try {
          const s = d.toString();
          if (s.includes("progress") || s.includes("error") || s.includes("Error")) {
            console.log("[python-runner]", s.slice(0, 500));
          }
        } catch {}
      });

      // Watchdog: kill process if it exceeds 175s (gives time for cleanup, less than 180s route timeout)
      const watchdog = setTimeout(() => {
        try {
          proc.kill("SIGKILL");
        } catch {}
        reject(new Error(`Python analysis process killed by watchdog after 175000ms`));
      }, 175_000);

      proc.on("close", (code, signal) => {
        clearTimeout(watchdog);
        const parsePayload = (content: string) => {
          const jsonStart = content.indexOf("{");
          const jsonEnd = content.lastIndexOf("}");
          if (jsonStart === -1 || jsonEnd === -1) {
            return null;
          }
          const jsonStr = content.slice(jsonStart, jsonEnd + 1);
          try {
            const parsed = JSON.parse(jsonStr);
            console.log("[python-runner] Successfully parsed JSON from output");
            return parsed as PythonAnalysisResult;
          } catch (e) {
            const err = String(e);
            console.warn("[python-runner] JSON parse error:", err.slice(0, 150));
            // Try cleaning up common issues
            try {
              const cleaned = jsonStr
                .replace(/,\s*([\}\]])/g, "$1") // trailing commas
                .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3') // unquoted keys
                .replace(/'/g, '"'); // single quotes to double
              const parsed = JSON.parse(cleaned);
              console.log("[python-runner] JSON parse succeeded after cleanup");
              return parsed as PythonAnalysisResult;
            } catch {
              console.warn("[python-runner] Cleanup failed, giving up on this output");
              return null;
            }
          }
        };

        // Try stdout first
        const stdoutResult = parsePayload(stdout);
        if (stdoutResult) {
          console.log("[python-runner] Successfully parsed stdout result");
          resolve(stdoutResult);
          return;
        }

        // Try stderr
        const stderrResult = parsePayload(stderr);
        if (stderrResult) {
          console.log("[python-runner] Successfully parsed stderr result");
          resolve(stderrResult);
          return;
        }

        // Neither worked
        if (!stdout.trim() && !stderr.trim()) {
          reject(new Error(`Python script produced no output (exit=${code} signal=${signal})`));
          return;
        }

        const stderrSnip = stderr.slice(0, 300).trim();
        const stdoutSnip = stdout.slice(0, 300).trim();
        const message = `Python analysis failed: exit=${code} signal=${signal}. stderr="${stderrSnip}" stdout="${stdoutSnip}"`;
        
        if (code !== 0) {
          reject(new Error(message));
          return;
        }

        reject(new Error(`No valid JSON found in Python output. ${message}`));
      });

      proc.on("error", (err) => {
        clearTimeout(watchdog);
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
