#!/usr/bin/env python3
"""
Extract public Vocabulary (2,245 entries across 25 TOEIC topics) and
TOEIC Grammar Roadmap (15 lessons across 3 stages + 3 stage checkpoints)
from toeicmaster.com.vn into shared/config/ JSON files for automatic DB seeding.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
VOCAB_OUT = REPO_ROOT / "shared" / "config" / "toeic-topic-vocab.json"
GRAMMAR_OUT = REPO_ROOT / "shared" / "config" / "toeic-grammar-roadmap.json"

BASE_URL = "https://www.toeicmaster.com.vn"
VOCAB_CHUNK_URL = f"{BASE_URL}/_next/static/chunks/39fjxil2c0k6o.js"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
}

TOPIC_META: dict[str, tuple[int, str, str]] = {
    "contracts": (1, "Hợp đồng & Pháp lý", "Contracts & Legal"),
    "corporate": (2, "Doanh nghiệp & Quản lý", "Corporate & Management"),
    "personnel": (3, "Nhân sự & Tuyển dụng", "Personnel & HR"),
    "finance": (4, "Tài chính & Kế toán", "Finance & Accounting"),
    "marketing": (5, "Tiếp thị & Bán hàng", "Marketing & Sales"),
    "office": (6, "Văn phòng & Hành chính", "Office & Administration"),
    "logistics": (7, "Mua sắm & Chuỗi cung ứng", "Purchasing & Logistics"),
    "manufacturing": (8, "Sản xuất & Chất lượng", "Manufacturing & Quality"),
    "travel": (9, "Du lịch & Công tác", "Travel & Hospitality"),
    "real_estate": (10, "Bất động sản & Cơ sở vật chất", "Real Estate & Facilities"),
    "customer_service": (11, "Chăm sóc Khách hàng", "Customer Relations"),
    "health": (12, "Sức khỏe & Y tế", "Health & Medical"),
    "dining": (13, "Ăn uống & Nhà hàng", "Dining & Food Service"),
    "technology": (14, "Công nghệ & CNTT", "Technology & IT"),
    "transport": (15, "Giao thông & Đi lại", "Transportation & Commuting"),
    "retail": (16, "Cửa hàng & Bán lẻ", "Shopping & Retail"),
    "events": (17, "Sự kiện, Truyền thông & Giải trí", "Arts, Media & Events"),
    "collocations_paraphrase": (18, "Cụm từ & Paraphrase Đọc hiểu", "Collocations & Paraphrase"),
    "verb_collocations": (19, "Cụm động từ công sở Part 5–6", "Verb Collocations"),
    "adj_prepositions": (20, "Cụm tính từ + Giới từ Part 5–6", "Adjective + Preposition"),
    "verb_patterns": (21, "Cấu trúc To-V / V-ing Part 5–6", "To-V & V-ing Patterns"),
    "phrasal_verbs": (22, "Phrasal Verbs hay ra đề", "TOEIC Phrasal Verbs"),
    "confusing_words": (23, "Cặp từ dễ nhầm lẫn Part 5", "Confusing Words (Part 5)"),
    "picture": (24, "Tả tranh Part 1", "Picture Description (Part 1)"),
    "common": (25, "Từ thông dụng trong đề", "Common Test Words"),
}

GRAMMAR_ROADMAP_SLUGS = [
    # Stage 1: Foundation (450+)
    ("foundation", 1, "450+", "Nền tảng ngữ pháp", "nen-tang-cau"),
    ("foundation", 1, "450+", "Nền tảng ngữ pháp", "nen-tang-tu-loai"),
    ("foundation", 1, "450+", "Nền tảng ngữ pháp", "nen-tang-dong-tu"),
    ("foundation", 1, "450+", "Nền tảng ngữ pháp", "nen-tang-thi"),
    # Stage 2: Frequent (650+)
    ("frequent", 2, "650+", "Hay gặp trong đề", "tu-vung-cong-so"),
    ("frequent", 2, "650+", "Hay gặp trong đề", "tu-loai"),
    ("frequent", 2, "650+", "Hay gặp trong đề", "gioi-tu-lien-tu"),
    ("frequent", 2, "650+", "Hay gặp trong đề", "thi-dong-tu"),
    ("frequent", 2, "650+", "Hay gặp trong đề", "dai-tu"),
    ("frequent", 2, "650+", "Hay gặp trong đề", "v-ing-to-v"),
    # Stage 3: Less frequent / Advanced (800+)
    ("less", 3, "800+", "Nâng cao & ít gặp hơn", "cau-truc-cau"),
    ("less", 3, "800+", "Nâng cao & ít gặp hơn", "luong-tu"),
    ("less", 3, "800+", "Nâng cao & ít gặp hơn", "so-sanh"),
    ("less", 3, "800+", "Nâng cao & ít gặp hơn", "menh-de-quan-he"),
    ("less", 3, "800+", "Nâng cao & ít gặp hơn", "cau-dieu-kien"),
]

CHECKPOINT_STAGES = [
    ("foundation", 1, "450+", "Checkpoint Chặng 1 · Nền tảng (450+)", 7),
    ("frequent", 2, "650+", "Checkpoint Chặng 2 · Hay gặp (650+)", 8),
    ("less", 3, "800+", "Checkpoint Chặng 3 · Nâng cao (800+)", 8),
]


def fetch(url: str, retries: int = 4) -> str:
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception as exc:
            last_err = exc
            time.sleep(1.0 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last_err}")


def extract_vocabulary() -> list[dict[str, Any]]:
    print("Fetching vocabulary chunk...")
    vjs = fetch(VOCAB_CHUNK_URL)
    node_code = r"""
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const exportsMap = {};
globalThis.TURBOPACK = {
  push(arr) {
    for (let i = 1; i < arr.length; i += 2) {
      const fn = arr[i + 1];
      if (typeof fn === 'function') {
        const mod = {
          s(pairs) {
            for (let j = 0; j < pairs.length; j += 3) {
              exportsMap[pairs[j]] = pairs[j + 2];
            }
          },
          i() { return {}; }
        };
        try { fn(mod, {}, () => ({})); } catch {}
      }
    }
  }
};
eval(src);
process.stdout.write(JSON.stringify(exportsMap.VOCABULARY_DATA || []));
"""
    with tempfile.TemporaryDirectory() as td:
        vp = Path(td) / "vocab.js"
        np = Path(td) / "eval.js"
        vp.write_text(vjs, encoding="utf-8")
        np.write_text(node_code, encoding="utf-8")
        proc = subprocess.run(["node", str(np), str(vp)], capture_output=True, text=True, encoding="utf-8", check=True)
        raw_items = json.loads(proc.stdout)

    normalized: list[dict[str, Any]] = []
    for idx, x in enumerate(raw_items, start=1):
        topic_id = (x.get("topicId") or "common").strip()
        if topic_id not in TOPIC_META:
            topic_id = "common"
        t_order, t_vi, t_en = TOPIC_META[topic_id]
        examples = [str(ex).strip() for ex in (x.get("examples") or []) if str(ex).strip()]
        normalized.append({
            "sourceId": str(x.get("id") or f"tv_{idx}"),
            "sortOrder": idx,
            "word": str(x.get("word") or "").strip(),
            "ipa": str(x.get("ipa") or "").strip(),
            "partOfSpeech": str(x.get("partOfSpeech") or "").strip(),
            "meaningVi": str(x.get("vietnamese") or "").strip(),
            "topicId": topic_id,
            "topicOrder": t_order,
            "topicTitleVi": t_vi,
            "topicTitleEn": t_en,
            "targetBand": str(x.get("targetBand") or "650+").strip(),
            "cefrLevel": str(x.get("cefr") or "").strip().upper(),
            "examples": examples,
            "mnemonicTip": str(x.get("mnemonicTip") or "").strip(),
            "paraphrasePair": str(x.get("paraphrasePair") or "").strip(),
        })
    return normalized


def parse_rsc(html: str) -> str:
    pushes = re.findall(r'self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)', html, re.S)
    return "".join(json.loads(p) for p in pushes)


def clean_obj(obj: Any) -> Any:
    """Strip external practiceLink URLs or brand references from nested JSON objects."""
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            if k in ("practiceLink", "drillHref", "scene"):
                continue
            out[k] = clean_obj(v)
        return out
    if isinstance(obj, list):
        return [clean_obj(x) for x in obj]
    if isinstance(obj, str):
        s = re.sub(r"TOEIC\s*Master(\s*VN)?", "TOEIC", obj, flags=re.I)
        return s
    return obj


def extract_grammar_roadmap() -> dict[str, Any]:
    dec = json.JSONDecoder()
    lessons: list[dict[str, Any]] = []
    stage_counters: dict[str, int] = {}

    for global_idx, (stage_key, stage_order, target_band, stage_title, slug) in enumerate(GRAMMAR_ROADMAP_SLUGS, start=1):
        url = f"{BASE_URL}/ngu-phap/{slug}"
        html = fetch(url)
        rsc = parse_rsc(html)
        idx = rsc.find('"topic":{"slug":')
        if idx < 0:
            raise RuntimeError(f"Could not find topic JSON in {url}")
        start_arr = rsc.rfind('["$"', 0, idx)
        obj, _ = dec.raw_decode(rsc, start_arr)
        props = obj[3]

        topic = props.get("topic") or {}
        sheet = clean_obj(props.get("sheet") or {})
        pedagogy = clean_obj(props.get("pedagogy") or {})
        practice = clean_obj(props.get("practice") or [])
        tips = clean_obj(props.get("tips") or [])

        stage_counters[stage_key] = stage_counters.get(stage_key, 0) + 1
        per_test = topic.get("perTest") or {}
        p5_freq = float(per_test.get("p5") or 0)
        p6_freq = float(per_test.get("p6") or 0)

        lessons.append({
            "slug": slug,
            "stageKey": stage_key,
            "stageOrder": stage_order,
            "stageTitle": stage_title,
            "targetBand": target_band,
            "lessonOrder": stage_counters[stage_key],
            "globalOrder": global_idx,
            "title": str(topic.get("title") or sheet.get("title") or slug).strip(),
            "tagline": str(topic.get("tagline") or sheet.get("tagline") or "").strip(),
            "minutes": int(topic.get("minutes") or 10),
            "perTestP5": p5_freq,
            "perTestP6": p6_freq,
            "ruleFormula": str(sheet.get("ruleFormula") or "").strip(),
            "rulesCount": len(sheet.get("keyRules") or []),
            "practiceCount": len(practice),
            "sheet": sheet,
            "pedagogy": pedagogy,
            "practice": practice,
            "tips": tips,
        })
        print(f"  [{global_idx:2d}/15] {slug}: rules={len(sheet.get('keyRules') or [])}, traps={len(pedagogy.get('trapChallenges') or [])}, p5={len(practice)}, part6={'yes' if pedagogy.get('part6Mini') else 'no'}")

    checkpoints: list[dict[str, Any]] = []
    for stage_key, stage_order, target_band, title, pass_score in CHECKPOINT_STAGES:
        cp_url = f"{BASE_URL}/api/grammar/checkpoint?stage={stage_key}"
        cp_data = json.loads(fetch(cp_url))
        qs = clean_obj(cp_data.get("questions") or [])
        checkpoints.append({
            "stageKey": stage_key,
            "stageOrder": stage_order,
            "targetBand": target_band,
            "title": title,
            "passScore": pass_score,
            "totalQuestions": len(qs),
            "questions": qs,
        })
        print(f"  [Checkpoint] {stage_key}: {len(qs)} questions (pass >= {pass_score})")

    return {
        "lessons": lessons,
        "checkpoints": checkpoints,
    }


def main() -> int:
    vocab = extract_vocabulary()
    VOCAB_OUT.parent.mkdir(parents=True, exist_ok=True)
    VOCAB_OUT.write_text(json.dumps(vocab, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(vocab)} topic vocabulary entries -> {VOCAB_OUT} ({VOCAB_OUT.stat().st_size/1024:.1f} KB)")

    roadmap = extract_grammar_roadmap()
    GRAMMAR_OUT.write_text(json.dumps(roadmap, ensure_ascii=False, indent=2), encoding="utf-8")
    total_p5 = sum(l["practiceCount"] for l in roadmap["lessons"])
    total_traps = sum(len((l["pedagogy"] or {}).get("trapChallenges") or []) for l in roadmap["lessons"])
    total_cp = sum(c["totalQuestions"] for c in roadmap["checkpoints"])
    print(f"Saved {len(roadmap['lessons'])} roadmap lessons ({total_traps} traps, {total_p5} P5 practice) + {len(roadmap['checkpoints'])} checkpoints ({total_cp} questions) -> {GRAMMAR_OUT} ({GRAMMAR_OUT.stat().st_size/1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
