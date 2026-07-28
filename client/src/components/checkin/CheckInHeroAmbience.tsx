import CoinSprite from "./CoinSprite";

const FLOATERS = [
  { left: "8%", top: "12%", size: 28, delay: "0s", duration: "4.2s" },
  { left: "82%", top: "8%", size: 22, delay: "0.8s", duration: "3.8s" },
  { left: "18%", top: "38%", size: 18, delay: "1.4s", duration: "5s" },
  { left: "88%", top: "32%", size: 26, delay: "0.3s", duration: "4.6s" },
  { left: "6%", top: "58%", size: 20, delay: "2s", duration: "4.4s" },
  { left: "76%", top: "52%", size: 16, delay: "1.1s", duration: "3.6s" },
];

export default function CheckInHeroAmbience() {
  return (
    <div className="checkin-hero-ambience" aria-hidden>
      {FLOATERS.map((item, index) => (
        <div
          key={index}
          className="checkin-hero-float-coin"
          style={{
            left: item.left,
            top: item.top,
            animationDelay: item.delay,
            animationDuration: item.duration,
          }}
        >
          <CoinSprite size={item.size} />
        </div>
      ))}
    </div>
  );
}
