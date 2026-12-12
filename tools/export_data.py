# -*- coding: utf-8 -*-
"""从 suangua.py 导出网页版数据表 docs/data.js

用法（在仓库根目录）：
    python tools/export_data.py

改过 suangua.py 里的经文 / 纳甲 / 卦气等数据后，跑一次这个脚本再部署即可。
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import suangua as sg  # noqa: E402

KEYS = [
    "LUNAR_INFO", "GUA64_INDEX", "GUA64_NAME", "GUA_CI", "GUA_XIANG",
    "GUA_TUAN", "YAO_CI", "YAO_XIANG", "NAJIA", "ZHI_ELEMENT",
    "QG_SEQ", "QG_MONTH", "BI_GUA_NO", "BI_GUA_YANG", "BI_GUA_NAME",
    "BI_GUA_MONTH", "BA_GUA", "WU_XING", "WU_XING_NAME", "TIAN_GAN",
    "DI_ZHI", "YUE_MING", "RI_MING", "YAO_MING", "WANG_SHUAI_NAME",
    "WANG_SHUAI_POWER", "SHENG_NEXT", "KE_NEXT",
]

data = {}
for k in KEYS:
    data[k] = getattr(sg, k)
data["WU_XING_INDEX"] = {str(k): v for k, v in sg.WU_XING_INDEX.items()}

js = (
    "/* 由 tools/export_data.py 从 suangua.py 自动导出，请勿手改 */\n"
    "const SUANGUA_DATA = "
    + json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    + ";\n"
    "if (typeof module !== 'undefined' && module.exports) { module.exports = SUANGUA_DATA; }\n"
)

out = os.path.join(ROOT, "docs", "data.js")
with open(out, "w", encoding="utf-8", newline="\n") as f:
    f.write(js)
print("wrote", out, len(js.encode("utf-8")), "bytes")
