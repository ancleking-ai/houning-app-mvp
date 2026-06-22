import re
from pathlib import Path

js = Path("client/dist/assets/index-Bc0U2YYu.js").read_text(encoding="utf-8", errors="replace")
strings = set(re.findall(r'"([^"\\]*(?:\\.[^"\\]*)*)"', js))
cn = sorted({s for s in strings if re.search(r"[\u4e00-\u9fff]", s)}, key=len)
out = Path("scripts/cn_strings.txt")
out.write_text("\n".join(cn), encoding="utf-8")
print("wrote", len(cn), "strings")
