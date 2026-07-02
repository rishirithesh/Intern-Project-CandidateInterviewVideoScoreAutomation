"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BrandingShell from "@/components/ui/branding-shell";
import BrandingSidebar from "@/components/ui/branding-sidebar";
import type { FullEvaluation, CriterionScore } from "@/types/evaluation";

function ScoreCircle({ score, max = 10, size = 72 }: { score: number; max?: number; size?: number }) {
  const pct = Math.max(0, Math.min(1, score / max));
  const r = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);
  const cx = size / 2;
  const color = pct >= 0.8 ? "#10b981" : pct >= 0.6 ? "#f59e0b" : pct >= 0.4 ? "#f97316" : "#ef4444";

  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)", display: "block" }}>
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="#1e293b" strokeWidth={5} />
      <circle cx={cx} cy={cx} r={r} fill="none" stroke={color} strokeWidth={5}
        strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" />
      <text x={cx} y={cx} textAnchor="middle" dominantBaseline="middle"
        style={{ transform: `rotate(90deg) translate(-${cx}px, ${cx}px) translate(${cx}px, -${cx}px)`, fill: color, fontSize: size * 0.25, fontWeight: "700", fontFamily: "monospace" }}>
        {score.toFixed(0)}
      </text>
    </svg>
  );
}

function Bar({ value, max = 10, label, unit = "" }: { value: number; max?: number; label: string; unit?: string }) {
  const pct = Math.max(0, Math.min(1, value / max));
  const color = pct >= 0.75 ? "#10b981" : pct >= 0.5 ? "#f59e0b" : pct >= 0.25 ? "#f97316" : "#ef4444";
  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <span className="text-xs text-slate-400">{label}</span>
        <span className="text-xs font-mono text-slate-200">{value.toFixed(1)}{unit}</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, backgroundColor: color, transition: "width 0.8s ease" }} />
      </div>
    </div>
  );
}

