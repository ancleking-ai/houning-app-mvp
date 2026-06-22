import { randomUUID } from "node:crypto";
import { getDb } from "../db/connection.js";
import { getActiveBadgeLabel } from "./plazaBadges.js";
import {
  notifyPlazaPostCommented,
  notifyPlazaPostLiked,
} from "./plazaPush.js";
import { recipeExists } from "./recipes.js";
import { savePostImages } from "../utils/postImage.js";

export interface PlazaAuthor {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  badge_label?: string | null;
}

export interface PlazaPostSummary {
  post_id: string;
  user_id: string;
  author: PlazaAuthor;
  recipe_id: string | null;
  recipe_name: string | null;
  caption: string | null;
  image_urls: string[];
  like_count: number;
  favorite_count: number;
  comment_count: number;
  liked_by_me: boolean;
  favorited_by_me: boolean;
  created_at: string;
}

export interface PlazaComment {
  comment_id: string;
  post_id: string;
  user_id: string;
  author: PlazaAuthor;
  content: string;
  quick_tag: string | null;
  created_at: string;
}

export const PLAZA_COMMENT_QUICK_TAGS = [
  "看起来很好吃",
  "学到了",
  "很省钱",
  "适合老人",
  "也想做",
] as const;

export interface PlazaPostDetail extends PlazaPostSummary {
  comments?: PlazaComment[];
}

