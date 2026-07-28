import { useId } from "react";

export default function CoinSprite({
  size = 32,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const gradId = useId().replace(/:/g, "");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      aria-hidden
    >
      <defs>
        <radialGradient id={gradId} cx="34%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#fff9c4" />
          <stop offset="42%" stopColor="#ffc107" />
          <stop offset="100%" stopColor="#e65100" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill={`url(#${gradId})`} stroke="#b8860b" strokeWidth="2" />
      <ellipse cx="24" cy="19" rx="13" ry="5.5" fill="rgba(255,255,255,0.42)" />
      <circle cx="24" cy="24" r="17" fill="none" stroke="rgba(122,46,0,0.15)" strokeWidth="1.5" />
      <text
        x="24"
        y="30"
        textAnchor="middle"
        fontSize="17"
        fontWeight="800"
        fill="#7a2e00"
        fontFamily="system-ui, sans-serif"
      >
        ¥
      </text>
    </svg>
  );
}
