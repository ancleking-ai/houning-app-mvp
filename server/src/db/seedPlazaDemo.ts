import { getDb } from "./connection.js";
import { getRecipeImageUrl } from "../constants/recipeImages.js";

const DEMO_USER_IDS = [
  "plaza_official",
  "plaza_demo_zhang",
  "plaza_demo_li",
  "plaza_demo_wang",
] as const;

const DEMO_POST_IDS = [
  "pdemo001",
  "pdemo002",
  "pdemo003",
  "pdemo004",
  "pdemo005",
  "pdemo006",
  "pdemo007",
  "pdemo008",
] as const;

function nowIso(): string {
  return new Date().toISOString();
}

function daysAgoIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

function recipeCover(recipeId: string): string {
  return getRecipeImageUrl(recipeId) ?? `/recipes/${recipeId}.svg`;
}

export function hasPlazaDemoContent(): boolean {
  const row = getDb()
    .prepare(
      `SELECT 1 FROM dish_posts WHERE post_id LIKE 'pdemo%' LIMIT 1`
    )
    .get();
  return Boolean(row);
}

/** 广场冷启动：官方 + 会员示范晒菜（幂等，已存在则跳过） */
export function seedPlazaDemoContent(): {
  skipped: boolean;
  users: number;
  posts: number;
} {
  if (hasPlazaDemoContent()) {
    return { skipped: true, users: 0, posts: 0 };
  }

  const db = getDb();
  const pilotStore = process.env.POS_PILOT_STORE_ID ?? "STORE-PILOT-001";
  const createdAt = nowIso();

  const insertUser = db.prepare(`
    INSERT INTO users (
      user_id, family_size, layout_preference, health_preferences,
      list_push_enabled, auth_provider, wechat_openid, wechat_unionid,
      wechat_nickname, wechat_avatar_url, phone,
      pos_member_id, pos_member_card_no, pos_member_tier, pos_member_points,
      pos_pilot_store_id, pos_synced_at, created_at, updated_at
    ) VALUES (
      @user_id, 2, 'family', '[]',
      1, @auth_provider, @wechat_openid, NULL,
      @wechat_nickname, NULL, NULL,
      NULL, NULL, NULL, NULL,
      NULL, NULL, @created_at, @created_at
    )
  `);

  const demoUsers: {
    user_id: string;
    wechat_nickname: string;
    auth_provider: string;
    wechat_openid: string | null;
  }[] = [
    {
      user_id: "plaza_official",
      wechat_nickname: "厚宁小厨",
      auth_provider: "wechat",
      wechat_openid: "mock_plaza_official",
    },
    {
      user_id: "plaza_demo_zhang",
      wechat_nickname: "张阿姨",
      auth_provider: "wechat",
      wechat_openid: "mock_plaza_zhang",
    },
    {
      user_id: "plaza_demo_li",
      wechat_nickname: "李师傅",
      auth_provider: "anonymous",
      wechat_openid: null,
    },
    {
      user_id: "plaza_demo_wang",
      wechat_nickname: "王奶奶",
      auth_provider: "anonymous",
      wechat_openid: null,
    },
  ];

  const demoPosts: {
    post_id: string;
    user_id: string;
    recipe_id: string;
    caption: string;
    like_count: number;
    favorite_count: number;
    comment_count: number;
    created_at: string;
  }[] = [
    {
      post_id: "pdemo001",
      user_id: "plaza_official",
      recipe_id: "R020",
      caption: "早餐来一碗南瓜小米粥，软糯香甜，老人孩子都爱喝～",
      like_count: 18,
      favorite_count: 6,
      comment_count: 3,
      created_at: daysAgoIso(1),
    },
    {
      post_id: "pdemo002",
      user_id: "plaza_demo_zhang",
      recipe_id: "R020",
      caption: "跟厚宁小厨学的，小米先泡半小时更稠！",
      like_count: 9,
      favorite_count: 2,
      comment_count: 1,
      created_at: daysAgoIso(2),
    },
    {
      post_id: "pdemo003",
      user_id: "plaza_demo_li",
      recipe_id: "R002",
      caption: "十分钟搞定西红柿炒蛋，下班回来正好开饭。",
      like_count: 14,
      favorite_count: 4,
      comment_count: 2,
      created_at: daysAgoIso(0),
    },
    {
      post_id: "pdemo004",
      user_id: "plaza_demo_wang",
      recipe_id: "R002",
      caption: "少油少盐版，适合控血压的老伴儿。",
      like_count: 7,
      favorite_count: 3,
      comment_count: 0,
      created_at: daysAgoIso(3),
    },
    {
      post_id: "pdemo005",
      user_id: "plaza_official",
      recipe_id: "R001",
      caption: "白菜炖豆腐，冬天暖胃又省钱，一份不到15块。",
      like_count: 22,
      favorite_count: 8,
      comment_count: 4,
      created_at: daysAgoIso(4),
    },
    {
      post_id: "pdemo006",
      user_id: "plaza_demo_zhang",
      recipe_id: "R012",
      caption: "菠菜鸡蛋汤，清淡快手，给孙子配饭刚好。",
      like_count: 5,
      favorite_count: 1,
      comment_count: 1,
      created_at: daysAgoIso(5),
    },
    {
      post_id: "pdemo007",
      user_id: "plaza_demo_li",
      recipe_id: "R005",
      caption: "丝瓜当季，和鸡蛋一起炒特别鲜。",
      like_count: 6,
      favorite_count: 2,
      comment_count: 0,
      created_at: daysAgoIso(6),
    },
    {
      post_id: "pdemo008",
      user_id: "plaza_demo_wang",
      recipe_id: "R008",
      caption: "冬瓜排骨汤炖了一小时，肉烂汤清，适合爸妈。",
      like_count: 11,
      favorite_count: 5,
      comment_count: 2,
      created_at: daysAgoIso(7),
    },
  ];

  const insertPost = db.prepare(`
    INSERT INTO dish_posts (
      post_id, user_id, recipe_id, caption, image_urls,
      status, like_count, favorite_count, comment_count,
      pilot_store_id, created_at, updated_at
    ) VALUES (
      @post_id, @user_id, @recipe_id, @caption, @image_urls,
      'published', @like_count, @favorite_count, @comment_count,
      @pilot_store_id, @created_at, @created_at
    )
  `);

  db.transaction(() => {
    for (const user of demoUsers) {
      insertUser.run({
        ...user,
        created_at: createdAt,
      });
    }

    for (const post of demoPosts) {
      insertPost.run({
        ...post,
        image_urls: JSON.stringify([recipeCover(post.recipe_id)]),
        pilot_store_id: pilotStore,
      });
    }
  })();

  return {
    skipped: false,
    users: demoUsers.length,
    posts: demoPosts.length,
  };
}

export { DEMO_USER_IDS, DEMO_POST_IDS };
