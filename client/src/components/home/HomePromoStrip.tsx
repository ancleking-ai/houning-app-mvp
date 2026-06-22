interface HomePromoStripProps {
  banner: string;
}

export default function HomePromoStrip({ banner }: HomePromoStripProps) {
  if (!banner) {
    return null;
  }

  return (
    <div className="pdd-promo-strip">
      <span className="pdd-promo-tag">满减</span>
      <span className="pdd-promo-text">{banner}</span>
      <span className="pdd-promo-arrow" aria-hidden>
        ›
      </span>
    </div>
  );
}
