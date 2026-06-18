// components/ui/score-ring.tsx
interface ScoreRingProps {
  score: number;
  max?: number;
  size?: number;
  label?: string;
  className?: string;
}

export function ScoreRing({ score, max = 10, size = 80, label, className = "" }: ScoreRingProps) {
  const pct = Math.max(0, Math.min(1, score / max));
  const radius = (size - 10) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);
  const cx = size / 2;
  const cy = size / 2;

  const getColor = (p: number) => {
    if (p >= 0.8) return "#10b981"; // green
    if (p >= 0.6) return "#f59e0b"; // amber
    if (p >= 0.4) return "#f97316"; // orange
    return "#ef4444"; // red
  };

  const color = getColor(pct);

  return (
    <div className={`flex flex-col items-center gap-1 ${className}`}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke="#1e293b"
          strokeWidth="6"
        />
        <circle
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.8s ease" }}
        />
        <text
          x={cx} y={cy}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{ transform: `rotate(90deg) translate(0, -${size/2}px) translate(0, ${size/2}px)`, fill: color, fontSize: size * 0.24, fontWeight: "700", fontFamily: "monospace" }}
        >
          {score}
        </text>
      </svg>
      {label && (
        <span className="text-xs text-slate-400 text-center leading-tight max-w-[80px]">{label}</span>
      )}
    </div>
  );
}
