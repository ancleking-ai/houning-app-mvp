import { getProductVisual } from "../../utils/productVisual";

export interface ZoneTab {
  zone: string;
  label: string;
}

interface ZoneTabGridProps {
  zones: ZoneTab[];
  activeZone: string | null;
  onZoneSelect: (zone: string | null) => void;
}

export function ZoneTabGrid({ zones, activeZone, onZoneSelect }: ZoneTabGridProps) {
  return (
    <div className="home-zones-grid">
      <button
        type="button"
        onClick={() => onZoneSelect(null)}
        className={[
          "home-zone-grid-item",
          activeZone === null ? "home-zone-grid-item-active" : "",
        ].join(" ")}
      >
        <span className="home-zone-grid-icon" aria-hidden>
          🏪
        </span>
        <span className="home-zone-grid-label">全部</span>
      </button>
      {zones.map((item) => {
        const visual = getProductVisual(item.zone, null);
        const active = activeZone === item.zone;
        return (
          <button
            key={item.zone}
            type="button"
            onClick={() => onZoneSelect(item.zone)}
            className={[
              "home-zone-grid-item",
              active ? "home-zone-grid-item-active" : "",
            ].join(" ")}
          >
            <span className="home-zone-grid-icon" aria-hidden>
              {visual.emoji}
            </span>
            <span className="home-zone-grid-label">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface ZoneShortcutBarProps {
  zones: ZoneTab[];
  activeZone: string | null;
  onZoneSelect: (zone: string | null) => void;
}

export default function ZoneShortcutBar({
  zones,
  activeZone,
  onZoneSelect,
}: ZoneShortcutBarProps) {
  if (zones.length === 0) {
    return null;
  }

  return (
    <section className="home-zones">
      <h2 className="home-zones-title">货架分区</h2>
      <ZoneTabGrid zones={zones} activeZone={activeZone} onZoneSelect={onZoneSelect} />
    </section>
  );
}

export function buildZoneTabs(zones: string[]): ZoneTab[] {
  const labelMap: Record<string, string> = {
    蔬菜区: "鲜蔬",
    肉类区: "肉禽",
    水产区: "水产",
    蛋类区: "蛋品",
    冷柜区: "冷鲜",
    豆制品: "豆品",
    干货区: "干货",
    调味品区: "调味",
    香料区: "香料",
    粮油区: "粮油",
    面食区: "面食",
    预制菜区: "快手",
    冷冻区: "冷冻",
  };

  return zones.map((zone) => ({
    zone,
    label: labelMap[zone] ?? zone.replace(/区$/, ""),
  }));
}
