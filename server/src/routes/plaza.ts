import { Router } from "express";
import { optionalAuth } from "../middleware/auth.js";
import {
  addPlazaComment,
  createPlazaPost,
  getPlazaPostDetail,
  getPlazaPostById,
  getPlazaRecipePosts,
  listPlazaComments,
  listPlazaFeed,
  listPlazaFavoritesByUser,
  listPlazaPostsByUser,
  listPlazaRecipeClusters,
  togglePlazaPostFavorite,
  togglePlazaPostLike,
} from "../services/plazaPosts.js";
import {
  getLeaderboardMeta,
  getActiveBadgeLabel,
  listLeaderboard,
  listUserBadges,
  type BadgeType,
} from "../services/plazaBadges.js";
import { issueFirstPostCoupon, listUserCoupons } from "../services/plazaCoupons.js";
import { getUserById } from "../services/users.js";

const router = Router();

router.use(optionalAuth);

function viewerUserId(req: import("express").Request): string | null {
  if (req.authUserId) {
    return req.authUserId;
  }
  const fromQuery = req.query.user_id;
  return typeof fromQuery === "string" && fromQuery.trim() ? fromQuery.trim() : null;
}
function resolvePlazaUserId(
  req: import("express").Request,
  supplied?: unknown
): string | null {
  if (req.authUserId) {
    return req.authUserId;
  }
  if (typeof supplied === "string" && supplied.trim()) {
    return supplied.trim();
  }
  return null;
}

function requirePlazaUser(
  req: import("express").Request,
  res: import("express").Response,
  supplied?: unknown
): string | null {
  const userId = resolvePlazaUserId(req, supplied);
  if (!userId) {
    res.status(401).json({ error: "请先登录或提供 user_id" });
    return null;
  }
  if (req.authUserId && req.authUserId !== userId) {
    res.status(403).json({ error: "无权操作该用户数据" });
    return null;
  }
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return null;
  }
  return userId;
}

router.get("/feed", (req, res) => {
  const sort = req.query.sort === "hot" ? "hot" : "new";
  const limit = Number(req.query.limit) || 20;
  const offset = Number(req.query.offset) || 0;
  const recipe_id =
    typeof req.query.recipe_id === "string" && req.query.recipe_id.trim()
      ? req.query.recipe_id.trim()
      : null;

  const result = listPlazaFeed({
    sort,
    limit,
    offset,
    viewer_user_id: viewerUserId(req),
    recipe_id,
  });

  res.json(result);
});

router.get("/follow-along", (req, res) => {
  const limit = Number(req.query.limit) || 20;
  const offset = Number(req.query.offset) || 0;
  res.json(listPlazaRecipeClusters({ limit, offset }));
});

router.get("/recipes/:recipeId/posts", (req, res) => {
  const sort = req.query.sort === "new" ? "new" : "hot";
  const limit = Number(req.query.limit) || 20;
  const offset = Number(req.query.offset) || 0;

  const result = getPlazaRecipePosts(req.params.recipeId, {
    sort,
    limit,
    offset,
    viewer_user_id: viewerUserId(req),
  });

  if (!result) {
    res.status(404).json({ error: "菜谱不存在" });
    return;
  }

  res.json(result);
});

router.get("/posts/:postId", (req, res) => {
  const includeComments = req.query.comments !== "0";
  const viewer = viewerUserId(req);
  if (includeComments) {
    const post = getPlazaPostDetail(req.params.postId, viewer);
    if (!post) {
      res.status(404).json({ error: "作品不存在或已下架" });
      return;
    }
    res.json(post);
    return;
  }
  const post = getPlazaPostById(req.params.postId, viewer);
  if (!post) {
    res.status(404).json({ error: "作品不存在或已下架" });
    return;
  }
  res.json(post);
});

router.post("/posts", (req, res) => {
  const { caption, recipe_id, images, user_id } = req.body ?? {};
  const actingUserId = requirePlazaUser(req, res, user_id);
  if (!actingUserId) {
    return;
  }

  if (!Array.isArray(images) || images.length === 0) {
    res.status(400).json({ error: "请上传至少 1 张图片" });
    return;
  }

  try {
    const post = createPlazaPost({
      user_id: actingUserId,
      caption: typeof caption === "string" ? caption : null,
      recipe_id: typeof recipe_id === "string" && recipe_id.trim() ? recipe_id : null,
      images,
      pilot_store_id: process.env.POS_PILOT_STORE_ID ?? null,
    });
    const issued_coupon = issueFirstPostCoupon(actingUserId);
    res.status(201).json({ post, issued_coupon });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "发布失败" });
  }
});

