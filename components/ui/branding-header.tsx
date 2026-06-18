import type { ReactNode } from "react";

interface BrandingHeaderProps {
  action?: ReactNode;
  label?: string;
}

export default function BrandingHeader({
  action,
  label = "Video Evaluation Platform",
}: BrandingHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#070b14]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/favicon.ico" alt="Agilisium" className="h-9 w-9 flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300 leading-none">Agilisium</p>
            <p className="text-sm font-semibold text-white truncate">{label}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-slate-800/80 bg-slate-950/70 px-3 py-1.5 text-xs text-slate-400 whitespace-nowrap">
            <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Powered by Ollama Qwen2.5vl:3b</span>
          </div>
          {action ? <div>{action}</div> : null}
        </div>
      </div>
    </header>
  );
}
