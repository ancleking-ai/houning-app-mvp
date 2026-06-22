export const SHELF_ZONE_ORDER = [
  "蔬菜区",
  "肉类区",
  "水产区",
  "蛋类区",
  "冷柜区",
  "豆制品",
  "干货区",
  "调味品区",
  "香料区",
  "粮油区",
  "面食区",
  "预制菜区",
  "冷冻区",
] as const;

export function compareShelfZones(a: string, b: string): number {
  const indexA = SHELF_ZONE_ORDER.indexOf(a as (typeof SHELF_ZONE_ORDER)[number]);
  const indexB = SHELF_ZONE_ORDER.indexOf(b as (typeof SHELF_ZONE_ORDER)[number]);
  const orderA = indexA === -1 ? SHELF_ZONE_ORDER.length : indexA;
  const orderB = indexB === -1 ? SHELF_ZONE_ORDER.length : indexB;
  return orderA - orderB;
}
