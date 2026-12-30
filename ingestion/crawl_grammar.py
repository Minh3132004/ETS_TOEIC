#!/usr/bin/env python3
"""
Crawl and normalize all English Grammar lessons from toeicexamstore.com/index.php/ngu-phap?hl=vi
into shared/config/toeic-grammar-lessons.json for automatic Flyway/DataInitializer seeding.
"""

from __future__ import annotations

import concurrent.futures
import html as htmllib
import json
import re
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

INDEX_URL = "https://toeicexamstore.com/index.php/ngu-phap?hl=vi"
OUT_PATH = Path(__file__).resolve().parents[1] / "shared" / "config" / "toeic-grammar-lessons.json"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
}

CATEGORY_META = {
    "Ngữ pháp cơ bản": ("basic", 1),
    "Các thì trong tiếng Anh": ("tenses", 2),
    "Ngữ pháp nâng cao": ("advanced", 3),
    "Những từ tiếng Anh hay bị nhầm lẫn": ("confused-words", 4),
}


def fetch_html(url: str, retries: int = 4) -> str:
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=25) as resp:
                return resp.read().decode("utf-8", errors="replace")
        except Exception as exc:
            last_err = exc
            time.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}: {last_err}")


def strip_tags(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw)
    return re.sub(r"\s+", " ", htmllib.unescape(text)).strip()


def extract_balanced_div(raw: str, marker_idx: int) -> str:
    start = raw.rfind("<div", 0, marker_idx)
    if start < 0:
        return ""
    depth = 0
    for m in re.finditer(r"<(/?)div\b[^>]*>", raw[start:], re.I):
        if m.group(1) == "":
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                return raw[start : start + m.end()]
    return ""


def sanitize_fragment(html_str: str) -> str:
    # Remove any script/style/iframe/object/form tags and inline on* handlers
    s = re.sub(r"<(script|style|iframe|object|embed)[^>]*>.*?</\1>", "", html_str, flags=re.S | re.I)
    s = re.sub(r'\s+on[a-z]+\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)', "", s, flags=re.I)
    s = re.sub(r'javascript\s*:', "", s, flags=re.I)
    # Strip any external href pointing back to toeicexamstore.com (turn into plain <span>)
    s = re.sub(
        r'<a\b[^>]*href=["\'][^"\']*toeicexamstore\.com[^"\']*["\'][^>]*>(.*?)</a>',
        r"\1",
        s,
        flags=re.S | re.I,
    )
    return s.strip()


def parse_index(raw: str) -> list[dict[str, Any]]:
    tokens = re.findall(
        r"<(h2)[^>]*>(.*?)</\1>|<a[^>]+href=[\"']([^\"']*?/ngu-phap/[^\"']+)[\"'][^>]*>(.*?)</a>",
        raw,
        re.S | re.I,
    )

    cur_cat_title = "Ngữ pháp cơ bản"
    cur_cat_slug = "basic"
    cur_cat_order = 1
    cat_lesson_counter: dict[str, int] = {}
    seen_urls: set[str] = set()
    items: list[dict[str, Any]] = []

    for htag, htxt, href, _atxt in tokens:
        if htag:
            clean_h = re.sub(r"\(\s*\d+\s*\)\s*$", "", strip_tags(htxt)).strip()
            if clean_h in CATEGORY_META:
                cur_cat_title = clean_h
                cur_cat_slug, cur_cat_order = CATEGORY_META[clean_h]
        elif href:
            clean_url = href.split("?")[0].split("#")[0]
            if clean_url.startswith("/"):
                clean_url = "https://toeicexamstore.com" + clean_url
            if clean_url in seen_urls:
                continue
            seen_urls.add(clean_url)

            cat_lesson_counter[cur_cat_slug] = cat_lesson_counter.get(cur_cat_slug, 0) + 1
            raw_slug = clean_url.rstrip("/").split("/")[-1]
            clean_slug = re.sub(r"^\d+-", "", raw_slug).strip() or raw_slug

            items.append({
                "url": clean_url,
                "slug": clean_slug,
                "sourceId": int(m.group(1)) if (m := re.match(r"^(\d+)-", raw_slug)) else 0,
                "categorySlug": cur_cat_slug,
                "categoryTitle": cur_cat_title,
                "categoryOrder": cur_cat_order,
                "lessonOrder": cat_lesson_counter[cur_cat_slug],
                "globalOrder": len(items) + 1,
            })

    # Ensure unique slugs
    slug_counts: dict[str, int] = {}
    for it in items:
        s = it["slug"]
        slug_counts[s] = slug_counts.get(s, 0) + 1
        if slug_counts[s] > 1:
            it["slug"] = f"{s}-{it['sourceId'] or slug_counts[s]}"

    return items


