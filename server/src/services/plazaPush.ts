import { getMemberRecord } from "./households.js";
import { createNotification } from "./notifications.js";
import { getUserById } from "./users.js";

function getDisplayName(userId: string): string {
  const member = getMemberRecord(userId);
  if (member?.display_name?.trim()) {
    return member.display_name.trim();
  }

  const user = getUserById(userId);
  return (
    user?.wechat_nickname?.trim() ||
    user?.phone?.trim() ||
    `会员${userId.slice(0, 6)}`
  );
}

function shareHousehold(userA: string, userB: string): boolean {
  const a = getMemberRecord(userA);
  const b = getMemberRecord(userB);
  return Boolean(a && b && a.household_id === b.household_id);
}

function dishLabel(recipeName: string | null | undefined, caption: string | null): string {
  if (recipeName?.trim()) {
    return `「${recipeName.trim()}」`;
  }
  const text = caption?.trim();
  if (text) {
    return text.length > 12 ? `「${text.slice(0, 12)}…」` : `「${text}」`;
  }
  return "";
}

export function notifyPlazaPostLiked(input: {
  postId: string;
  postAuthorId: string;
  actorUserId: string;
  recipeName?: string | null;
  caption?: string | null;
}): void {
  if (input.postAuthorId === input.actorUserId) {
    return;
  }

  const actorName = getDisplayName(input.actorUserId);
  const isFamily = shareHousehold(input.postAuthorId, input.actorUserId);
  const dish = dishLabel(input.recipeName, input.caption ?? null);

  createNotification({
    userId: input.postAuthorId,
    eventType: "plaza_post_liked",
    title: isFamily ? "家人赞了你的菜" : "晒菜收到新赞",
    body: `${actorName} 赞了你的晒菜${dish}`,
    payload: {
      actor_user_id: input.actorUserId,
      actor_display_name: actorName,
      target_user_id: input.postAuthorId,
      post_id: input.postId,
      link_path: `/plaza/posts/${input.postId}`,
    },
  });
}

export function notifyPlazaPostCommented(input: {
  postId: string;
  postAuthorId: string;
  actorUserId: string;
  recipeName?: string | null;
  caption?: string | null;
  commentPreview: string;
}): void {
  if (input.postAuthorId === input.actorUserId) {
    return;
  }

  const actorName = getDisplayName(input.actorUserId);
  const isFamily = shareHousehold(input.postAuthorId, input.actorUserId);
  const dish = dishLabel(input.recipeName, input.caption ?? null);
  const preview =
    input.commentPreview.length > 24
      ? `${input.commentPreview.slice(0, 24)}…`
      : input.commentPreview;

  createNotification({
    userId: input.postAuthorId,
    eventType: "plaza_post_commented",
    title: isFamily ? "家人评论了你的菜" : "晒菜收到新评论",
    body: `${actorName} 评论了你的晒菜${dish}：${preview}`,
    payload: {
      actor_user_id: input.actorUserId,
      actor_display_name: actorName,
      target_user_id: input.postAuthorId,
      post_id: input.postId,
      link_path: `/plaza/posts/${input.postId}`,
    },
  });
}
