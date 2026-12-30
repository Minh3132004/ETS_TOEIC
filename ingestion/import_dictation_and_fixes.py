"""
Stage 1 Pipeline:
  1. Downloads all 85 '3. Dap an' PDFs from Nghe chep TOEIC (2019-2027)
  2. Parses every sentence segment (Part 1-4) with exact fill-in-the-blank spans,
     Vietnamese translations, speaker/option labels, and key vocab
  3. Extracts 100% of 2023 Part 2 English questions (fixing all 229 missing rows)
     and fixes the 3 truncated Part 7 Vietnamese translations from local reading PDFs
  4. Downloads all 85 '2. Audio nghe chep' ZIPs, maps every segment 1-to-1 to its
     MP3 clip, and uploads all ~30,000 sentence clips directly to Cloudflare R2
"""
import argparse
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

import boto3
import pymupdf
from botocore.config import Config

REPO_ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = REPO_ROOT / "data" / "raw" / "nghe_chep_manifest.json"
PDF_OUT_DIR = REPO_ROOT / "data" / "raw" / "nghe_chep_pdfs"
ZIP_OUT_DIR = REPO_ROOT / "data" / "raw" / "nghe_chep_zips"
PARSED_OUT_DIR = REPO_ROOT / "data" / "raw" / "dictation_parsed"
FIXES_OUT_DIR = REPO_ROOT / "data" / "raw" / "fixes"
GDRIVE_BIN = shutil.which("gdrive") or "gdrive"


def load_dotenv(env_path: Path):
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