router.get("/users/:userId/posts", (req, res) => {
  if (!getUserById(req.params.userId)) {
    res.status(404).json({ error: `用户 ${req.params.userId} 不存在` });
    return;
  }

  res.json({
    posts: listPlazaPostsByUser(req.params.userId, viewerUserId(req)),
  });
});

router.post("/posts/:postId/like", (req, res) => {
  const userId = requirePlazaUser(req, res, req.body?.user_id);
  if (!userId) {
    return;
  }

  try {
    const result = togglePlazaPostLike(req.params.postId, userId);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "操作失败";
    res.status(message.includes("不存在") ? 404 : 400).json({ error: message });
  }
});

router.post("/posts/:postId/favorite", (req, res) => {
  const userId = requirePlazaUser(req, res, req.body?.user_id);
  if (!userId) {
    return;
  }

  try {
    const result = togglePlazaPostFavorite(req.params.postId, userId);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "操作失败";
    res.status(message.includes("不存在") ? 404 : 400).json({ error: message });
  }
});

router.get("/posts/:postId/comments", (req, res) => {
  try {
    res.json({ comments: listPlazaComments(req.params.postId) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "加载失败";
    res.status(message.includes("不存在") ? 404 : 400).json({ error: message });
  }
});

router.post("/posts/:postId/comments", (req, res) => {
  const userId = requirePlazaUser(req, res, req.body?.user_id);
  if (!userId) {
    return;
  }

  const { content, quick_tag } = req.body ?? {};
  if (typeof content !== "string") {
    res.status(400).json({ error: "content 必填" });
    return;
  }

  try {
    const comment = addPlazaComment({
      post_id: req.params.postId,
      user_id: userId,
      content,
      quick_tag: typeof quick_tag === "string" ? quick_tag : null,
    });
    res.status(201).json(comment);
  } catch (err) {
    const message = err instanceof Error ? err.message : "评论失败";
    res.status(message.includes("不存在") ? 404 : 400).json({ error: message });
  }
});

router.get("/users/:userId/favorites", (req, res) => {
  if (!getUserById(req.params.userId)) {
    res.status(404).json({ error: `用户 ${req.params.userId} 不存在` });
    return;
  }

  res.json({
    posts: listPlazaFavoritesByUser(req.params.userId, viewerUserId(req)),
  });
});

const BADGE_TYPES = new Set(["chef", "frugal", "filial"]);

router.get("/leaderboard", (req, res) => {
  const raw = req.query.type;
  const type = typeof raw === "string" && BADGE_TYPES.has(raw) ? (raw as BadgeType) : "chef";
  res.json({
    meta: getLeaderboardMeta(type),
    entries: listLeaderboard(type),
  });
});

router.get("/users/:userId/badges", (req, res) => {
  if (!getUserById(req.params.userId)) {
    res.status(404).json({ error: `用户 ${req.params.userId} 不存在` });
    return;
  }
  const rawScope = typeof req.query.scope === "string" ? req.query.scope : "all";
  const scope =
    rawScope === "care" || rawScope === "plaza" || rawScope === "all" ? rawScope : "all";
  res.json({ badges: listUserBadges(req.params.userId, scope) });
});

router.get("/users/:userId/active-badge", (req, res) => {
  if (!getUserById(req.params.userId)) {
    res.status(404).json({ error: `用户 ${req.params.userId} 不存在` });
    return;
  }
  res.json({ label: getActiveBadgeLabel(req.params.userId) });
});

router.get("/users/:userId/coupons", (req, res) => {
  const userId = req.params.userId;
  if (!getUserById(userId)) {
    res.status(404).json({ error: `用户 ${userId} 不存在` });
    return;
  }
  if (req.authUserId && req.authUserId !== userId) {
    res.status(403).json({ error: "无权查看该用户券包" });
    return;
  }
  res.json({ coupons: listUserCoupons(userId) });
});

export default router;
