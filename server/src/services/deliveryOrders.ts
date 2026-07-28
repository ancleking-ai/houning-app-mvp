import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { calcSpendPromotion } from "../constants/promotions.js";
import {
  calcDeliveryFee,
  DELIVERY_MIN_ORDER,
  findDeliverySlot,
  getDeliveryConfig,
} from "../constants/delivery.js";
import { getUserById, updateUserDeliveryProfile } from "./users.js";
import {
  getSavedProductIds,
  upsertCartAfterPurchase,
} from "./savedShoppingList.js";
import { validateProductIds } from "./products.js";
import { runPostPurchaseFlow, type PostPurchaseResult } from "./postPurchase.js";
import {
  parseHouningClosingNoteJson,
  saveDeliveryOrderClosingNote,
} from "./closingNoteStore.js";
import type { HouningClosingNote } from "./postPurchaseClosingNote.js";

export type DeliveryOrderStatus =
  | "pending_payment"
  | "paid"
  | "delivering"
  | "delivered"
  | "cancelled";

export interface DeliveryOrderLineItem {
  product_id: string;
  product_name: string;
  unit: string | null;
  price: number;
  shelf_zone: string;
}

export interface DeliveryOrder {
  order_id: string;
  user_id: string;
  status: DeliveryOrderStatus;
  fulfillment_channel: "online_delivery";
  product_ids: string[];
  line_items: DeliveryOrderLineItem[];
  subtotal: number;
  promo_discount: number;
  delivery_fee: number;
  total_amount: number;
  contact_name: string;
  contact_phone: string;
  delivery_address: string;
  delivery_slot: string;
  delivery_slot_label: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  houning_closing_note?: HouningClosingNote | null;
}

export interface CheckoutInput {
  user_id: string;
  contact_name: string;
  contact_phone: string;
  delivery_address: string;
  delivery_slot: string;
  save_profile?: boolean;
  limit?: number;
}

export interface CheckoutResult extends PostPurchaseResult {
  order: DeliveryOrder;
}

function nowIso(): string {
  return new Date().toISOString();
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

function loadLineItems(productIds: string[]): DeliveryOrderLineItem[] {
  const db = getDb();
  const placeholders = productIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT product_id, product_name, unit, price, shelf_zone
       FROM products WHERE product_id IN (${placeholders})`
    )
    .all(...productIds) as DeliveryOrderLineItem[];

  const byId = new Map(rows.map((row) => [row.product_id, row]));
  return productIds
    .map((id) => byId.get(id))
    .filter((row): row is DeliveryOrderLineItem => Boolean(row));
}

function mapOrderRow(row: {
  order_id: string;
  user_id: string;
  status: string;
  fulfillment_channel: string;
  product_ids: string;
  line_items: string;
  subtotal: number;
  promo_discount: number;
  delivery_fee: number;
  total_amount: number;
  contact_name: string;
  contact_phone: string;
  delivery_address: string;
  delivery_slot: string;
  delivery_slot_label: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  houning_closing_note_json?: string | null;
}): DeliveryOrder {
  let line_items: DeliveryOrderLineItem[] = [];
  try {
    const parsed = JSON.parse(row.line_items) as unknown;
    if (Array.isArray(parsed)) {
      line_items = parsed as DeliveryOrderLineItem[];
    }
  } catch {
    line_items = [];
  }

  let product_ids: string[] = [];
  try {
    const parsed = JSON.parse(row.product_ids) as unknown;
    if (Array.isArray(parsed)) {
      product_ids = parsed.filter((id): id is string => typeof id === "string");
    }
  } catch {
    product_ids = [];
  }

  return {
    order_id: row.order_id,
    user_id: row.user_id,
    status: row.status as DeliveryOrderStatus,
    fulfillment_channel: "online_delivery",
    product_ids,
    line_items,
    subtotal: row.subtotal,
    promo_discount: row.promo_discount,
    delivery_fee: row.delivery_fee,
    total_amount: row.total_amount,
    contact_name: row.contact_name,
    contact_phone: row.contact_phone,
    delivery_address: row.delivery_address,
    delivery_slot: row.delivery_slot,
    delivery_slot_label: row.delivery_slot_label,
    paid_at: row.paid_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    houning_closing_note: parseHouningClosingNoteJson(row.houning_closing_note_json),
  };
}

export function getDeliveryOrder(orderId: string): DeliveryOrder | null {
  const row = getDb()
    .prepare(`SELECT * FROM delivery_orders WHERE order_id = ?`)
    .get(orderId) as Parameters<typeof mapOrderRow>[0] | undefined;
  return row ? mapOrderRow(row) : null;
}

export function getLatestPaidDeliveryOrder(userId: string): DeliveryOrder | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM delivery_orders
       WHERE user_id = ? AND status IN ('paid', 'delivering', 'delivered')
       ORDER BY paid_at DESC, created_at DESC
       LIMIT 1`
    )
    .get(userId) as Parameters<typeof mapOrderRow>[0] | undefined;
  return row ? mapOrderRow(row) : null;
}