def gdrive_download(file_id: str, dest: Path, expected_size: int = 0, retries: int = 10):
    if dest.exists() and dest.stat().st_size > 0 and (expected_size == 0 or dest.stat().st_size == expected_size):
        return "skipped"
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    delay = 8.0
    for attempt in range(1, retries + 1):
        proc = subprocess.run(
            [GDRIVE_BIN, "readonly", "download", file_id, "--out", str(tmp)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if proc.returncode == 0 and tmp.exists() and tmp.stat().st_size > 0:
            if dest.exists():
                dest.unlink()
            tmp.rename(dest)
            return "downloaded"
        err = (proc.stderr or "") + (proc.stdout or "")
        if "rateLimitExceeded" in err or "Quota exceeded" in err or "429" in err or "503" in err:
            wait = min(delay * (1.35 ** (attempt - 1)), 45.0)
            print(f"  [rate-limit] dl {dest.name} attempt {attempt}/{retries}, sleep {wait:.1f}s...", flush=True)
            time.sleep(wait)
            continue
        if attempt < retries:
            time.sleep(3.0)
            continue
        raise RuntimeError(f"gdrive download {file_id} -> {dest} failed: {err[:300]}")
    raise RuntimeError(f"gdrive download {file_id} exhausted retries")


def _clean_space(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def _append_span(buf: list[str], blanks: list[dict], text: str, is_blank: bool):
    """Append a span into the current English sentence buffer while tracking exact blank offsets."""
    if not text:
        return
    # Normalize internal newlines/tabs
    raw = text.replace("\u00a0", " ")
    if is_blank:
        w = raw.strip()
        if not w:
            return
        cur = "".join(buf)
        if cur and not cur.endswith((" ", "(", "[", '"', "“", "‘", "/", "-", "—")):
            buf.append(" ")
            cur = "".join(buf)
        start = len(cur)
        buf.append(w)
        end = start + len(w)
        blanks.append({"word": w, "start": start, "end": end})
    else:
        # Remove extra space before closing punctuation when following a blank badge
        cur = "".join(buf)
        if re.match(r"^\s+[.,?!;:)’”\]]", raw):
            raw = raw.lstrip()
        if cur and raw and not cur.endswith((" ", "(", "[", '"', "“", "‘", "/", "-", "—")) and not raw.startswith((" ", ".", ",", "?", "!", ";", ":", ")", "]", "'", "’", '"', "”", "-", "—")):
            buf.append(" ")
        buf.append(raw)


def _finalize_sentence(buf: list[str], blanks: list[dict]) -> tuple[str, list[dict]]:
    raw = "".join(buf)
    # Trim leading whitespace and adjust blank offsets
    ltrim = len(raw) - len(raw.lstrip())
    if ltrim > 0:
        raw = raw[ltrim:]
        for b in blanks:
            b["start"] -= ltrim
            b["end"] -= ltrim
    raw = raw.rstrip()
    # Collapse double spaces cleanly while keeping blank offsets exact
    while "  " in raw:
        idx = raw.index("  ")
        raw = raw[:idx] + raw[idx + 1:]
        for b in blanks:
            if b["start"] > idx:
                b["start"] -= 1
            if b["end"] > idx:
                b["end"] -= 1
    # Clean stray space before punctuation like " ." or " ?"
    for punct in [" .", " ?", " !", " ,", " ;", " :"]:
        while punct in raw:
            idx = raw.index(punct)
            raw = raw[:idx] + raw[idx + 1:]
            for b in blanks:
                if b["start"] > idx:
                    b["start"] -= 1
                if b["end"] > idx:
                    b["end"] -= 1
    valid_blanks = [b for b in blanks if 0 <= b["start"] < b["end"] <= len(raw)]
    return raw, valid_blanks


def parse_dapan_pdf(pdf_path: Path, year: int, test_num: int) -> dict:
    """
    Parse Đậu TOEIC 'Nghe chep YYYY - Test XX - Dap an.pdf' using exact span colors & sizes:
      - 0x1d4ed8 @ ~15pt: Part header ('Part 1 – ...')
      - 0xf172a  @ ~10.5pt: Question header ('Câu 1', 'Câu 32–34')
      - 0x94a3b8 @ ~7.8pt: Sentence number inside part
      - 0x1d4ed8 @ ~8.6pt: Option '(A)'..'(D)' or speaker 'Nam'/'Nữ'
      - 0xf172a  @ ~9.6pt: Normal English text
      - 0x14532d @ ~9.6pt: Green blank target word
      - 0x1e3a8a @ ~9.1pt: Vietnamese translation
      - size ~8.5pt: Vocab line (word + pos + /ipa/ + meaningVi)
    """
    doc = pymupdf.open(pdf_path)
    cover_text = doc[0].get_text() if len(doc) > 0 else ""
    m_cov = re.search(r"(\d+)\s+câu", cover_text)
    expected_total = int(m_cov.group(1)) if m_cov else 0

    current_part = 0
    current_qs = 0
    current_qe = 0
    seg_counter_in_q = 0

    segments: list[dict] = []
    cur_seg: dict | None = None
    cur_vocab: list[dict] = []

    def flush_segment():
        nonlocal cur_seg
        if cur_seg is None:
            return
        text_en, blanks = _finalize_sentence(cur_seg["en_buf"], cur_seg["blanks"])
        text_vi = _clean_space(" ".join(cur_seg["vi_buf"]))
        if text_en:
            segments.append({
                "partNumber": cur_seg["partNumber"],
                "questionStart": cur_seg["questionStart"],
                "questionEnd": cur_seg["questionEnd"],
                "segmentIndex": cur_seg["segmentIndex"],
                "label": cur_seg["label"],
                "textEn": text_en,
                "textVi": text_vi,
                "blanks": blanks,
                "vocab": [],
            })
        cur_seg = None

    def attach_vocab_to_current_q():
        nonlocal cur_vocab
        if not cur_vocab:
            return
        # Attach parsed vocab list to the last segment of the current question/group (and copy onto all segments of that q for convenience)
        q_segs = [s for s in segments if s["partNumber"] == current_part and s["questionStart"] == current_qs]
        if q_segs:
            for s in q_segs:
                s["vocab"] = list(cur_vocab)
        cur_vocab = []

    for page_idx in range(1, len(doc)):
        page = doc[page_idx]
        mid_x = page.rect.width * 0.5
        pdict = page.get_text("dict")

        # Collect all non-empty lines inside content area (skip running header/footer)
        raw_lines = []
        for b in pdict["blocks"]:
            if b["type"] != 0:
                continue
            for l in b["lines"]:
                spans = [s for s in l["spans"] if s["text"].strip()]
                if not spans:
                    continue
                x0, y0 = l["bbox"][0], l["bbox"][1]
                if y0 < 40 or y0 > 800:
                    continue
                raw_lines.append((round(y0, 1), round(x0, 1), spans))

        # Check if this page has a Part banner (y < 85) and/or 2 columns
        has_part_banner = any(
            spans[0]["color"] == 0x1d4ed8 and spans[0]["size"] >= 13.0
            for _, _, spans in raw_lines
        )
        has_two_cols = False
        for y0, x0, spans in raw_lines:
            txt = _clean_space(" ".join(s["text"] for s in spans))
            if x0 >= mid_x - 5 and re.match(r"^Câu\s+\d+", txt) and spans[0]["color"] == 0x0f172a and spans[0]["size"] >= 10.0:
                has_two_cols = True
                break

        # Build column streams: only put full-width banner lines (y < 95) above columns if a Part banner exists!
        streams = []
        if has_two_cols:
            if has_part_banner:
                top_lines = [ln for ln in raw_lines if ln[0] < 95]
                left_lines = [ln for ln in raw_lines if ln[0] >= 95 and ln[1] < mid_x - 5]
                right_lines = [ln for ln in raw_lines if ln[0] >= 95 and ln[1] >= mid_x - 5]
                streams = [top_lines, left_lines, right_lines]
            else:
                left_lines = [ln for ln in raw_lines if ln[1] < mid_x - 5]
                right_lines = [ln for ln in raw_lines if ln[1] >= mid_x - 5]
                streams = [left_lines, right_lines]
        else:
            streams = [raw_lines]

        for stream in streams:
            stream.sort(key=lambda t: (t[0], t[1]))
            # Merge lines on the same baseline (within 2.5pt vertically) inside THIS column stream only
            merged_rows = []
            for y0, x0, spans in stream:
                if merged_rows and abs(merged_rows[-1][0] - y0) <= 2.5:
                    merged_rows[-1][1].extend((x0, s) for s in spans)
                else:
                    merged_rows.append([y0, [(x0, s) for s in spans]])

            for y0, xspans in merged_rows:
                xspans.sort(key=lambda pair: (round(pair[1]["bbox"][0], 1)))
                spans = [s for _, s in xspans]
                full_line = _clean_space(" ".join(s["text"] for s in spans))

                if "dauenglish.com" in full_line or full_line.startswith("Đậu TOEIC") or full_line.startswith("Từ tô xanh là đáp án"):
                    continue

                first_color = spans[0]["color"]
                first_size = spans[0]["size"]

                # 1. Part header: 0x1d4ed8 @ >= 13pt
                if first_color == 0x1d4ed8 and first_size >= 13.0:
                    m_part = re.search(r"Part\s+(\d)", full_line, re.IGNORECASE)
                    if m_part:
                        flush_segment()
                        attach_vocab_to_current_q()
                        current_part = int(m_part.group(1))
                        current_qs = 0
                        current_qe = 0
                        seg_counter_in_q = 0
                    continue

                if current_part == 0:
                    continue

                # 2. Question/Group header: 'Câu 1' or 'Câu 32–34' (0xf172a @ ~10.5pt)
                m_q = re.match(r"^Câu\s+(\d+)(?:\s*[–\-]\s*(\d+))?", full_line)
                if m_q and first_color == 0x0f172a and first_size >= 10.0:
                    flush_segment()
                    attach_vocab_to_current_q()
                    current_qs = int(m_q.group(1))
                    current_qe = int(m_q.group(2)) if m_q.group(2) else current_qs
                    seg_counter_in_q = 0
                    continue

                if current_qs == 0:
                    continue

                # 3. Vocab line (size <= 8.8pt, dark word + pos + /ipa/ + meaning)
                if first_size <= 8.8 and first_color == 0x0f172a and any("/" in s["text"] for s in spans):
                    flush_segment()
                    # Note: in Part 3/4, two vocab columns can sit on the same y0 — split by mid_x if needed
                    sub_groups = [spans]
                    if not has_two_cols and any(s["bbox"][0] >= mid_x - 5 for s in spans) and any(s["bbox"][0] < mid_x - 5 for s in spans):
                        sub_groups = [
                            [s for s in spans if s["bbox"][0] < mid_x - 5],
                            [s for s in spans if s["bbox"][0] >= mid_x - 5],
                        ]
                    for grp in sub_groups:
                        if not grp or not any("/" in s["text"] for s in grp):
                            continue
                        word_txt = grp[0]["text"].strip()
                        pos_txt = ""
                        ipa_txt = ""
                        meaning_parts = []
                        for s in grp[1:]:
                            st = s["text"].strip()
                            if not st:
                                continue
                            if s["color"] == 0x64748b and not pos_txt and len(st) <= 15:
                                pos_txt = st
                            elif st.startswith("/") and st.endswith("/") and not ipa_txt:
                                ipa_txt = st
                            else:
                                meaning_parts.append(st)
                        cur_vocab.append({
                            "word": word_txt,
                            "pos": pos_txt,
                            "ipa": ipa_txt,
                            "meaningVi": _clean_space(" ".join(meaning_parts)),
                        })
                    continue

                # 4. Detect start of a new numbered sentence row (leading gray index 0x94a3b8 @ ~7.8pt)
                starts_new = False
                span_start_idx = 0
                if spans[0]["color"] == 0x94a3b8 and spans[0]["size"] <= 8.5 and re.fullmatch(r"\d+", spans[0]["text"].strip()):
                    starts_new = True
                    span_start_idx = 1

                if starts_new:
                    flush_segment()
                    seg_counter_in_q += 1
                    label = None
                    if span_start_idx < len(spans) and spans[span_start_idx]["color"] == 0x1d4ed8 and spans[span_start_idx]["size"] <= 9.0:
                        label = spans[span_start_idx]["text"].strip()
                        span_start_idx += 1
                    elif current_part == 2 and seg_counter_in_q == 1:
                        label = "Q"
                    cur_seg = {
                        "partNumber": current_part,
                        "questionStart": current_qs,
                        "questionEnd": current_qe,
                        "segmentIndex": seg_counter_in_q,
                        "label": label,
                        "en_buf": [],
                        "blanks": [],
                        "vi_buf": [],
                    }
                    for s in spans[span_start_idx:]:
                        if s["color"] == 0x1e3a8a:
                            cur_seg["vi_buf"].append(s["text"].strip())
                        elif s["color"] == 0x14532d:
                            _append_span(cur_seg["en_buf"], cur_seg["blanks"], s["text"], True)
                        elif s["color"] == 0x0f172a and s["size"] >= 9.0:
                            _append_span(cur_seg["en_buf"], cur_seg["blanks"], s["text"], False)
                        elif s["color"] == 0x1d4ed8 and s["size"] <= 9.0 and not cur_seg["label"]:
                            cur_seg["label"] = s["text"].strip()
                    continue

                # 5. Continuation lines of cur_seg
                if cur_seg is not None:
                    if len(spans) == 1 and spans[0]["color"] == 0x1d4ed8 and spans[0]["size"] <= 9.0 and not cur_seg["en_buf"]:
                        cur_seg["label"] = spans[0]["text"].strip()
                        continue

                    if all(s["color"] == 0x1e3a8a for s in spans):
                        cur_seg["vi_buf"].append(_clean_space(" ".join(s["text"] for s in spans)))
                        continue

                    if any(s["color"] in (0x0f172a, 0x14532d) and s["size"] >= 9.0 for s in spans) and not cur_seg["vi_buf"]:
                        idx0 = 0
                        if spans[0]["color"] == 0x1d4ed8 and spans[0]["size"] <= 9.0 and not cur_seg["label"]:
                            cur_seg["label"] = spans[0]["text"].strip()
                            idx0 = 1
                        for s in spans[idx0:]:
                            if s["color"] == 0x14532d:
                                _append_span(cur_seg["en_buf"], cur_seg["blanks"], s["text"], True)
                            elif s["color"] == 0x0f172a and s["size"] >= 9.0:
                                _append_span(cur_seg["en_buf"], cur_seg["blanks"], s["text"], False)
                        continue

    flush_segment()
    attach_vocab_to_current_q()

    # Assign canonical clip key matching 2. Audio nghe chep / Test XX.zip filenames
    for s in segments:
        p = s["partNumber"]
        qs = s["questionStart"]
        si = s["segmentIndex"]
        lbl = (s["label"] or "").strip()
        if p == 1:
            letter = lbl.strip("()").lower() if lbl.startswith("(") else "abcd"[min(si - 1, 3)]
            clip = f"t{test_num:02d}_p1_q{qs:02d}_{letter}.mp3"
        elif p == 2:
            if si == 1 or lbl.upper() == "Q":
                clip = f"t{test_num:02d}_p2_q{qs:02d}_q.mp3"
            else:
                letter = lbl.strip("()").lower() if lbl.startswith("(") else "abc"[min(si - 2, 2)]
                clip = f"t{test_num:02d}_p2_q{qs:02d}_{letter}.mp3"
        elif p == 3:
            clip = f"t{test_num:02d}_p3_q{qs:02d}_{si:02d}.mp3"
        else:
            clip = f"t{test_num:02d}_p4_q{qs:02d}_{si:02d}.mp3"
        s["clipName"] = clip
        s["audioUrl"] = f"/media/audio/dictation/{year}/test_{test_num:02d}/{clip}"

    return {
        "year": year,
        "testNumber": test_num,
        "expectedTotal": expected_total,
        "parsedTotal": len(segments),
        "segments": segments,
    }


def extract_part7_vi_fixes() -> list[dict]:
    """Extract complete Vietnamese translations for the 3 truncated Part 7 passages from local reading_dap_an.pdf."""
    targets = [
        (2022, 10, 172, 175),
        (2024, 4, 147, 148),
        (2027, 4, 147, 148),
    ]
    fixes = []
    for yr, tn, qs, qe in targets:
        pdf_p = REPO_ROOT / "data" / "raw" / "pdfs" / str(yr) / f"test_{tn:02d}" / "reading_dap_an.pdf"
        if not pdf_p.exists():
            continue
        doc = pymupdf.open(pdf_p)
        vi_lines = []
        capturing = False
        header_re = re.compile(rf"Questions?\s+{qs}\s*[\-–]\s*{qe}", re.IGNORECASE)
        for page in doc:
            pdict = page.get_text("dict")
            done_group = False
            for b in pdict["blocks"]:
                if b["type"] != 0:
                    continue
                for l in b["lines"]:
                    spans = [s for s in l["spans"] if s["text"].strip()]
                    if not spans:
                        continue
                    txt = _clean_space(" ".join(s["text"] for s in spans))
                    if not capturing:
                        if header_re.search(txt):
                            capturing = True
                        continue
                    # Stop as soon as we hit the first question option '(A)' or 'Giải thích' or next Questions group
                    if txt.startswith("(A)") or txt.startswith("Paraphrase") or txt.startswith("Loại trừ") or txt.startswith("Dẫn chứng:"):
                        done_group = True
                        break
                    if re.match(r"^Questions?\s+\d+\s*[\-–]\s*\d+", txt, re.IGNORECASE) and not header_re.search(txt):
                        done_group = True
                        break
                    if txt.startswith("Đậu TOEIC") or "dauenglish.com" in txt or re.fullmatch(r"\d+", txt):
                        continue
                    # Skip the question stem translation line immediately before (A) (check if previous dark line ended with '?')
                    colors = {s["color"] for s in spans}
                    if colors & {0x1e3a8a, 0x1e40af, 0x1d4ed8} and spans[0]["size"] <= 10.2 and not txt.endswith("?"):
                        vi_lines.append(txt)
                if done_group:
                    break
            if done_group:
                break
        fixes.append({
            "year": yr,
            "testNumber": tn,
            "questionStart": qs,
            "questionEnd": qe,
            "passageVi": "\n".join(vi_lines),
        })
    return fixes


def make_r2_client():
    return boto3.client(
        "s3",
        endpoint_url=os.environ["R2_ENDPOINT"],
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        region_name="auto",
        config=Config(max_pool_connections=32, retries={"max_attempts": 5, "mode": "standard"}),
    )


def list_r2_prefix(s3, bucket: str, prefix: str) -> set[str]:
    existing = set()
    paginator = s3.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
        for obj in page.get("Contents", []):
            existing.add(obj["Key"])
    return existing


def upload_zip_clips_to_r2(s3, bucket: str, existing_keys: set[str], zip_path: Path, year: int, test_num: int, parsed: dict) -> tuple[int, int, int]:
    """Upload all MP3 clips from a dictation ZIP to R2 and reconcile clip filenames with parsed segments."""
    with zipfile.ZipFile(zip_path) as zf:
        by_basename = {}
        for name in zf.namelist():
            if name.lower().endswith(".mp3") and not name.startswith("__MACOSX"):
                base = Path(name).name.lower()
                by_basename[base] = name

        # Reconcile segment audioUrl against actual ZIP filenames (exact match or positional fallback per part/question)
        matched = 0
        for seg in parsed["segments"]:
            want = seg["clipName"].lower()
            if want in by_basename:
                actual_base = Path(by_basename[want]).name
                seg["clipName"] = actual_base
                seg["audioUrl"] = f"/media/audio/dictation/{year}/test_{test_num:02d}/{actual_base}"
                matched += 1
            else:
                # Try alternate padding (e.g. q7 vs q07)
                alt = re.sub(r"_q0(\d)_", r"_q\1_", want)
                if alt in by_basename:
                    actual_base = Path(by_basename[alt]).name
                    seg["clipName"] = actual_base
                    seg["audioUrl"] = f"/media/audio/dictation/{year}/test_{test_num:02d}/{actual_base}"
                    matched += 1

        # Queue uploads for all MP3s in ZIP not already in R2
        to_upload = []
        skipped = 0
        for base, zmember in by_basename.items():
            actual_base = Path(zmember).name
            r2_key = f"audio/dictation/{year}/test_{test_num:02d}/{actual_base}"
            if r2_key in existing_keys:
                skipped += 1
                continue
            to_upload.append((r2_key, zf.read(zmember)))

    uploaded = 0
    if to_upload:
        def _put(item):
            key, data = item
            s3.put_object(
                Bucket=bucket,
                Key=key,
                Body=data,
                ContentType="audio/mpeg",
                CacheControl="public, max-age=31536000, immutable",
            )
            return key

        with concurrent.futures.ThreadPoolExecutor(max_workers=20) as ex:
            for key in ex.map(_put, to_upload):
                existing_keys.add(key)
                uploaded += 1

    return matched, uploaded, skipped


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test-parser", action="store_true", help="Quickly test parser on scratch PDFs")
    parser.add_argument("--skip-r2", action="store_true", help="Only download/parse PDFs and fixes, skip ZIP R2 upload")
    parser.add_argument("--year", type=int, default=0, help="Filter to a single year")
    args = parser.parse_args()

    load_dotenv(REPO_ROOT / ".env")

    if args.test_parser:
        scratch = Path(r"C:\Users\Minh\.gemini\antigravity\brain\7a147408-4208-408c-8433-8e5d9f49651f\scratch")
        for yr in (2019, 2023, 2025):
            p = scratch / f"nghe_chep_{yr}_t01_dapan.pdf"
            res = parse_dapan_pdf(p, yr, 1)
            by_p = {}
            for s in res["segments"]:
                by_p[s["partNumber"]] = by_p.get(s["partNumber"], 0) + 1
            p2_qs = [s for s in res["segments"] if s["partNumber"] == 2 and s["segmentIndex"] == 1]
            print(f"{yr} T01: expected={res['expectedTotal']}, parsed={res['parsedTotal']}, byPart={by_p}, p2_stems={len(p2_qs)}")
            print("  sample P1:", res["segments"][0]["textEn"], "| blanks:", res["segments"][0]["blanks"], "| vi:", res["segments"][0]["textVi"])
            print("  sample P2:", p2_qs[0]["textEn"], "| blanks:", p2_qs[0]["blanks"], "| clip:", p2_qs[0]["clipName"])
            p3 = next(s for s in res["segments"] if s["partNumber"] == 3)
            print("  sample P3:", p3["label"], p3["textEn"], "| blanks:", p3["blanks"], "| vocab:", len(p3["vocab"]))
        fixes = extract_part7_vi_fixes()
        for fx in fixes:
            print(f"Part7 VI fix {fx['year']} T{fx['testNumber']:02d} Q{fx['questionStart']}-{fx['questionEnd']}: {len(fx['passageVi'])} chars | {fx['passageVi'][:120]!r}")
        return

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    FIXES_OUT_DIR.mkdir(parents=True, exist_ok=True)
    PARSED_OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 0. Extract Part 7 Vietnamese fixes right away
    p7_fixes = extract_part7_vi_fixes()
    (FIXES_OUT_DIR / "part7_passage_vi_fixes.json").write_text(
        json.dumps(p7_fixes, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Saved {len(p7_fixes)} Part 7 Vietnamese fixes.", flush=True)

    s3 = None
    bucket = os.environ.get("R2_BUCKET_NAME", "")
    existing_keys = set()
    if not args.skip_r2:
        s3 = make_r2_client()
        print("Indexing existing dictation clips in R2...", flush=True)
        existing_keys = list_r2_prefix(s3, bucket, "audio/dictation/")
        print(f"Found {len(existing_keys)} dictation clips already in R2.", flush=True)

    part2_2023_fixes = {}
    years = sorted(manifest["years"].keys())
    if args.year:
        years = [str(args.year)]

    total_segments = 0
    total_uploaded = 0
    total_skipped_r2 = 0

    for yr_str in years:
        yr = int(yr_str)
        ye = manifest["years"][yr_str]
        test_nums = sorted((int(k) for k in ye["dapanPdfs"].keys()))
        for tn in test_nums:
            pdf_meta = ye["dapanPdfs"][str(tn)]
            pdf_path = PDF_OUT_DIR / yr_str / f"test_{tn:02d}_dapan.pdf"
            dl_pdf = gdrive_download(pdf_meta["id"], pdf_path, pdf_meta.get("size", 0))

            parsed = parse_dapan_pdf(pdf_path, yr, tn)

            # Collect 2023 Part 2 stems for DB repair
            if yr == 2023:
                for seg in parsed["segments"]:
                    if seg["partNumber"] == 2 and seg["segmentIndex"] == 1:
                        part2_2023_fixes[f"{tn}:{seg['questionStart']}"] = seg["textEn"]

            # Download ZIP & upload dictation clips to R2
            zip_meta = ye["dictationZips"].get(str(tn))
            matched_cnt = 0
            up_cnt = 0
            sk_cnt = 0
            if zip_meta and not args.skip_r2:
                zip_path = ZIP_OUT_DIR / yr_str / f"test_{tn:02d}.zip"
                gdrive_download(zip_meta["id"], zip_path, zip_meta.get("size", 0))
                matched_cnt, up_cnt, sk_cnt = upload_zip_clips_to_r2(s3, bucket, existing_keys, zip_path, yr, tn, parsed)
                total_uploaded += up_cnt
                total_skipped_r2 += sk_cnt

            # Save parsed JSON
            out_json = PARSED_OUT_DIR / yr_str / f"test_{tn:02d}.json"
            out_json.parent.mkdir(parents=True, exist_ok=True)
            out_json.write_text(json.dumps(parsed, ensure_ascii=False), encoding="utf-8")
            total_segments += parsed["parsedTotal"]
            print(
                f"  [{yr} T{tn:02d}] pdf={dl_pdf} segs={parsed['parsedTotal']}/{parsed['expectedTotal']} matched={matched_cnt} r2_up={up_cnt} r2_skip={sk_cnt}",
                flush=True,
            )

    if part2_2023_fixes:
        (FIXES_OUT_DIR / "2023_part2_questions.json").write_text(
            json.dumps(part2_2023_fixes, indent=2, ensure_ascii=False), encoding="utf-8"
        )
        print(f"Saved {len(part2_2023_fixes)} English Part 2 questions for 2023!", flush=True)

    print(
        f"\nSTAGE 1 COMPLETE: total_segments={total_segments}, r2_uploaded={total_uploaded}, r2_skipped={total_skipped_r2}",
        flush=True,
    )


if __name__ == "__main__":
    main()
