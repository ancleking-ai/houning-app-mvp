import CoinSprite from "./CoinSprite";

const COIN_BURST = Array.from({ length: 20 }, (_, index) => ({
  index,
  left: 6 + ((index * 17) % 88),
  delay: (index * 0.05).toFixed(2),
  duration: (0.85 + (index % 5) * 0.12).toFixed(2),
  drift: index % 2 === 0 ? -1 : 1,
  size: 22 + (index % 4) * 4,
}));

const CONFETTI = Array.from({ length: 24 }, (_, index) => ({
  index,
  left: 4 + ((index * 13) % 92),
  delay: (index * 0.04).toFixed(2),
  duration: (1 + (index % 6) * 0.1).toFixed(2),
  rotate: (index * 47) % 360,
  color: ["#ff4d4f", "#ffb800", "#ffe066", "#ff7a45", "#fff"][index % 5],
  width: 6 + (index % 3) * 2,
  height: 10 + (index % 4) * 2,
}));

const SPARKLES = Array.from({ length: 10 }, (_, index) => ({
  index,
  left: 12 + ((index * 19) % 76),
  top: 18 + ((index * 11) % 40),
  delay: (index * 0.08).toFixed(2),
  size: 12 + (index % 3) * 4,
}));

export default function CheckInCelebration({
  active,
  variant = "checkin",
}: {
  active: boolean;
  variant?: "checkin" | "withdraw";
}) {
  if (!active) {
    return null;
  }

  return (
    <div
      className={`checkin-celebration checkin-celebration--${variant}`}
      aria-hidden
    >
      <div className="checkin-celebration-glow" />
      <div className="checkin-celebration-glow checkin-celebration-glow--secondary" />

      <div className="checkin-center-coin">
        <CoinSprite size={72} className="checkin-center-coin-svg" />
      </div>

      {COIN_BURST.map((coin) => (
        <div
          key={`coin-${coin.index}`}
          className="checkin-coin-burst"
          style={{
            left: `${coin.left}%`,
            animationDelay: `${coin.delay}s`,
            animationDuration: `${coin.duration}s`,
            ["--coin-drift" as string]: `${coin.drift * 28}px`,
          }}
        >
          <CoinSprite size={coin.size} className="checkin-coin-spin" />
        </div>
      ))}

      {CONFETTI.map((piece) => (
        <span
          key={`confetti-${piece.index}`}
          className="checkin-confetti"
          style={{
            left: `${piece.left}%`,
            animationDelay: `${piece.delay}s`,
            animationDuration: `${piece.duration}s`,
            backgroundColor: piece.color,
            width: `${piece.width}px`,
            height: `${piece.height}px`,
            transform: `rotate(${piece.rotate}deg)`,
          }}
        />
      ))}

      {SPARKLES.map((spark) => (
        <span
          key={`spark-${spark.index}`}
          className="checkin-sparkle"
          style={{
            left: `${spark.left}%`,
            top: `${spark.top}%`,
            animationDelay: `${spark.delay}s`,
            fontSize: `${spark.size}px`,
          }}
        >
          ✦
        </span>
      ))}

      <div className="checkin-burst-ring" />
      <div className="checkin-burst-ring checkin-burst-ring--delayed" />
    </div>
  );
}