export interface CreatePlazaPostInput {
  user_id: string;
  caption?: string | null;
  recipe_id?: string | null;
  images: { image_base64: string; content_type: string }[];
  pilot_store_id?: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function mapAuthor(row: {
  user_id: string;
  wechat_nickname: string | null;
  phone: string | null;
  wechat_avatar_url: string | null;
}): PlazaAuthor {
  const display_name =
    row.wechat_nickname?.trim() ||
    row.phone?.trim() ||
    `会员${row.user_id.slice(0, 6)}`;

  return {
    user_id: row.user_id,
    display_name,
    avatar_url: row.wechat_avatar_url,
    badge_label: getActiveBadgeLabel(row.user_id),
  };
}

function parseImageUrls(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function loadPostRow(
  row: {
    post_id: string;
    user_id: string;
    recipe_id: string | null;
    caption: string | null;
    image_urls: string;
    like_count: number;
    favorite_count: number;
    comment_count: number;
    created_at: string;
    wechat_nickname: string | null;
    phone: string | null;
    wechat_avatar_url: string | null;
    recipe_name: string | null;
  },
  viewerUserId?: string | null
): PlazaPostSummary {
  const liked = viewerUserId
    ? Boolean(
        getDb()
          .prepare(`SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?`)
          .get(row.post_id, viewerUserId)
      )
    : false;

  const favorited = viewerUserId
    ? Boolean(
        getDb()
          .prepare(`SELECT 1 FROM post_favorites WHERE post_id = ? AND user_id = ?`)
          .get(row.post_id, viewerUserId)
      )
    : false;

  return {
    post_id: row.post_id,
    user_id: row.user_id,
    author: mapAuthor(row),
    recipe_id: row.recipe_id,
    recipe_name: row.recipe_name,
    caption: row.caption,
    image_urls: parseImageUrls(row.image_urls),
    like_count: row.like_count,
    favorite_count: row.favorite_count ?? 0,
    comment_count: row.comment_count ?? 0,
    liked_by_me: liked,
    favorited_by_me: favorited,
    created_at: row.created_at,
  };
}

const POST_SELECT = `
  p.post_id, p.user_id, p.recipe_id, p.caption, p.image_urls,
  p.like_count, p.favorite_count, p.comment_count, p.created_at,
  u.wechat_nickname, u.phone, u.wechat_avatar_url,
  r.recipe_name
`;

const POST_FROM = `
  FROM dish_posts p
  JOIN users u ON u.user_id = p.user_id
  LEFT JOIN recipes r ON r.recipe_id = p.recipe_id
`;

export function createPlazaPost(input: CreatePlazaPostInput): PlazaPostDetail {
  const caption = input.caption?.trim() || null;
  if (caption && caption.length > 200) {
    throw new Error("文案不能超过 200 字");
  }

  if (input.recipe_id) {
    if (!recipeExists(input.recipe_id)) {
      throw new Error(`菜谱 ${input.recipe_id} 不存在`);
    }
  }

  const todayCount = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM dish_posts
       WHERE user_id = ? AND substr(created_at, 1, 10) = substr(?, 1, 10)`
    )
    .get(input.user_id, nowIso()) as { n: number };
  if (todayCount.n >= 3) {
    throw new Error("每天最多发布 3 条晒菜");
  }

  const post_id = randomUUID().replace(/-/g, "").slice(0, 16);
  const imageUrls = savePostImages(post_id, input.images);
  const created_at = nowIso();

  getDb()
    .prepare(
      `INSERT INTO dish_posts (
         post_id, user_id, recipe_id, caption, image_urls, status,
         pilot_store_id, like_count, favorite_count, comment_count, created_at, updated_at
       ) VALUES (
         @post_id, @user_id, @recipe_id, @caption, @image_urls, 'published',
         @pilot_store_id, 0, 0, 0, @created_at, @updated_at
       )`
    )
    .run({
      post_id,
      user_id: input.user_id,
      recipe_id: input.recipe_id ?? null,
      caption,
      image_urls: JSON.stringify(imageUrls),
      pilot_store_id: input.pilot_store_id ?? null,
      created_at,
      updated_at: created_at,
    });

  const post = getPlazaPostById(post_id, input.user_id);
  if (!post) {
    throw new Error("发布失败");
  }
  return post;
}

export function listPlazaFeed(options: {
  sort?: "new" | "hot";
  limit?: number;
  offset?: number;
  viewer_user_id?: string | null;
  recipe_id?: string | null;
}): { posts: PlazaPostSummary[]; total: number } {
  const sort = options.sort === "hot" ? "hot" : "new";
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const offset = Math.max(options.offset ?? 0, 0);
  const recipeId =
    typeof options.recipe_id === "string" && options.recipe_id.trim()
      ? options.recipe_id.trim()
      : null;

  const orderBy =
    sort === "hot"
      ? `(p.like_count + p.favorite_count * 2 + p.comment_count) DESC, p.created_at DESC`
      : "p.created_at DESC";

  const recipeClause = recipeId ? " AND p.recipe_id = ?" : "";
  const countParams = recipeId ? [recipeId] : [];
  const listParams = recipeId ? [recipeId, limit, offset] : [limit, offset];

  const totalRow = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM dish_posts p
       WHERE p.status = 'published'${recipeClause}`
    )
    .get(...countParams) as { n: number };

  const rows = getDb()
    .prepare(
      `SELECT ${POST_SELECT}
       ${POST_FROM}
       WHERE p.status = 'published'${recipeClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`
    )
    .all(...listParams) as Parameters<typeof loadPostRow>[0][];

  return {
    posts: rows.map((row) => loadPostRow(row, options.viewer_user_id)),
    total: totalRow.n,
  };
}

export function getPlazaPostById(
  postId: string,
  viewerUserId?: string | null
): PlazaPostDetail | null {
  const row = getDb()
    .prepare(
      `SELECT ${POST_SELECT}
       ${POST_FROM}
       WHERE p.post_id = ? AND p.status = 'published'`
    )
    .get(postId) as Parameters<typeof loadPostRow>[0] | undefined;

  if (!row) {
    return null;
  }

  return loadPostRow(row, viewerUserId);
}

export function togglePlazaPostLike(
  postId: string,
  userId: string
): { liked: boolean; like_count: number } {
  const post = getDb()
    .prepare(
      `SELECT p.post_id, p.like_count, p.status, p.user_id, p.caption, r.recipe_name
       FROM dish_posts p
       LEFT JOIN recipes r ON r.recipe_id = p.recipe_id
       WHERE p.post_id = ?`
    )
    .get(postId) as
    | {
        post_id: string;
        like_count: number;
        status: string;
        user_id: string;
        caption: string | null;
        recipe_name: string | null;
      }
    | undefined;

  if (!post || post.status !== "published") {
    throw new Error("作品不存在或已下架");
  }

  const existing = getDb()
    .prepare(`SELECT 1 FROM post_likes WHERE post_id = ? AND user_id = ?`)
    .get(postId, userId);

  const db = getDb();
  if (existing) {
    db.transaction(() => {
      db.prepare(`DELETE FROM post_likes WHERE post_id = ? AND user_id = ?`).run(
        postId,
        userId
      );
      db.prepare(
        `UPDATE dish_posts SET like_count = CASE WHEN like_count > 0 THEN like_count - 1 ELSE 0 END, updated_at = ? WHERE post_id = ?`
      ).run(nowIso(), postId);
    })();
  } else {
    db.transaction(() => {
      db.prepare(
        `INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?, ?, ?)`
      ).run(postId, userId, nowIso());
      db.prepare(
        `UPDATE dish_posts SET like_count = like_count + 1, updated_at = ? WHERE post_id = ?`
      ).run(nowIso(), postId);
    })();
  }

  const updated = getDb()
    .prepare(`SELECT like_count FROM dish_posts WHERE post_id = ?`)
    .get(postId) as { like_count: number };

  if (!existing) {
    notifyPlazaPostLiked({
      postId,
      postAuthorId: post.user_id,
      actorUserId: userId,
      recipeName: post.recipe_name,
      caption: post.caption,
    });
  }

  return {
    liked: !existing,
    like_count: updated.like_count,
  };
}

export function hidePlazaPost(postId: string): void {
  const result = getDb()
    .prepare(`UPDATE dish_posts SET status = 'hidden', updated_at = ? WHERE post_id = ?`)
    .run(nowIso(), postId);
  if (result.changes === 0) {
    throw new Error(`作品 ${postId} 不存在`);
  }
}

export function restorePlazaPost(postId: string): void {
  const result = getDb()
    .prepare(`UPDATE dish_posts SET status = 'published', updated_at = ? WHERE post_id = ?`)
    .run(nowIso(), postId);
  if (result.changes === 0) {
    throw new Error(`作品 ${postId} 不存在`);
  }
}

export function listPlazaPostsByUser(
  userId: string,
  viewerUserId?: string | null
): PlazaPostSummary[] {
  const rows = getDb()
    .prepare(
      `SELECT ${POST_SELECT}
       ${POST_FROM}
       WHERE p.user_id = ? AND p.status = 'published'
       ORDER BY p.created_at DESC
       LIMIT 50`
    )
    .all(userId) as Parameters<typeof loadPostRow>[0][];

  return rows.map((row) => loadPostRow(row, viewerUserId));
}

export function listPlazaPostsForAdmin(status?: "published" | "hidden") {
  const where = status ? `WHERE p.status = @status` : "";
  const rows = getDb()
    .prepare(
      `SELECT ${POST_SELECT}, p.status
       ${POST_FROM}
       ${where}
       ORDER BY p.created_at DESC
       LIMIT 100`
    )
    .all(status ? { status } : {}) as (Parameters<typeof loadPostRow>[0] & {
    status: string;
  })[];

  return rows.map((row) => ({
    ...loadPostRow(row),
    status: row.status,
  }));
}

function assertPublishedPost(postId: string): void {
  const post = getDb()
    .prepare(`SELECT status FROM dish_posts WHERE post_id = ?`)
    .get(postId) as { status: string } | undefined;
  if (!post || post.status !== "published") {
    throw new Error("作品不存在或已下架");
  }
}

export function togglePlazaPostFavorite(
  postId: string,
  userId: string
): { favorited: boolean; favorite_count: number } {
  assertPublishedPost(postId);

  const existing = getDb()
    .prepare(`SELECT 1 FROM post_favorites WHERE post_id = ? AND user_id = ?`)
    .get(postId, userId);

  const db = getDb();
  if (existing) {
    db.transaction(() => {
      db.prepare(`DELETE FROM post_favorites WHERE post_id = ? AND user_id = ?`).run(
        postId,
        userId
      );
      db.prepare(
        `UPDATE dish_posts SET favorite_count = CASE WHEN favorite_count > 0 THEN favorite_count - 1 ELSE 0 END, updated_at = ? WHERE post_id = ?`
      ).run(nowIso(), postId);
    })();
  } else {
    db.transaction(() => {
      db.prepare(
        `INSERT INTO post_favorites (post_id, user_id, created_at) VALUES (?, ?, ?)`
      ).run(postId, userId, nowIso());
      db.prepare(
        `UPDATE dish_posts SET favorite_count = favorite_count + 1, updated_at = ? WHERE post_id = ?`
      ).run(nowIso(), postId);
    })();
  }

  const updated = getDb()
    .prepare(`SELECT favorite_count FROM dish_posts WHERE post_id = ?`)
    .get(postId) as { favorite_count: number };

  return {
    favorited: !existing,
    favorite_count: updated.favorite_count,
  };
}

function mapCommentRow(row: {
  comment_id: string;
  post_id: string;
  user_id: string;
  content: string;
  quick_tag: string | null;
  created_at: string;
  wechat_nickname: string | null;
  phone: string | null;
  wechat_avatar_url: string | null;
}): PlazaComment {
  return {
    comment_id: row.comment_id,
    post_id: row.post_id,
    user_id: row.user_id,
    author: mapAuthor(row),
    content: row.content,
    quick_tag: row.quick_tag,
    created_at: row.created_at,
  };
}

export function listPlazaComments(postId: string): PlazaComment[] {
  assertPublishedPost(postId);

  const rows = getDb()
    .prepare(
      `SELECT c.comment_id, c.post_id, c.user_id, c.content, c.quick_tag, c.created_at,
              u.wechat_nickname, u.phone, u.wechat_avatar_url
       FROM post_comments c
       JOIN users u ON u.user_id = c.user_id
       WHERE c.post_id = ?
       ORDER BY c.created_at ASC
       LIMIT 100`
    )
    .all(postId) as Parameters<typeof mapCommentRow>[0][];

  return rows.map(mapCommentRow);
}

export function addPlazaComment(input: {
  post_id: string;
  user_id: string;
  content: string;
  quick_tag?: string | null;
}): PlazaComment {
  assertPublishedPost(input.post_id);

  const content = input.content.trim();
  if (!content) {
    throw new Error("评论内容不能为空");
  }
  if (content.length > 100) {
    throw new Error("评论不能超过 100 字");
  }

  const quick_tag = input.quick_tag?.trim() || null;
  if (
    quick_tag &&
    !PLAZA_COMMENT_QUICK_TAGS.includes(quick_tag as (typeof PLAZA_COMMENT_QUICK_TAGS)[number])
  ) {
    throw new Error("无效的快速标签");
  }

  const comment_id = randomUUID().replace(/-/g, "").slice(0, 16);
  const created_at = nowIso();

  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO post_comments (
         comment_id, post_id, user_id, content, quick_tag, created_at
       ) VALUES (
         @comment_id, @post_id, @user_id, @content, @quick_tag, @created_at
       )`
    ).run({
      comment_id,
      post_id: input.post_id,
      user_id: input.user_id,
      content,
      quick_tag,
      created_at,
    });
    db.prepare(
      `UPDATE dish_posts SET comment_count = comment_count + 1, updated_at = ? WHERE post_id = ?`
    ).run(nowIso(), input.post_id);
  })();

  const row = getDb()
    .prepare(
      `SELECT c.comment_id, c.post_id, c.user_id, c.content, c.quick_tag, c.created_at,
              u.wechat_nickname, u.phone, u.wechat_avatar_url
       FROM post_comments c
       JOIN users u ON u.user_id = c.user_id
       WHERE c.comment_id = ?`
    )
    .get(comment_id) as Parameters<typeof mapCommentRow>[0];

  const postMeta = getDb()
    .prepare(
      `SELECT p.user_id, p.caption, r.recipe_name
       FROM dish_posts p
       LEFT JOIN recipes r ON r.recipe_id = p.recipe_id
       WHERE p.post_id = ?`
    )
    .get(input.post_id) as
    | { user_id: string; caption: string | null; recipe_name: string | null }
    | undefined;

  if (postMeta) {
    notifyPlazaPostCommented({
      postId: input.post_id,
      postAuthorId: postMeta.user_id,
      actorUserId: input.user_id,
      recipeName: postMeta.recipe_name,
      caption: postMeta.caption,
      commentPreview: content,
    });
  }

  return mapCommentRow(row);
}

export function listPlazaFavoritesByUser(
  userId: string,
  viewerUserId?: string | null
): PlazaPostSummary[] {
  const rows = getDb()
    .prepare(
      `SELECT ${POST_SELECT}
       ${POST_FROM}
       JOIN post_favorites pf ON pf.post_id = p.post_id
       WHERE pf.user_id = ? AND p.status = 'published'
       ORDER BY pf.created_at DESC
       LIMIT 50`
    )
    .all(userId) as Parameters<typeof loadPostRow>[0][];

  return rows.map((row) => loadPostRow(row, viewerUserId));
}

export function getPlazaPostDetail(
  postId: string,
  viewerUserId?: string | null
): PlazaPostDetail | null {
  const post = getPlazaPostById(postId, viewerUserId);
  if (!post) {
    return null;
  }
  return {
    ...post,
    comments: listPlazaComments(postId),
  };
}

export interface PlazaRecipeCluster {
  recipe_id: string;
  recipe_name: string;
  recipe_image_url: string | null;
  post_count: number;
  total_likes: number;
  total_comments: number;
  latest_post_at: string;
  sample_post_images: string[];
}

export interface PlazaRecipePostsResult {
  recipe_id: string;
  recipe_name: string;
  recipe_image_url: string | null;
  post_count: number;
  posts: PlazaPostSummary[];
  total: number;
}

export function listPlazaRecipeClusters(options: {
  limit?: number;
  offset?: number;
}): { clusters: PlazaRecipeCluster[]; total: number } {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const offset = Math.max(options.offset ?? 0, 0);

  const totalRow = getDb()
    .prepare(
      `SELECT COUNT(DISTINCT recipe_id) AS n FROM dish_posts
       WHERE status = 'published' AND recipe_id IS NOT NULL`
    )
    .get() as { n: number };

  const rows = getDb()
    .prepare(
      `SELECT p.recipe_id, r.recipe_name, r.image_url AS recipe_image_url,
              COUNT(*) AS post_count,
              SUM(p.like_count) AS total_likes,
              SUM(p.comment_count) AS total_comments,
              MAX(p.created_at) AS latest_post_at
       FROM dish_posts p
       JOIN recipes r ON r.recipe_id = p.recipe_id
       WHERE p.status = 'published' AND p.recipe_id IS NOT NULL
       GROUP BY p.recipe_id
       ORDER BY post_count DESC, total_likes DESC, latest_post_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset) as {
    recipe_id: string;
    recipe_name: string;
    recipe_image_url: string | null;
    post_count: number;
    total_likes: number;
    total_comments: number;
    latest_post_at: string;
  }[];

