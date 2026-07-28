import {
  CHRONIC_CONDITION_NONE,
  FOOD_ALLERGY_NONE,
} from "../constants/memberHealthProfile.js";
import { HEALTH_TAG_OPTIONS } from "../constants/healthTags.js";

export interface ParsedElderProfile {
  nickname: string;
  health_tags: string[];
  chronic_conditions: string[];
  food_allergies: string[];
  custom_notes: string;
}

export interface ParsedDeliveryInfo {
  contact_name: string;
  contact_phone: string;
  delivery_address: string;
}

export function parseElderProfileFromText(text: string): ParsedElderProfile {
  const nicknameMatch =
    text.match(/我(?:叫|是)([\u4e00-\u9fa5·]{1,6})/) ??
    text.match(/姓名[:：]?\s*([\u4e00-\u9fa5·]{1,6})/);
  const nickname = nicknameMatch?.[1]?.trim() || "我";

  const health_tags: string[] = [];
  for (const tag of HEALTH_TAG_OPTIONS) {
    if (text.includes(tag)) {
      health_tags.push(tag);
    }
  }
  if (/少盐|淡口|别放太多盐/.test(text) && !health_tags.includes("低盐")) {
    health_tags.push("低盐");
  }
  if (/少糖/.test(text) && !health_tags.includes("低糖")) {
    health_tags.push("低糖");
  }

  const chronic_conditions: string[] = [];
  const conditionMap: [RegExp, string][] = [
    [/高血压|血压高/, "高血压"],
    [/糖尿病|血糖高/, "糖尿病"],
    [/高血脂|血脂高/, "高血脂"],
    [/痛风/, "痛风"],
    [/肾病/, "肾病"],
    [/胃病|胃不好/, "胃病"],
    [/甲状腺/, "甲状腺"],
  ];
  for (const [pattern, label] of conditionMap) {
    if (pattern.test(text)) {
      chronic_conditions.push(label);
    }
  }
  if (chronic_conditions.length === 0) {
    chronic_conditions.push(CHRONIC_CONDITION_NONE);
  }

  const food_allergies: string[] = [];
  const allergyKeywords: [RegExp, string][] = [
    [/花生/, "花生"],
    [/坚果/, "坚果"],
    [/海鲜|虾|蟹|鱼过敏/, "海鲜"],
    [/牛奶|乳糖/, "牛奶"],
    [/鸡蛋/, "鸡蛋"],
    [/大豆|黄豆/, "大豆"],
    [/麸质|面粉过敏/, "麸质"],
    [/芝麻/, "芝麻"],
  ];
  for (const [pattern, label] of allergyKeywords) {
    if (pattern.test(text) && /过敏|不能吃|忌口/.test(text)) {
      food_allergies.push(label);
    }
  }
  if (food_allergies.length === 0) {
    food_allergies.push(FOOD_ALLERGY_NONE);
  }

  return {
    nickname,
    health_tags,
    chronic_conditions,
    food_allergies,
    custom_notes: text.trim().slice(0, 120),
  };
}

export function parseDeliveryFromText(text: string): ParsedDeliveryInfo | null {
  const phoneMatch = text.match(/1[3-9]\d{9}/);
  const nameMatch =
    text.match(/我(?:叫|是)([\u4e00-\u9fa5·]{1,6})/) ??
    text.match(/(?:收货人|联系人|姓名)[:：]?\s*([\u4e00-\u9fa5·]{1,6})/);

  let delivery_address =
    text.match(/(?:住在|地址是|地址[:：]|送到|门牌)[:：]?\s*([^\n，。；;]+)/)?.[1]?.trim() ??
    "";

  if (!delivery_address) {
    const afterPhone = phoneMatch
      ? text.slice(text.indexOf(phoneMatch[0]) + phoneMatch[0].length)
      : text;
    const addrCandidate = afterPhone
      .replace(/[，,。；;]/g, " ")
      .trim()
      .match(/([\u4e00-\u9fa5\d\-号楼栋单元室层]+.{2,40})/)?.[1];
    if (addrCandidate && addrCandidate.length >= 4) {
      delivery_address = addrCandidate.trim();
    }
  }

  const contact_name = nameMatch?.[1]?.trim() ?? "";
  const contact_phone = phoneMatch?.[0] ?? "";

  if (!contact_phone && delivery_address.length < 4) {
    return null;
  }

  return {
    contact_name: contact_name || "收货人",
    contact_phone,
    delivery_address: delivery_address || "（请补充详细地址）",
  };
}

export function maskPhoneForDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) {
    return phone;
  }
  return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}
