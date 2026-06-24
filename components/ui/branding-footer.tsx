export default function BrandingFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-800/70 bg-[#070b14]/95 px-6 py-4">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/favicon.ico" alt="Agilisium" className="h-5 w-5" />
          <span className="text-slate-400 font-medium">Agilisium</span>
        </div>
        <p className="text-slate-500">© {year} · Agilisium Vid-Eval</p>
      </div>
    </footer>
  );
}
 