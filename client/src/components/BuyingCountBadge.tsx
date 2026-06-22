import { formatBuyingLabel } from "../utils/productSocial";

export default function BuyingCountBadge({ count }: { count: number }) {
  if (count <= 0) {
    return null;
  }

  return (
    <span className="home-buying-badge">
      <span className="home-buying-dot" aria-hidden />
      {formatBuyingLabel(count)}
    </span>
  );
}