function CriterionCard({ name, icon, data }: { name: string; icon: string; data: CriterionScore }) {
  const [open, setOpen] = useState(false);
  const pct = data.score / 10;
  const color = pct >= 0.8 ? "text-emerald-400 border-emerald-800 bg-emerald-950/30" :
    pct >= 0.6 ? "text-amber-400 border-amber-800 bg-amber-950/30" :
    pct >= 0.4 ? "text-orange-400 border-orange-800 bg-orange-950/30" :
    "text-red-400 border-red-800 bg-red-950/30";

  return (
    <div className={`border rounded-xl overflow-hidden transition-all ${color}`}>
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 text-left">
        <div className="flex items-center gap-3">
          <span className="text-xl">{icon}</span>
          <div>
            <div className="font-semibold text-white text-sm">{name}</div>
            <div className="text-xs opacity-70">{data.score}/10</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-20 h-2 bg-black/30 rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-current opacity-80" style={{ width: `${data.score * 10}%` }} />
          </div>
          <svg className={`w-4 h-4 opacity-60 transition-transform ${open ? "rotate-180" : ""}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-current/20 pt-3 space-y-3">
          <p className="text-xs text-slate-300 leading-relaxed">{data.evidence}</p>
          {data.strengths.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-emerald-400 mb-1">Strengths</div>
              {data.strengths.map((s, i) => (
                <div key={i} className="text-xs text-slate-300 flex gap-2"><span className="text-emerald-400">✓</span>{s}</div>
              ))}
            </div>
          )}
          {data.weaknesses.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-red-400 mb-1">Areas to Improve</div>
              {data.weaknesses.map((w, i) => (
                <div key={i} className="text-xs text-slate-300 flex gap-2"><span className="text-red-400">✗</span>{w}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-5 text-left hover:bg-slate-800/50 transition-colors">
        <h2 className="font-semibold text-white">{title}</h2>
        <svg className={`w-5 h-5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </div>
  );
}

export default function ResultsPage() {
  const [data, setData] = useState<FullEvaluation | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const reportRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();

  const downloadPdf = useCallback(async () => {
    if (!data || !reportRef.current) return;
    setIsDownloading(true);
    try {
      const domToImage = await import("dom-to-image-more");
      const { jsPDF } = await import("jspdf");
      const element = reportRef.current;
      const canvas = await domToImage.toCanvas(element, {
        bgcolor: "#020617",
        cacheBust: true,
        width: element.scrollWidth,
        height: element.scrollHeight,
        style: {
          transform: "scale(1)",
          transformOrigin: "top left",
          backgroundColor: "#020617",
        },
        filter: (node) => {
          const htmlNode = node as HTMLElement;
          if (htmlNode && htmlNode.tagName === "INPUT") return true;
          return true;
        },
      });

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      const pageHeight = pdf.internal.pageSize.getHeight();
      const totalPages = Math.ceil(pdfHeight / pageHeight);

      pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);
      for (let page = 1; page < totalPages; page += 1) {
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, -page * pageHeight, pdfWidth, pdfHeight);
      }

      const filename = `${data.video_filename.replace(/\.[^/.]+$/, "") || "evaluation-report"}.pdf`;
      pdf.save(filename);
    } catch (err) {
      console.error(err);
      window.alert("Unable to generate PDF. Please use your browser's print dialog or try again.");
    } finally {
      setIsDownloading(false);
    }
  }, [data]);

  useEffect(() => {
    // Load session-only data on the client to avoid SSR/CSR hydration mismatch
    try {
      const raw = typeof window !== "undefined" ? sessionStorage.getItem("eval_result") : null;
      if (!raw) {
        // no stored result — navigate back to home
        router.push("/");
        return;
      }
      const parsed = JSON.parse(raw) as FullEvaluation;
      // defer setState to avoid synchronous setState in effect
      setTimeout(() => setData(parsed), 0);
    } catch {
      // if parsing fails, redirect to home
      router.push("/");
    }
  }, [router]);

  if (!data) return (
    <div className="min-h-screen bg-[#070b14] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const { evaluation: ev, audio_metrics: am, video_metrics: vm } = data;
  const { scores, total_score, final_decision, topic_detection: td } = ev;

  const formatDuration = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    return `${m}m ${sec}s`;
  };

  const durationLabel = Number.isFinite(data.duration_seconds) && data.duration_seconds > 0
    ? formatDuration(data.duration_seconds)
    : "N/A";

  const decisionColors = {
    SELECTED: "bg-emerald-500 text-white border-emerald-400",
    "MANUAL REVIEW": "bg-amber-500 text-black border-amber-400",
    REJECTED: "bg-red-500 text-white border-red-400",
  };

  const decisionBg = {
    SELECTED: "bg-emerald-950/30 border-emerald-800",
    "MANUAL REVIEW": "bg-amber-950/30 border-amber-800",
    REJECTED: "bg-red-950/30 border-red-800",
  };

  const criteriaData = [
    { key: "communication", name: "Communication", icon: "💬" },
    { key: "clarity_of_speech", name: "Clarity of Speech", icon: "🗣️" },
    { key: "english_fluency", name: "English Fluency", icon: "🌐" },
    { key: "voice_modulation", name: "Voice Modulation & Engagement", icon: "🎵" },
    { key: "content_structure", name: "Content Structure", icon: "📋" },
    { key: "originality", name: "Originality", icon: "✨" },
    { key: "dressing_grooming", name: "Dressing & Grooming", icon: "👔" },
    { key: "environment_professionalism", name: "Environment & Professionalism", icon: "🏢" },
    { key: "time_management", name: "Time Management", icon: "⏱️" },
  ] as const;

  return (
    <BrandingShell
      headerLabel="Evaluation Results"
    >
      <div ref={reportRef} className="grid gap-8 xl:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-800/80 bg-slate-950/60 p-6 shadow-xl shadow-slate-950/20">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.24em] text-slate-500">{data.video_filename}</div>
                <h1 className="mt-3 text-3xl font-semibold text-white">Evaluation summary</h1>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  Detailed AI-powered review of candidate video performance and behavior.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => downloadPdf()}
                  disabled={isDownloading}
                  className="inline-flex items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 px-4 py-2 text-sm text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isDownloading ? "Preparing PDF..." : "Download PDF"}
                </button>
                <button
                  onClick={() => router.push("/")}
                  className="inline-flex items-center justify-center rounded-full border border-slate-700 bg-slate-900/90 px-4 py-2 text-sm text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                >
                  New Evaluation
                </button>
                <span className={`inline-flex items-center rounded-full border px-3 py-2 text-xs font-semibold ${decisionColors[final_decision]}`}>
                  {final_decision}
                </span>
              </div>
            </div>
          </div>

        {/* Hero Score Card */}
        <div className={`border rounded-2xl p-8 ${decisionBg[final_decision]}`}>
          <div className="flex flex-col md:flex-row md:items-center gap-8">
            {/* Total score visual */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                <svg width={140} height={140} style={{ transform: "rotate(-90deg)" }}>
                  <circle cx={70} cy={70} r={60} fill="none" stroke="#1e293b" strokeWidth={10} />
                  <circle cx={70} cy={70} r={60} fill="none"
                    stroke={final_decision === "SELECTED" ? "#10b981" : final_decision === "MANUAL REVIEW" ? "#f59e0b" : "#ef4444"}
                    strokeWidth={10}
                    strokeDasharray={2 * Math.PI * 60}
                    strokeDashoffset={2 * Math.PI * 60 * (1 - total_score / 90)}
                    strokeLinecap="round" />
                  <text x={70} y={68} textAnchor="middle" dominantBaseline="middle"
                    style={{ transform: "rotate(90deg) translate(-70px, 70px) translate(70px, -70px)", fill: "white", fontSize: "30px", fontWeight: "900", fontFamily: "monospace" }}>
                    {total_score}
                  </text>
                  <text x={70} y={90} textAnchor="middle" dominantBaseline="middle"
                    style={{ transform: "rotate(90deg) translate(-70px, 70px) translate(70px, -70px)", fill: "#94a3b8", fontSize: "11px", fontFamily: "monospace" }}>
                    / 90
                  </text>
                </svg>
              </div>
              <span className={`px-4 py-1.5 rounded-full text-sm font-semibold border ${decisionColors[final_decision]}`}>
                {final_decision}
              </span>
            </div>

            {/* Candidate summary */}
            <div className="flex-1">
              <div className="text-xs text-slate-500 font-medium uppercase tracking-[0.14em] mb-1">Detected topic</div>
              <h2 className="text-xl font-semibold text-white mb-1">{td.topic}</h2>
              <div className="flex items-center gap-2 mb-4">
                <div className="h-1.5 w-24 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${td.confidence * 100}%` }} />
                </div>
                <span className="text-xs text-slate-400">{(td.confidence * 100).toFixed(0)}% confidence</span>
                {td.is_valid_topic ? (
                  <span className="text-xs text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded-full">Valid Topic</span>
                ) : (
                  <span className="text-xs text-red-400 bg-red-950 px-2 py-0.5 rounded-full">Off-Topic</span>
                )}
              </div>
              <p className="text-sm text-slate-400 mb-4">{td.explanation}</p>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-900/50 rounded-xl p-3">
                  <div className="text-xs text-slate-500 mb-0.5">Duration</div>
                  <div className="font-mono font-semibold text-white">{durationLabel}</div>
                </div>
                <div className="bg-slate-900/50 rounded-xl p-3">
                  <div className="text-xs text-slate-500 mb-0.5">Words</div>
                  <div className="font-mono font-semibold text-white">{am.total_words}</div>
                </div>
                <div className="bg-slate-900/50 rounded-xl p-3">
                  <div className="text-xs text-slate-500 mb-0.5">Speech Rate</div>
                  <div className="font-mono font-semibold text-white">{am.speech_rate_wpm} WPM</div>
                </div>
              </div>
            </div>

            {/* Mini score grid */}
            <div className="grid grid-cols-3 gap-2">
              {criteriaData.slice(0, 9).map((c) => {
                const s = scores[c.key as keyof typeof scores];
                return (
                  <div key={c.key} className="flex flex-col items-center gap-1">
                    <ScoreCircle score={s.score} size={52} />
                    <span className="text-xs text-slate-500 text-center leading-tight">{c.icon}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Score Breakdown */}
        <Section title="Score Breakdown" defaultOpen={true}>
          <div className="grid grid-cols-1 gap-3">
            {criteriaData.map((c) => (
              <CriterionCard
                key={c.key}
                name={c.name}
                icon={c.icon}
                data={scores[c.key as keyof typeof scores]}
              />
            ))}
          </div>
          <div className="mt-4 flex justify-between items-center p-4 bg-slate-800 rounded-xl">
            <span className="font-semibold text-white">Total Score</span>
            <span className="font-mono text-2xl font-semibold text-white">{total_score} <span className="text-slate-500 text-base">/ 90</span></span>
          </div>
        </Section>

        {/* Strengths, Weaknesses, Suggestions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-emerald-950/20 border border-emerald-900 rounded-2xl p-5">
            <h3 className="font-semibold text-emerald-400 mb-3 flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Strengths
            </h3>
            <ul className="space-y-2">
              {ev.overall_strengths.map((s, i) => (
                <li key={i} className="text-sm text-slate-300 flex gap-2">
                  <span className="text-emerald-400 mt-0.5 flex-shrink-0">✓</span>{s}
                </li>
              ))}
              {ev.overall_strengths.length === 0 && <li className="text-xs text-slate-600">No data available</li>}
            </ul>
          </div>

          <div className="bg-red-950/20 border border-red-900 rounded-2xl p-5">
            <h3 className="font-semibold text-red-400 mb-3 flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              Weaknesses
            </h3>
            <ul className="space-y-2">
              {ev.overall_weaknesses.map((w, i) => (
                <li key={i} className="text-sm text-slate-300 flex gap-2">
                  <span className="text-red-400 mt-0.5 flex-shrink-0">✗</span>{w}
                </li>
              ))}
              {ev.overall_weaknesses.length === 0 && <li className="text-xs text-slate-600">No data available</li>}
            </ul>
          </div>

          <div className="bg-indigo-950/20 border border-indigo-900 rounded-2xl p-5">
            <h3 className="font-semibold text-indigo-400 mb-3 flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              Improvements
            </h3>
            <ul className="space-y-2">
              {ev.improvement_suggestions.map((s, i) => (
                <li key={i} className="text-sm text-slate-300 flex gap-2">
                  <span className="text-indigo-400 mt-0.5 flex-shrink-0">→</span>{s}
                </li>
              ))}
              {ev.improvement_suggestions.length === 0 && <li className="text-xs text-slate-600">No data available</li>}
            </ul>
          </div>
        </div>

        {/* Communication & Content Analysis */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h3 className="font-semibold text-white mb-3">Communication Analysis</h3>
            <p className="text-sm text-slate-300 leading-relaxed">{ev.communication_analysis}</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h3 className="font-semibold text-white mb-3">Content Analysis</h3>
            <p className="text-sm text-slate-300 leading-relaxed">{ev.content_analysis}</p>
          </div>
        </div>

        {/* Transcript */}
        <Section title="Transcript" defaultOpen={false}>
          <div className="bg-slate-800 rounded-xl p-4 text-sm text-slate-300 leading-relaxed font-mono max-h-64 overflow-y-auto">
            {data.transcript || <span className="text-slate-600 italic">No transcript available</span>}
          </div>
        </Section>

        {/* Audio Analysis */}
        <Section title="Audio Analysis" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-3">
              <Bar label="Speech Rate" value={am.speech_rate_wpm} max={250} unit=" WPM" />
              <Bar label="Pitch Variance" value={Math.min(am.pitch_variance, 1000)} max={1000} />
              <Bar label="Energy Variance" value={Math.min(am.energy_variance * 10000, 10)} max={10} />
              <Bar label="Speaking Consistency" value={am.speaking_consistency} max={10} />
            </div>
            <div className="space-y-3">
              <Bar label="Pause Frequency" value={Math.min(am.pause_frequency, 30)} max={30} unit=" pauses" />
              <Bar label="Avg Pause Duration" value={am.average_pause_duration} max={3} unit="s" />
              <Bar label="Filler Words" value={Math.min(am.filler_word_count, 30)} max={30} />
              <Bar label="Monotony Score" value={am.monotony_score} max={10} />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-3">
            {[
              ["Total Words", am.total_words, ""],
              ["Speech Rate", am.speech_rate_wpm, " WPM"],
              ["Pitch Mean", `${am.pitch_mean_hz}`, " Hz"],
              ["Language", data.detected_language || "N/A", ""],
            ].map(([label, val, unit]) => (
              <div key={String(label)} className="bg-slate-800 rounded-xl p-3">
                <div className="text-xs text-slate-500 mb-1">{label}</div>
                <div className="font-mono font-bold text-white">{val}{unit}</div>
              </div>
            ))}
          </div>
        </Section>

        {/* Video Analysis */}
        <Section title="Video Analysis" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-3">
              <Bar label="Face Visibility" value={vm.face_visibility_percentage} max={100} unit="%" />
              <Bar label="Eye Contact" value={vm.eye_contact_percentage} max={100} unit="%" />
              <Bar label="Head Movement Score" value={vm.head_movement_score} max={10} />
              <Bar label="Posture Stability" value={vm.posture_stability_score} max={10} />
            </div>
            <div className="space-y-3">
              <Bar label="Lighting Score" value={vm.lighting_score} max={10} />
              <Bar label="Background Quality" value={vm.background_quality_score} max={10} />
              <Bar label="Distraction Score" value={vm.distraction_score} max={10} />
              <Bar label="Frames Analyzed" value={vm.frames_analyzed} max={100} unit=" frames" />
            </div>
          </div>
        </Section>

        {/* Technical Evidence */}
        <Section title="Technical Evidence" defaultOpen={false}>
          <div className="space-y-4">
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-2">Processing Metadata</div>
              <div className="grid grid-cols-3 gap-3">
                {[
                  ["Python Analysis", `${data.processing_metadata.python_analysis_ms}ms`],
                  ["LLM Evaluation", `${data.processing_metadata.llm_evaluation_ms}ms`],
                  ["Total Time", `${data.processing_metadata.total_ms}ms`],
                ].map(([k, v]) => (
                  <div key={String(k)} className="bg-slate-800 rounded-xl p-3">
                    <div className="text-xs text-slate-500">{k}</div>
                    <div className="font-mono font-semibold text-white">{v}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-2">Validation Status</div>
              <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium ${
                ev.raw_ai_output.validation_status.includes("valid") ? "bg-emerald-950 text-emerald-300" :
                ev.raw_ai_output.validation_status.includes("repaired") ? "bg-amber-950 text-amber-300" :
                "bg-red-950 text-red-300"
              }`}>
                {ev.raw_ai_output.validation_status} · {ev.raw_ai_output.attempts} attempt(s)
              </div>
            </div>
          </div>
        </Section>

        {/* Raw AI Output */}
        <Section title="Raw AI Output (Debug)" defaultOpen={false}>
          <div className="space-y-4">
            <div>
              <div className="text-xs font-medium text-indigo-400 mb-2">System prompt</div>
              <pre className="bg-slate-800 rounded-xl p-4 text-xs text-slate-300 overflow-x-auto whitespace-pre-wrap max-h-32 overflow-y-auto">
                {ev.raw_ai_output.system_prompt}
              </pre>
            </div>
            <div>
              <div className="text-xs font-medium text-indigo-400 mb-2">User prompt (truncated)</div>
              <pre className="bg-slate-800 rounded-xl p-4 text-xs text-slate-300 overflow-x-auto whitespace-pre-wrap max-h-48 overflow-y-auto">
                {ev.raw_ai_output.user_prompt.slice(0, 2000)}{ev.raw_ai_output.user_prompt.length > 2000 ? "\n...[truncated]" : ""}
              </pre>
            </div>
            <div>
              <div className="text-xs font-medium text-amber-400 mb-2">Raw Qwen response</div>
              <pre className="bg-slate-800 rounded-xl p-4 text-xs text-slate-300 overflow-x-auto whitespace-pre-wrap max-h-64 overflow-y-auto">
                {ev.raw_ai_output.raw_response || "(empty)"}
              </pre>
            </div>
            <div>
              <div className="text-xs font-medium text-emerald-400 mb-2">Parsed JSON</div>
              <pre className="bg-slate-800 rounded-xl p-4 text-xs text-slate-300 overflow-x-auto whitespace-pre-wrap max-h-64 overflow-y-auto">
                {JSON.stringify(ev.raw_ai_output.parsed_json, null, 2) || "(null)"}
              </pre>
            </div>
          </div>
        </Section>

        </div>
        <BrandingSidebar />
      </div>
    </BrandingShell>
  );
}