  const sampleStmt = getDb().prepare(
    `SELECT image_urls FROM dish_posts
     WHERE recipe_id = ? AND status = 'published'
     ORDER BY like_count DESC, created_at DESC
     LIMIT 3`
  );

  const clusters: PlazaRecipeCluster[] = rows.map((row) => {
    const samples = sampleStmt.all(row.recipe_id) as { image_urls: string }[];
    const sample_post_images = samples
      .flatMap((item) => parseImageUrls(item.image_urls).slice(0, 1))
      .slice(0, 3);

    return {
      recipe_id: row.recipe_id,
      recipe_name: row.recipe_name,
      recipe_image_url: row.recipe_image_url,
      post_count: row.post_count,
      total_likes: row.total_likes,
      total_comments: row.total_comments,
      latest_post_at: row.latest_post_at,
      sample_post_images,
    };
  });

  return { clusters, total: totalRow.n };
}

export function getPlazaRecipePosts(
  recipeId: string,
  options: {
    sort?: "new" | "hot";
    limit?: number;
    offset?: number;
    viewer_user_id?: string | null;
  }
): PlazaRecipePostsResult | null {
  const recipe = getDb()
    .prepare(`SELECT recipe_id, recipe_name, image_url FROM recipes WHERE recipe_id = ?`)
    .get(recipeId) as
    | { recipe_id: string; recipe_name: string; image_url: string | null }
    | undefined;

  if (!recipe) {
    return null;
  }

  const feed = listPlazaFeed({
    sort: options.sort,
    limit: options.limit,
    offset: options.offset,
    viewer_user_id: options.viewer_user_id,
    recipe_id: recipeId,
  });

  return {
    recipe_id: recipe.recipe_id,
    recipe_name: recipe.recipe_name,
    recipe_image_url: recipe.image_url,
    post_count: feed.total,
    posts: feed.posts,
    total: feed.total,
  };
}
