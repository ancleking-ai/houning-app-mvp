export function formatPriceYuan(amount: number): string {
  return `¥${amount.toFixed(2)}`;
}

export function formatProductUnitPrice(price: number, unit: string | null): string {
  const unitSuffix = unit ? `/${unit}` : "";
  return `${formatPriceYuan(price)}${unitSuffix}`;
}

export function showListPrice(product: {
  is_on_sale: number;
  price: number;
  list_price: number | null;
}): boolean {
  return (
    product.is_on_sale === 1 &&
    product.list_price != null &&
    product.list_price > product.price
  );
}

export function discountPercent(price: number, listPrice: number | null): number | null {
  if (listPrice == null || listPrice <= price || listPrice <= 0) {
    return null;
  }
  return Math.round((1 - price / listPrice) * 100);
}

export function sumProductPrices(products: { price: number }[]): number {
  return products.reduce((sum, item) => sum + item.price, 0);
}

export function lineSubtotal(price: number, quantity: number): number {
  return Math.round(price * quantity * 100) / 100;
}

export function sumShoppingListItems(
  items: { price: number; quantity: number }[]
): number {
  return Math.round(items.reduce((sum, item) => sum + lineSubtotal(item.price, item.quantity), 0) * 100) / 100;
}
