#!/usr/bin/env python3
"""Fix UTF-8 corruption where last byte of CJK char was replaced with 0x3F (?)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "client" / "src"

# Common 3-byte UTF-8 last bytes for corrupted patterns (heuristic fixes)
# When we see E? xx 3F or similar, try to fix known strings from context

REPLACEMENTS = [
    ("加载?..", "加载中..."),
    ("加载?", "加载中"),
    ("开发环境快速修?/p>", "开发环境快速修复</p>"),
    ("若仍失败?code", "若仍失败，运行 <code"),
    ("首次使用?code", "首次使用请运行 <code"),
    ('aria-label="加载?>', 'aria-label="加载中">'),
    ("保存失败，请重试", "保存失败，请重试"),  # keep
    ("????????", "保存失败，请重试"),
    ("????..", "保存中..."),
    ("????", "我的"),
    ("????????", "查看已发布的作品"),
    ("????????", "收藏过的广场作品"),
    ("?????????????", "厨神、勤俭持家、孝子贤孙"),
    ("??????????", "晒菜与榜单奖励优惠券"),
    ("????", "界面版本"),
    ("????", "健康偏好"),
    ("已选：", "已选："),
    ("???", "已选："),
    ("??????", "家庭用餐人数"),
    ("???1 ??8 ??/p>", "可选 1 – 8 人</p>"),
    ("?????>", "清单推送\">"),
    ("????", "价格监控"),
    ("??????", "与小宁的对话"),
    ("????", "通知中心"),
    ("?????????", "老年版已简化功能"),
    ("??????????????", "完成采购后自动跳转菜谱推荐"),
    ("????", "微信用户"),
    ("??????", "未绑定会员卡"),
    ("??", "匿名"),
    ("返回", "返回"),
    ("??", "›"),
    ("满30减3 · 满50减8 · 满80减15", "满30减3 · 满50减8 · 满80减15"),
]

def fix_file(path: Path) -> bool:
    try:
        text = path.read_text(encoding="utf-8", errors="surrogateescape")
    except Exception:
        raw = path.read_bytes()
        text = raw.decode("utf-8", errors="replace")

    original = text
    for old, new in REPLACEMENTS:
        text = text.replace(old, new)

    # Fix lone replacement chars in common UI patterns
    text = text.replace("\ufffd", "")

    if text != original:
        path.write_text(text, encoding="utf-8")
        return True
    return False


def main():
    fixed = 0
    for path in ROOT.rglob("*.tsx"):
        if "admin" in path.parts:
            continue
        if fix_file(path):
            fixed += 1
            print("fixed", path.relative_to(ROOT))
    print("done", fixed)


if __name__ == "__main__":
    main()