export async function checkoutDeliveryOrder(input: CheckoutInput): Promise<CheckoutResult> {
  const user = getUserById(input.user_id);
  if (!user) {
    throw new Error("用户不存在");
  }

  const contact_name = input.contact_name.trim();
  const contact_phone = normalizePhone(input.contact_phone);
  const delivery_address = input.delivery_address.trim();

  if (!contact_name) {
    throw new Error("请填写收货人姓名");
  }
  if (contact_phone.length < 11) {
    throw new Error("请填写正确的手机号");
  }
  if (delivery_address.length < 5) {
    throw new Error("请填写详细收货地址");
  }

  const slot = findDeliverySlot(input.delivery_slot);
  if (!slot) {
    throw new Error("配送时段无效或已过期，请重新选择");
  }

  const productIds = getSavedProductIds(input.user_id);
  if (productIds.length === 0) {
    throw new Error("配送篮为空，请先挑选商品");
  }

  const validationError = validateProductIds(productIds);
  if (validationError) {
    throw new Error(validationError);
  }

  const lineItems = loadLineItems(productIds);
  if (lineItems.length === 0) {
    throw new Error("购物车商品无效");
  }

  const subtotal = Math.round(
    lineItems.reduce((sum, item) => sum + item.price, 0) * 100
  ) / 100;

  if (subtotal < DELIVERY_MIN_ORDER) {
    throw new Error(`未满起送价 ¥${DELIVERY_MIN_ORDER}，请继续选购`);
  }

  const promo = calcSpendPromotion(subtotal);
  const delivery_fee = calcDeliveryFee(subtotal);
  const total_amount =
    Math.round((promo.payable + delivery_fee) * 100) / 100;

  if (input.save_profile !== false) {
    updateUserDeliveryProfile(input.user_id, {
      delivery_contact_name: contact_name,
      delivery_contact_phone: contact_phone,
      delivery_address,
    });
  }

  const order_id = randomUUID();
  const created_at = nowIso();
  const paid_at = created_at;

  getDb()
    .prepare(
      `INSERT INTO delivery_orders (
         order_id, user_id, status, fulfillment_channel,
         product_ids, line_items, subtotal, promo_discount, delivery_fee, total_amount,
         contact_name, contact_phone, delivery_address,
         delivery_slot, delivery_slot_label, paid_at, created_at, updated_at
       ) VALUES (
         @order_id, @user_id, 'paid', 'online_delivery',
         @product_ids, @line_items, @subtotal, @promo_discount, @delivery_fee, @total_amount,
         @contact_name, @contact_phone, @delivery_address,
         @delivery_slot, @delivery_slot_label, @paid_at, @created_at, @updated_at
       )`
    )
    .run({
      order_id,
      user_id: input.user_id,
      product_ids: JSON.stringify(productIds),
      line_items: JSON.stringify(lineItems),
      subtotal,
      promo_discount: promo.discount,
      delivery_fee,
      total_amount,
      contact_name,
      contact_phone,
      delivery_address,
      delivery_slot: slot.slot_id,
      delivery_slot_label: slot.label,
      paid_at,
      created_at,
      updated_at: created_at,
    });

  const postPurchase = await runPostPurchaseFlow({
    userId: input.user_id,
    productIds,
    limit: input.limit,
    fulfillment_channel: "online_delivery",
    source_ref: order_id,
  });

  if (postPurchase.houning_closing_note) {
    saveDeliveryOrderClosingNote(order_id, postPurchase.houning_closing_note);
  }

  upsertCartAfterPurchase(input.user_id, postPurchase.purchase_completed_at);

  const order = getDeliveryOrder(order_id);
  if (!order) {
    throw new Error("订单创建失败");
  }

  return {
    ...postPurchase,
    order,
  };
}

export { getDeliveryConfig };
export { getLatestPersistedClosingNote, type PersistedClosingNote } from "./closingNoteStore.js";