def parse_quiz_section(quiz_html: str) -> list[dict[str, Any]]:
    quizzes: list[dict[str, Any]] = []
    # Each quiz block is <div class="card quiz" data-answer="1">...</div>
    for m in re.finditer(r'<div\b[^>]*class=["\'][^"\']*\bquiz\b[^"\']*["\'][^>]*>', quiz_html, re.I):
        div_block = extract_balanced_div(quiz_html, m.start() + 4)
        if not div_block:
            continue
        ans_m = re.search(r'data-answer=["\'](\d+)["\']', div_block, re.I)
        correct_idx = int(ans_m.group(1)) if ans_m else 0

        q_m = re.search(r'<p\b[^>]*class=["\']q["\'][^>]*>(.*?)</p>', div_block, re.S | re.I)
        q_html = q_m.group(1).strip() if q_m else ""
        # Remove leading "<b>1.</b> " numbering since our UI adds clean numbering
        q_html = re.sub(r"^\s*<b>\s*\d+\.\s*</b>\s*", "", q_html, flags=re.I)

        options: list[str] = []
        for om in re.finditer(r"<button\b[^>]*>(.*?)</button>", div_block, re.S | re.I):
            options.append(strip_tags(om.group(1)))

        expl_m = re.search(r'<div\b[^>]*class=["\']expl["\'][^>]*>(.*?)</div>', div_block, re.S | re.I)
        expl_html = expl_m.group(1).strip() if expl_m else ""
        expl_html = re.sub(r"^\s*<b>\s*Giải thích:\s*</b>\s*", "", expl_html, flags=re.I)

        if q_html and options:
            quizzes.append({
                "index": len(quizzes) + 1,
                "questionHtml": sanitize_fragment(q_html),
                "options": options,
                "correctIndex": correct_idx,
                "explanationHtml": sanitize_fragment(expl_html),
            })
    return quizzes


def crawl_lesson(item: dict[str, Any]) -> dict[str, Any]:
    raw = fetch_html(item["url"])

    art_m = re.search(r"<article[^>]*>(.*?)</article>", raw, re.S | re.I)
    if not art_m:
        raise RuntimeError(f"Missing <article> in {item['url']}")
    art = art_m.group(1)

    # Header metadata
    hdr_m = re.search(r"<header[^>]*>(.*?)</header>", art, re.S | re.I)
    hdr = hdr_m.group(1) if hdr_m else ""

    cefr_m = re.search(r">\s*(A1|A2|B1|B2|C1|C2)\s*<", hdr)
    cefr = cefr_m.group(1) if cefr_m else "B1"

    h1_m = re.search(r"<h1[^>]*>(.*?)</h1>", hdr, re.S | re.I)
    title_vi = strip_tags(h1_m.group(1)) if h1_m else item["slug"]

    en_m = re.search(r'<p[^>]*lang=["\']en["\'][^>]*>(.*?)</p>', hdr, re.S | re.I)
    title_en = strip_tags(en_m.group(1)) if en_m else ""

    # Main lesson HTML div
    lh_idx = art.find('class="lesson-html')
    if lh_idx < 0:
        raise RuntimeError(f"Missing .lesson-html in {item['url']}")
    lh_div = extract_balanced_div(art, lh_idx)
    # Unwrap outer <div class="lesson-html ...">...</div>
    inner = re.sub(r"^<div\b[^>]*>", "", lh_div, count=1, flags=re.I)
    inner = re.sub(r"</div>\s*$", "", inner, count=1, flags=re.I).strip()

    # Extract quiz section and remove it from theory contentHtml
    quizzes: list[dict[str, Any]] = []
    quiz_sec_m = re.search(r'<section\b[^>]*id=["\']quiz["\'][^>]*>(.*?)</section>', inner, re.S | re.I)
    if quiz_sec_m:
        quizzes = parse_quiz_section(quiz_sec_m.group(1))
        theory_html = inner[: quiz_sec_m.start()] + inner[quiz_sec_m.end() :]
    else:
        theory_html = inner

    theory_html = sanitize_fragment(theory_html)

    # Extract section TOC metadata from theory_html
    sections: list[dict[str, str]] = []
    for sm in re.finditer(r'<section\b[^>]*id=["\']([^"\']+)["\'][^>]*>(.*?)</section>', theory_html, re.S | re.I):
        sid = sm.group(1).strip()
        sbody = sm.group(2)
        h2_m = re.search(r"<h2[^>]*>(.*?)</h2>", sbody, re.S | re.I)
        num = ""
        stitle = sid
        if h2_m:
            h2_in = h2_m.group(1)
            nm = re.search(r'<span\b[^>]*class=["\']num["\'][^>]*>(.*?)</span>', h2_in, re.S | re.I)
            if nm:
                num = strip_tags(nm.group(1))
                h2_in = h2_in[: nm.start()] + h2_in[nm.end() :]
            stitle = strip_tags(h2_in)
        sections.append({"id": sid, "num": num, "title": stitle})

    # Extract concise summary from <p class="lead"> or first <p>
    lead_m = re.search(r'<p\b[^>]*class=["\'][^"\']*lead[^"\']*["\'][^>]*>(.*?)</p>', theory_html, re.S | re.I)
    if not lead_m:
        lead_m = re.search(r"<p\b[^>]*>(.*?)</p>", theory_html, re.S | re.I)
    summary = strip_tags(lead_m.group(1)) if lead_m else ""
    if len(summary) > 260:
        summary = summary[:257].rsplit(" ", 1)[0] + "..."

    return {
        "slug": item["slug"],
        "categorySlug": item["categorySlug"],
        "categoryTitle": item["categoryTitle"],
        "categoryOrder": item["categoryOrder"],
        "lessonOrder": item["lessonOrder"],
        "globalOrder": item["globalOrder"],
        "titleVi": title_vi,
        "titleEn": title_en,
        "cefrLevel": cefr,
        "summary": summary,
        "sections": sections,
        "contentHtml": theory_html,
        "quizzes": quizzes,
    }


