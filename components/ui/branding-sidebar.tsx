export default function BrandingSidebar() {
  return (
    <aside className="hidden xl:block shrink-0 w-[280px] overflow-hidden rounded-lg border border-slate-800/50 bg-slate-900/40 p-6 space-y-6">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-2">About This Report</h3>
        <p className="text-sm text-slate-300 leading-relaxed">
          AI-powered evaluation using advanced audio, video, and language analysis to support hiring decisions.
        </p>
      </div>
      <div className="space-y-3 text-sm">
        <div>
          <p className="text-xs text-slate-500 mb-1">Report Type</p>
          <p className="text-slate-300 font-medium">Candidate Assessment</p>
        </div>
        <div>
          <p className="text-xs text-slate-500 mb-1">Analysis Method</p>
          <p className="text-slate-300 font-medium">Unified Evaluation</p>
        </div>
      </div>
      <div className="border-t border-slate-800/50 pt-4">
        <p className="text-xs text-slate-600">Agilisium Professional</p>
      </div>
    </aside>
  );
}
