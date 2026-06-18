"use client";
import Image from "next/image";
import { useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import BrandingShell from "@/components/ui/branding-shell";
import type { FullEvaluation } from "@/types/evaluation";

type UploadState = "idle" | "uploading" | "analyzing" | "error";

const STAGES = [
  { key: "extracting", label: "Extracting audio track with MoviePy" },
  { key: "transcribing", label: "Transcribing speech with Faster-Whisper" },
  { key: "audio", label: "Analyzing audio metrics with Librosa" },
  { key: "video", label: "Analyzing video with OpenCV + MediaPipe Face Mesh" },
  { key: "llm", label: "Evaluating content with Qwen2.5VL:3B via Ollama" },
  { key: "finalizing", label: "Generating structured assessment report" },
];

export default function HomePage() {
  const [state, setState] = useState<UploadState>("idle");
  const [error, setError] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const progressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleFile = (f: File) => {
    if (!f.type.startsWith("video/") && !f.name.match(/\.(mp4|webm|mov|avi|mkv)$/i)) {
      setError("Please upload a video file (MP4, WebM, MOV, AVI)");
      return;
    }
    setFile(f);
    setError("");
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  }, []);

  const simulateProgress = () => {
    const stageDurations = [8, 30, 10, 20, 60, 5];
    const total = stageDurations.reduce((a, b) => a + b, 0);
    let elapsed = 0;

    const tick = () => {
      elapsed += 0.5;
      let stageStart = 0;
      let currentStage = 0;
      for (let i = 0; i < stageDurations.length; i++) {
        if (elapsed >= stageStart + stageDurations[i]) {
          stageStart += stageDurations[i];
          currentStage = i + 1;
        } else {
          break;
        }
      }
      currentStage = Math.min(currentStage, STAGES.length - 1);
      setStageIdx(currentStage);
      setProgress(Math.min(94, (elapsed / total) * 100));
      progressRef.current = setTimeout(tick, 500);
    };
    progressRef.current = setTimeout(tick, 500);
  };

  const handleSubmit = async () => {
    if (!file) return;
    setState("analyzing");
    setError("");
    setStageIdx(0);
    setProgress(0);
    simulateProgress();

    const formData = new FormData();
    formData.append("video", file);

    try {
      const res = await fetch("/api/evaluate", { method: "POST", body: formData });
      if (progressRef.current) clearTimeout(progressRef.current);
      setProgress(100);

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const data: FullEvaluation = await res.json();
      sessionStorage.setItem("eval_result", JSON.stringify(data));
      router.push("/results");
    } catch (err) {
      if (progressRef.current) clearTimeout(progressRef.current);
      setState("error");
      setError(String(err instanceof Error ? err.message : err));
    }
  };

  const formatBytes = (b: number) =>
    b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;

  const isAnalyzing = state === "analyzing";

  return (
    <BrandingShell
      headerLabel="Vid-Eval"
    >
      <div className="mx-auto w-full max-w-4xl">
        {/* Hero Section */}
        <div className="mb-12 text-center">
          <div className="inline-block mb-6 p-4 rounded-2xl border border-slate-800/50 bg-slate-900/30 backdrop-blur-sm mx-auto">
            <Image
              src="/logo.png"
              alt="Agilisium"
              width={420}
              height={180}
              className="w-full max-w-[420px] sm:max-w-[360px] h-auto object-contain"
              priority
            />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold text-white mb-4 leading-tight">
            Candidate Video <span className="text-indigo-400">Evaluation</span>
          </h1>
          <p className="text-lg text-slate-300 mb-8 max-w-2xl mx-auto leading-relaxed">
            Upload candidate interview videos to generate comprehensive AI-powered evaluation reports with audio, visual, and communication analysis.
          </p>
        </div>

        {/* Main Content */}
        {!isAnalyzing ? (
          <div className="space-y-8">
            {/* Upload Zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200 ${
                dragging ? "border-indigo-500 bg-indigo-950/20" :
                file ? "border-indigo-600/50 bg-indigo-950/10" :
                "border-slate-700 hover:border-slate-500 hover:bg-slate-900/30"
              }`}
            >
              <input 
                ref={fileInputRef} 
                type="file" 
                accept="video/*" 
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} 
              />
              
              {file ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-indigo-900/50 flex items-center justify-center border border-indigo-700/50">
                    <svg className="w-6 h-6 text-indigo-400" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-white">{file.name}</p>
                    <p className="text-sm text-slate-400">{formatBytes(file.size)}</p>
                  </div>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setFile(null); }}
                    className="text-xs text-slate-500 hover:text-red-400 transition-colors mt-2"
                  >
                    Change file
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-slate-800 flex items-center justify-center">
                    <svg className="w-6 h-6 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-white">Drop your video here</p>
                    <p className="text-sm text-slate-400 mt-1">or click to browse</p>
                    <p className="text-xs text-slate-500 mt-2">MP4, WebM, MOV, AVI supported</p>
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="bg-red-950/50 border border-red-900/50 rounded-lg p-4 text-red-200 text-sm">
                <p className="font-semibold mb-1">Upload Error</p>
                <p>{error}</p>
              </div>
            )}

            {file && (
              <button 
                onClick={handleSubmit}
                className="w-full bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-semibold py-3.5 rounded-lg transition-colors text-base shadow-lg shadow-indigo-900/20"
              >
                Start Evaluation →
              </button>
            )}

            {!file && (
              <div className="grid md:grid-cols-2 gap-6 pt-4">
                <div className="rounded-lg border border-slate-800/50 bg-slate-900/30 p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded bg-indigo-900/50 flex items-center justify-center text-indigo-400">
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z"/><path fillRule="evenodd" d="M4 5a2 2 0 012-2 1 1 0 000 2h1a1 1 0 100-2h-1a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2h-1a1 1 0 100 2h1a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V5z" clipRule="evenodd"/></svg>
                    </div>
                    <div>
                      <h3 className="font-semibold text-white text-sm mb-1">Multi-Modal Analysis</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">Audio, visual, and language evaluation in one comprehensive report</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800/50 bg-slate-900/30 p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded bg-emerald-900/50 flex items-center justify-center text-emerald-400">
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 3.062v6.757a1 1 0 01-.940 1.059 48.005 48.005 0 01-5.674.576c-1.890 0-3.744-.341-5.674-.576A1 1 0 012.455 15.99V9.517c0-1.583.845-2.974 2.11-3.744a3.066 3.066 0 00.524-1.318zM5 9.517c0 .596.347 1.11.868 1.435a24.046 24.046 0 005.064 0c.521-.325.868-.839.868-1.435V9.062c0-.596-.347-1.11-.868-1.435a24.046 24.046 0 00-5.064 0c-.521.325-.868.839-.868 1.435v.455z" clipRule="evenodd"/></svg>
                    </div>
                    <div>
                      <h3 className="font-semibold text-white text-sm mb-1">Recruiter-Ready Reports</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">Clean scoring and insights designed for hiring teams</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-slate-900/50 border border-slate-800/50 rounded-lg p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              <div className="font-semibold text-white">Analyzing {file?.name}...</div>
            </div>
            <div className="mb-6">
              <div className="flex justify-between text-xs text-slate-400 mb-2">
                <span>Overall progress</span>
                <span className="font-mono">{Math.round(progress)}%</span>
              </div>
              <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-indigo-600 to-indigo-400 rounded-full transition-all duration-500"
                  style={{ width: `${progress}%` }} />
              </div>
            </div>
            <div className="space-y-2">
              {STAGES.map((stage, idx) => (
                <div key={stage.key} className="flex items-center gap-3">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                    idx < stageIdx ? "bg-emerald-500" :
                    idx === stageIdx ? "border-2 border-indigo-400 bg-indigo-900/20" :
                    "border border-slate-700 bg-slate-800/50"
                  }`}>
                    {idx < stageIdx && (
                      <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                    {idx === stageIdx && <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />}
                  </div>
                  <span className={`text-sm transition-colors ${
                    idx === stageIdx ? "text-white font-medium" :
                    idx < stageIdx ? "text-slate-500" : "text-slate-600"
                  }`}>{stage.label}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-6 text-center">
              Processing typically takes 3–8 minutes. Please keep this tab open.
            </p>
          </div>
        )}
      </div>
    </BrandingShell>
  );
}