def main() -> int:
    print(f"Fetching grammar index: {INDEX_URL}")
    idx_html = fetch_html(INDEX_URL)
    items = parse_index(idx_html)
    print(f"Discovered {len(items)} grammar lessons across categories.")

    results: list[dict[str, Any] | None] = [None] * len(items)
    errors: list[tuple[str, str]] = []

    def worker(idx: int, it: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        return idx, crawl_lesson(it)

    t0 = time.time()
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(worker, i, it) for i, it in enumerate(items)]
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            done += 1
            try:
                idx, data = fut.result()
                results[idx] = data
            except Exception as exc:
                errors.append((str(done), str(exc)))
            if done % 20 == 0 or done == len(items):
                print(f"  Progress: {done}/{len(items)} ({time.time() - t0:.1f}s)")

    if errors:
        print(f"ERRORS ({len(errors)}):", errors[:10])
        return 1

    final_lessons = [r for r in results if r is not None]
    total_quizzes = sum(len(l["quizzes"]) for l in final_lessons)
    empty_html = [l["slug"] for l in final_lessons if len(l["contentHtml"]) < 200]
    empty_quiz = [l["slug"] for l in final_lessons if len(l["quizzes"]) == 0]
    leaked_brand = [l["slug"] for l in final_lessons if "toeicexamstore" in l["contentHtml"].lower()]

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(final_lessons, ensure_ascii=False, indent=2), encoding="utf-8")

    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"\nSaved {len(final_lessons)} lessons ({total_quizzes} quiz questions) -> {OUT_PATH} ({size_kb:.1f} KB)")
    print(f"Validation: empty_html={len(empty_html)}, empty_quiz={len(empty_quiz)}, leaked_brand={len(leaked_brand)}")
    if empty_quiz:
        print("  Lessons without quiz:", empty_quiz[:10])

    # Distribution summary
    by_cat: dict[str, int] = {}
    by_cefr: dict[str, int] = {}
    for l in final_lessons:
        by_cat[l["categoryTitle"]] = by_cat.get(l["categoryTitle"], 0) + 1
        by_cefr[l["cefrLevel"]] = by_cefr.get(l["cefrLevel"], 0) + 1
    print("By category:", by_cat)
    print("By CEFR:", dict(sorted(by_cefr.items())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
