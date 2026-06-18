// components/ui/metric-bar.tsx
interface MetricBarProps {
  label: string;
  value: number | string;
  max?: number;
  unit?: string;
  showBar?: boolean;
}

export function MetricBar({ label, value, max = 10, unit = "", showBar = true }: MetricBarProps) {
  const numVal = typeof value === "number" ? value : parseFloat(String(value));
  const pct = isNaN(numVal) ? 0 : Math.max(0, Math.min(1, numVal / max));

  const getBarColor = (p: number) => {
    if (p >= 0.75) return "bg-emerald-500";
    if (p >= 0.5) return "bg-amber-500";
    if (p >= 0.25) return "bg-orange-500";
    return "bg-red-500";
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between items-center">
        <span className="text-xs text-slate-400 font-medium">{label}</span>
        <span className="text-xs font-mono text-slate-200">
          {typeof value === "number" ? value.toFixed(typeof value === "number" && value < 10 ? 1 : 0) : value}
          {unit}
        </span>
      </div>
      {showBar && !isNaN(numVal) && (
        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-700 ${getBarColor(pct)}`}
            style={{ width: `${pct * 100}%` }}
          />
        </div>
      )}
    </div>
  );
}
