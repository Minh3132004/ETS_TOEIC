"""
Ultra-fast, high-accuracy PyMuPDF parser for ETS TOEIC 2019-2027 PDFs (dauenglish.com format).
Uses exact visual row-grouping and column geometry (no slow find_tables()) -> ~2-3s per full test!
Extracts for every test:
  - All 200 questions (Part 1-7) with clean exam stems (Part 5 blanks restored as _______, Part 6 [131] markers)
  - Part 1 photos (6) & Part 3/4 graphics converted to crisp WebP images
  - Ground-truth 200 answers from Page 2 Answer Key tables
  - Bilingual scripts / passages (EN + VI)
  - Per-question Vietnamese translations of stems & options
  - Detailed explanations (Script/Paraphrase, 3-step analysis, Dan chung / Paraphrase / Loai tru)
  - Full structured vocabulary entries (word, POS, CEFR, IPA US/UK, meaning, example EN/VI,
    collocations, synonyms, antonyms, word family, TOEIC tip)
"""
import argparse
import concurrent.futures
import io
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pymupdf
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
PDF_ROOT = DATA_DIR / "raw" / "pdfs"
PARSED_ROOT = DATA_DIR / "raw" / "parsed"
MEDIA_ROOT = DATA_DIR / "media"

HEADER_Y = 38.0
FOOTER_Y = 798.0
COL_SPLIT_X = 290.0
VI_BLUE_COLORS = {0x1E3A8A, 0x1D4ED8, 0x2563EB, 0x1E40AF}
CORRECT_GREEN_COLORS = {0x14532D, 0x15803D, 0x166534, 0x065F46}

POS_CEFR_RE = re.compile(r"^([a-zA-Z./,\s]+?)\s*[·•]\s*(A1|A2|B1|B2|C1|C2)$")
Q_GROUP_RE = re.compile(
    r"Questions?\s+(\d{1,3})\s*[-–]\s*(\d{1,3})\s+refer\s+to\s+the\s+following\b.*",
    re.IGNORECASE,
)
VI_CHAR_RE = re.compile(
    r"[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ"
    r"ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẨẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]"
)


def clean_text(s: str) -> str:
    if not s:
        return ""
    s = s.replace("\u00a0", " ").replace("\ufffd", "-").replace("\r", "")
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r" *\n *", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def part_for_question(qnum: int) -> int:
    if qnum <= 6:
        return 1
    if qnum <= 31:
        return 2
    if qnum <= 70:
        return 3
    if qnum <= 100:
        return 4
    if qnum <= 130:
        return 5
    if qnum <= 146:
        return 6
    return 7


def save_webp_image(doc: pymupdf.Document, xref: int, out_path: Path, max_w: int = 960) -> Optional[str]:
    try:
        if out_path.exists() and out_path.stat().st_size > 200:
            rel = out_path.relative_to(MEDIA_ROOT).as_posix()
            return f"/media/{rel}"
        base = doc.extract_image(xref)
        if not base or not base.get("image"):
            return None
        img = Image.open(io.BytesIO(base["image"]))
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGB")
        if img.width > max_w:
            ratio = max_w / float(img.width)
            img = img.resize((max_w, max(1, int(img.height * ratio))), Image.Resampling.LANCZOS)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(out_path, "WEBP", quality=78, method=4)
        rel = out_path.relative_to(MEDIA_ROOT).as_posix()
        return f"/media/{rel}"
    except Exception:
        return None


def extract_answer_key(pdf_path: Path, q_min: int, q_max: int) -> Dict[int, str]:
    doc = pymupdf.open(str(pdf_path))
    answers: Dict[int, str] = {}
    for pno in range(min(3, len(doc))):
        text = doc[pno].get_text("text")
        if "Bảng đáp án" in text or "Bang dap an" in text or pno == 1:
            for m in re.finditer(r"\b(\d{1,3})\s+([ABCD])\b", text):
                q = int(m.group(1))
                if q_min <= q <= q_max:
                    answers[q] = m.group(2)
            if len(answers) >= 50:
                break
    doc.close()
    return answers


def get_line_text(line: dict, detect_blanks: bool = False, gap_threshold: float = 24.0) -> str:
    spans = [s for s in line.get("spans", []) if s.get("text", "") != ""]
    if not spans:
        return ""
    spans.sort(key=lambda s: s["bbox"][0])
    out = []
    prev_x1 = None
    for s in spans:
        txt = s["text"]
        x0, _, x1, _ = s["bbox"]
        if detect_blanks and prev_x1 is not None and (x0 - prev_x1) >= gap_threshold:
            out.append(" _______ ")
        out.append(txt)
        prev_x1 = x1
    return "".join(out)


def page_lines(page: pymupdf.Page, pno: int, detect_blanks: bool = False) -> List[dict]:
    results = []
    for b in page.get_text("dict").get("blocks", []):
        if b.get("type") != 0:
            continue
        for l in b.get("lines", []):
            x0, y0, x1, y1 = l["bbox"]
            if y0 < HEADER_Y or y1 > FOOTER_Y:
                continue
            txt = get_line_text(l, detect_blanks=detect_blanks)
            txt = txt.replace("\u00a0", " ").replace("\ufffd", "-").strip()
            if not txt or txt == "GO ON TO THE NEXT PAGE":
                continue
            if txt.startswith("Đậu TOEIC") and "dauenglish.com" in txt:
                continue
            results.append({
                "pno": pno,
                "x0": x0, "y0": y0, "x1": x1, "y1": y1,
                "text": txt,
                "spans": l["spans"],
            })
    return results


def merge_visual_rows(lines: List[dict], y_tol: float = 3.8, gap_blank: bool = False, part6_badges: bool = False) -> List[dict]:
    """Merge lines sitting on the same visual row (within y_tol pt) sorted left-to-right."""
    if not lines:
        return []
    ordered = sorted(lines, key=lambda l: (l["y0"], l["x0"]))
    rows: List[List[dict]] = []
    for l in ordered:
        if rows and abs(l["y0"] - rows[-1][0]["y0"]) <= y_tol:
            rows[-1].append(l)
        else:
            rows.append([l])

    merged = []
    for grp in rows:
        grp.sort(key=lambda l: l["x0"])
        parts = []
        all_spans = []
        prev_x1 = None
        for idx, item in enumerate(grp):
            t = item["text"]
            if part6_badges and re.match(r"^1(3[1-9]|4[0-6])$", t) and item["x0"] > 50:
                t = f"[{t}]"
            if gap_blank and prev_x1 is not None and (item["x0"] - prev_x1) >= 24.0:
                # Don't insert blank right after a question number badge at column start!
                prev_txt = grp[idx - 1]["text"]
                if not re.match(r"^\d{1,3}\.?$", prev_txt):
                    parts.append("_______")
            parts.append(t)
            all_spans.extend(item["spans"])
            prev_x1 = item["x1"]
        merged.append({
            "pno": grp[0]["pno"],
            "x0": min(g["x0"] for g in grp),
            "y0": min(g["y0"] for g in grp),
            "x1": max(g["x1"] for g in grp),
            "y1": max(g["y1"] for g in grp),
            "text": " ".join(parts).strip(),
            "spans": all_spans,
        })
    return merged


def parse_options_block(lines_text: List[str], max_opts: int = 4) -> Tuple[str, Dict[str, str]]:
    joined = "\n".join(lines_text)
    opt_letters = ["A", "B", "C", "D"][:max_opts]
    pat = re.compile(r"(?:^|\n|\s)\(([ABCD])\)\s+")
    matches = list(pat.finditer(joined))
    if not matches:
        return clean_text(re.sub(r"\s*\n\s*", " ", joined)), {}
    stem = clean_text(re.sub(r"\s*\n\s*", " ", joined[:matches[0].start()]))
    opts: Dict[str, str] = {}
    for idx, m in enumerate(matches):
        letter = m.group(1)
        if letter not in opt_letters:
            continue
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(joined)
        val = clean_text(re.sub(r"\s*\n\s*", " ", joined[start:end]))
        if letter not in opts:
            opts[letter] = val
    return stem, opts


def parse_listening_de(pdf_path: Path, year: int, test_num: int) -> Tuple[Dict[int, dict], Dict[Tuple[int, int], dict]]:
    doc = pymupdf.open(str(pdf_path))
    questions: Dict[int, dict] = {}
    groups: Dict[Tuple[int, int], dict] = {}

    for q in range(1, 32):
        questions[q] = {
            "questionNumber": q,
            "partNumber": 1 if q <= 6 else 2,
            "questionText": "",
            "options": {},
            "imageUrl": None,
        }

    # --- Part 1 photos ---
    part1_seen_dir = False
    for pno in range(len(doc)):
        page = doc[pno]
        full_t = page.get_text("text")
        if "PART 2" in full_t:
            break
        if "PART 1" in full_t and "Directions" in full_t:
            part1_seen_dir = True
            continue
        if not part1_seen_dir and pno < 2:
            continue
        lines = page_lines(page, pno)
        q_labels = []
        for l in lines:
            m = re.match(r"^([1-6])\.?$", l["text"])
            if m and l["x0"] < 90:
                q_labels.append((int(m.group(1)), l["y0"]))
        q_labels.sort(key=lambda x: x[1])
        imgs = []
        for info in page.get_images(full=True):
            xref, w, h = info[0], info[2], info[3]
            if w < 120 or h < 80:
                continue
            for r in page.get_image_rects(xref):
                if r.y0 >= HEADER_Y and r.y1 <= FOOTER_Y:
                    imgs.append((xref, r))
        imgs.sort(key=lambda x: x[1].y0)
        for qnum, qy in q_labels:
            best = None
            best_dist = 9999.0
            for xref, r in imgs:
                dist = abs(r.y0 - qy)
                if dist < best_dist:
                    best_dist = dist
                    best = xref
            if best is not None and best_dist < 100:
                out_p = MEDIA_ROOT / "images" / str(year) / f"test_{test_num:02d}_q{qnum:02d}.webp"
                questions[qnum]["imageUrl"] = save_webp_image(doc, best, out_p)

    # --- Part 3 & Part 4 questions + graphics ---
    part3_started = False
    ordered_q_blocks: List[Tuple[int, List[str], int, int, float]] = []
    page_graphics: List[Tuple[int, int, pymupdf.Rect, int]] = []

    for pno in range(len(doc)):
        page = doc[pno]
        full_t = page.get_text("text")
        if "PART 3" in full_t:
            part3_started = True
        if not part3_started:
            continue

        for info in page.get_images(full=True):
            xref, w, h = info[0], info[2], info[3]
            if w < 120 or h < 60:
                continue
            for r in page.get_image_rects(xref):
                if r.y0 >= HEADER_Y and r.y1 <= FOOTER_Y:
                    col = 0 if (r.x0 + r.x1) / 2 < COL_SPLIT_X else 1
                    page_graphics.append((pno, col, r, xref))

        has_dir = ("PART 3" in full_t or "PART 4" in full_t) and "Directions:" in full_t
        lines = [
            l for l in page_lines(page, pno)
            if not (has_dir and l["y0"] < 140)
            and not re.match(r"^PART\s+[34]$", l["text"])
        ]

        for col in (0, 1):
            col_raw = [l for l in lines if (l["x0"] < COL_SPLIT_X) == (col == 0)]
            col_rows = merge_visual_rows(col_raw)
            cur_q = None
            cur_buf: List[str] = []
            cur_y = 0.0
            for l in col_rows:
                m = re.match(r"^(\d{2,3})\.?\s+(.*)$", l["text"])
                if m and (l["x0"] < 65 or (295 <= l["x0"] <= 340)):
                    qcand = int(m.group(1))
                    if 32 <= qcand <= 100:
                        if cur_q is not None:
                            ordered_q_blocks.append((cur_q, cur_buf, pno, col, cur_y))
                        cur_q = qcand
                        cur_buf = [m.group(2)]
                        cur_y = l["y0"]
                        continue
                if cur_q is not None:
                    cur_buf.append(l["text"])
            if cur_q is not None:
                ordered_q_blocks.append((cur_q, cur_buf, pno, col, cur_y))

    q_positions: Dict[int, Tuple[int, int, float]] = {}
    for qnum, buf, pno, col, y0 in ordered_q_blocks:
        stem, opts = parse_options_block(buf, 4)
        questions[qnum] = {
            "questionNumber": qnum,
            "partNumber": part_for_question(qnum),
            "questionText": stem,
            "options": opts,
            "imageUrl": None,
        }
        q_positions[qnum] = (pno, col, y0)

    for start in list(range(32, 70, 3)) + list(range(71, 100, 3)):
        end = start + 2
        groups[(start, end)] = {
            "partNumber": 3 if start <= 70 else 4,
            "questionStart": start,
            "questionEnd": end,
            "instruction": f"Questions {start}-{end} refer to the following {'conversation' if start <= 70 else 'talk'}.",
            "passageEn": "",
            "passageVi": "",
            "imageUrl": None,
        }

    for pno, col, rect, xref in page_graphics:
        best_group = None
        best_dy = 9999.0
        for (start, end) in groups.keys():
            if start in q_positions:
                qp, qcol, qy = q_positions[start]
                if qp == pno and qcol == col and qy >= rect.y1 - 15:
                    dy = qy - rect.y1
                    if dy < best_dy:
                        best_dy = dy
                        best_group = (start, end)
        if best_group and best_dy < 150:
            s, e = best_group
            out_p = MEDIA_ROOT / "images" / str(year) / f"test_{test_num:02d}_g{s}_{e}.webp"
            groups[best_group]["imageUrl"] = save_webp_image(doc, xref, out_p)

    doc.close()
    return questions, groups


def parse_reading_de(pdf_path: Path, year: int, test_num: int) -> Tuple[Dict[int, dict], Dict[Tuple[int, int], dict]]:
    doc = pymupdf.open(str(pdf_path))
    questions: Dict[int, dict] = {}
    groups: Dict[Tuple[int, int], dict] = {}

    part5_pages: List[int] = []
    part6_pages: List[int] = []
    part7_pages: List[int] = []
    cur_part = 0
    for pno in range(1, len(doc)):
        txt = doc[pno].get_text("text")
        if "Part 5 ·" in txt or "PART 5" in txt:
            cur_part = 5
        elif "Part 6 ·" in txt or "PART 6" in txt:
            cur_part = 6
        elif "Part 7 ·" in txt or "PART 7" in txt:
            cur_part = 7
        if cur_part == 5:
            part5_pages.append(pno)
        elif cur_part == 6:
            part6_pages.append(pno)
        elif cur_part == 7:
            part7_pages.append(pno)

    # --- Part 5 (101-130) ---
    for pno in part5_pages:
        page = doc[pno]
        blank_lines = []
        for dr in page.get_drawings():
            r = dr.get("rect")
            if r and 22 <= (r.x1 - r.x0) <= 135 and (r.y1 - r.y0) <= 3.5 and r.y0 > 85:
                blank_lines.append(r)

        raw = [
            l for l in page_lines(page, pno, detect_blanks=True)
            if not l["text"].startswith("Part 5")
            and not l["text"].startswith("Chọn đáp án đúng")
        ]
        for col in (0, 1):
            col_raw = [l for l in raw if (l["x0"] < COL_SPLIT_X) == (col == 0)]
            # Inject blank markers from vector lines at start/end of text lines
            col_blanks = [bl for bl in blank_lines if (bl.x0 < COL_SPLIT_X) == (col == 0)]
            col_rows = merge_visual_rows(col_raw, y_tol=4.0, gap_blank=True)
            for row in col_rows:
                if "_______" not in row["text"]:
                    for bl in col_blanks:
                        if abs(bl.y0 - row["y1"]) < 7.0:
                            m_q = re.match(r"^(1[0-2]\d|130)\.?\s+(.*)$", row["text"])
                            if m_q and bl.x0 < (row["x0"] + 55):
                                row["text"] = f"{m_q.group(1)} _______ {m_q.group(2)}"
                                break
                            elif bl.x0 >= row["x1"] - 8:
                                row["text"] = row["text"] + " _______"
                                break
                            elif bl.x1 <= row["x0"] + 12:
                                row["text"] = "_______ " + row["text"]
                                break

            cur_q = None
            cur_buf: List[str] = []
            for row in col_rows:
                m = re.match(r"^(1[0-2]\d|130)\.?\s+(.*)$", row["text"])
                if m and (row["x0"] < 65 or (295 <= row["x0"] <= 340)):
                    qc = int(m.group(1))
                    if 101 <= qc <= 130:
                        if cur_q is not None:
                            stem, opts = parse_options_block(cur_buf, 4)
                            questions[cur_q] = {
                                "questionNumber": cur_q, "partNumber": 5,
                                "questionText": stem, "options": opts, "imageUrl": None,
                            }
                        cur_q = qc
                        cur_buf = [m.group(2)]
                        continue
                if cur_q is not None:
                    cur_buf.append(row["text"])
            if cur_q is not None:
                stem, opts = parse_options_block(cur_buf, 4)
                questions[cur_q] = {
                    "questionNumber": cur_q, "partNumber": 5,
                    "questionText": stem, "options": opts, "imageUrl": None,
                }

    # --- Part 6 (131-146) & Part 7 (147-200) ---
    cur_group_key: Optional[Tuple[int, int]] = None
    group_passage_lines: Dict[Tuple[int, int], List[str]] = {}
    group_q_raw: Dict[Tuple[int, int], List[dict]] = {}

    for pno in part6_pages + part7_pages:
        page = doc[pno]
        card_boxes = []
        for dr in page.get_drawings():
            r = dr.get("rect")
            if r and (r.x1 - r.x0) >= 420 and 40 <= (r.y1 - r.y0) <= 690 and r.y0 > HEADER_Y:
                card_boxes.append(r)
        # Deduplicate overlapping outer/inner borders
        card_boxes.sort(key=lambda r: (r.y0, -(r.x1 - r.x0)))
        merged_cards: List[pymupdf.Rect] = []
        for r in card_boxes:
            if merged_cards and r.y0 >= merged_cards[-1].y0 - 2 and r.y1 <= merged_cards[-1].y1 + 2:
                continue
            merged_cards.append(r)

        def card_index_of(l: dict) -> int:
            cy = (l["y0"] + l["y1"]) / 2
            cx = (l["x0"] + l["x1"]) / 2
            for idx, r in enumerate(merged_cards):
                if r.x0 - 4 <= cx <= r.x1 + 4 and r.y0 - 4 <= cy <= r.y1 + 4:
                    return idx
            return -1

        raw = [
            l for l in page_lines(page, pno)
            if not l["text"].startswith("Part 6 ·")
            and not l["text"].startswith("Part 7 ·")
            and not l["text"].startswith("Chọn đáp án đúng")
            and not l["text"].startswith("Đọc bài và chọn")
        ]

        # Separate card lines vs outside-card lines
        card_lines_by_idx: Dict[int, List[dict]] = {}
        outside_lines: List[dict] = []
        for l in raw:
            ci = card_index_of(l)
            if ci >= 0:
                card_lines_by_idx.setdefault(ci, []).append(l)
            else:
                outside_lines.append(l)

        # Build chronological stream of events on page: headers ("Questions X-Y"), cards, and question lines
        events: List[Tuple[float, str, Any]] = []
        for ci, clines in card_lines_by_idx.items():
            rows = merge_visual_rows(clines, y_tol=4.0, part6_badges=True)
            events.append((merged_cards[ci].y0, "card", rows))
        for l in outside_lines:
            if Q_GROUP_RE.match(l["text"]):
                events.append((l["y0"], "header", l))
            else:
                events.append((l["y0"], "qline", l))
        events.sort(key=lambda e: e[0])

        for _, etype, payload in events:
            if etype == "header":
                mg = Q_GROUP_RE.match(payload["text"])
                s, e = int(mg.group(1)), int(mg.group(2))
                cur_group_key = (s, e)
                groups[cur_group_key] = {
                    "partNumber": 6 if s <= 146 else 7,
                    "questionStart": s,
                    "questionEnd": e,
                    "instruction": payload["text"],
                    "passageEn": "",
                    "passageVi": "",
                    "imageUrl": None,
                }
                group_passage_lines[cur_group_key] = []
                group_q_raw[cur_group_key] = []
            elif etype == "card" and cur_group_key is not None:
                if group_passage_lines[cur_group_key]:
                    group_passage_lines[cur_group_key].append("\n---\n")
                for row in payload:
                    group_passage_lines[cur_group_key].append(row["text"])
            elif etype == "qline" and cur_group_key is not None:
                group_q_raw[cur_group_key].append(payload)

    for gkey, ginfo in groups.items():
        s, e = gkey
        ginfo["passageEn"] = clean_text("\n".join(group_passage_lines.get(gkey, [])))
        raw_qs = group_q_raw.get(gkey, [])
        by_page: Dict[int, List[dict]] = {}
        for l in raw_qs:
            by_page.setdefault(l["pno"], []).append(l)

        ordered_rows: List[dict] = []
        for pno in sorted(by_page.keys()):
            pl = by_page[pno]
            left_rows = merge_visual_rows([x for x in pl if x["x0"] < COL_SPLIT_X], y_tol=4.0)
            right_rows = merge_visual_rows([x for x in pl if x["x0"] >= COL_SPLIT_X], y_tol=4.0)
            ordered_rows.extend(left_rows)
            ordered_rows.extend(right_rows)

        cur_q = None
        cur_buf: List[str] = []
        for row in ordered_rows:
            m = re.match(r"^(\d{3})\.?(?:\s+(.*))?$", row["text"])
            if m and (row["x0"] < 58 or (300 <= row["x0"] <= 328)):
                qc = int(m.group(1))
                if s <= qc <= e:
                    if cur_q is not None:
                        stem, opts = parse_options_block(cur_buf, 4)
                        questions[cur_q] = {
                            "questionNumber": cur_q, "partNumber": ginfo["partNumber"],
                            "questionText": stem, "options": opts, "imageUrl": None,
                        }
                    cur_q = qc
                    cur_buf = [m.group(2)] if m.group(2) else []
                    continue
            if cur_q is not None:
                cur_buf.append(row["text"])
        if cur_q is not None:
            stem, opts = parse_options_block(cur_buf, 4)
            questions[cur_q] = {
                "questionNumber": cur_q, "partNumber": ginfo["partNumber"],
                "questionText": stem, "options": opts, "imageUrl": None,
            }

    doc.close()
    return questions, groups


def split_en_vi_example(text: str) -> Tuple[str, str]:
    if not text:
        return "", ""
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    en_lines, vi_lines = [], []
    in_vi = False
    for ln in lines:
        if VI_CHAR_RE.search(ln):
            in_vi = True
        if in_vi:
            vi_lines.append(ln)
        else:
            en_lines.append(ln)
    return " ".join(en_lines).strip(), " ".join(vi_lines).strip()


def split_en_vi_spans(lines: List[dict]) -> Tuple[str, str]:
    en_parts, vi_parts = [], []
    for l in lines:
        en_s, vi_s = [], []
        for s in l["spans"]:
            t = s["text"].replace("\u00a0", " ").replace("\ufffd", "-")
            if not t.strip() or s["color"] == 0xFFFFFF:
                continue
            is_vi = (s["color"] in VI_BLUE_COLORS) or (
                VI_CHAR_RE.search(t) is not None and (s["color"] in CORRECT_GREEN_COLORS or s["size"] <= 9.3)
            )
            if is_vi:
                vi_s.append(t)
            else:
                en_s.append(t)
        if en_s:
            en_parts.append("".join(en_s).strip())
        if vi_s:
            vi_parts.append("".join(vi_s).strip())
    return clean_text(" ".join(en_parts)), clean_text(" ".join(vi_parts))


def extract_bilingual_options(lines: List[dict], max_opts: int = 4) -> Tuple[Dict[str, str], Dict[str, str]]:
    opts_en: Dict[str, List[str]] = {}
    opts_vi: Dict[str, List[str]] = {}
    cur_opt: Optional[str] = None
    allowed = set(["A", "B", "C", "D"][:max_opts])

    for l in lines:
        txt = l["text"]
        m = re.match(r"^(?:\d{1,3}\s+)?\(([ABCD])\)\s*(.*)$", txt)
        if m and m.group(1) in allowed:
            cur_opt = m.group(1)
            opts_en.setdefault(cur_opt, [])
            opts_vi.setdefault(cur_opt, [])
        if cur_opt is None:
            continue
        en_s, vi_s = [], []
        for s in l["spans"]:
            st = s["text"].replace("\u00a0", " ").replace("\ufffd", "-")
            if not st.strip() or s["color"] == 0xFFFFFF:
                continue
            st_clean = re.sub(r"^(?:\d{1,3}\s+)?\([ABCD]\)\s*", "", st)
            if not st_clean.strip():
                continue
            is_vi = (s["color"] in VI_BLUE_COLORS) or (
                VI_CHAR_RE.search(st_clean) is not None
                and (s["color"] in CORRECT_GREEN_COLORS or s["size"] <= 9.3 or s["color"] not in (0x0F172A, 0x1E293B))
            )
            if is_vi:
                vi_s.append(st_clean)
            else:
                en_s.append(st_clean)
        if en_s:
            opts_en[cur_opt].append("".join(en_s).strip())
        if vi_s:
            opts_vi[cur_opt].append("".join(vi_s).strip())

    return (
        {k: clean_text(" ".join(v)) for k, v in opts_en.items()},
        {k: clean_text(" ".join(v)) for k, v in opts_vi.items()},
    )


def extract_bilingual_options_grid(lines: List[dict], max_opts: int = 4) -> Tuple[Dict[str, str], Dict[str, str]]:
    left = [l for l in lines if l["x0"] < COL_SPLIT_X]
    right = [l for l in lines if l["x0"] >= COL_SPLIT_X]
    if any(re.match(r"^\([BD]\)", l["text"]) for l in right):
        en1, vi1 = extract_bilingual_options(left, max_opts)
        en2, vi2 = extract_bilingual_options(right, max_opts)
        en1.update(en2)
        vi1.update(vi2)
        return en1, vi1
    return extract_bilingual_options(lines, max_opts)


def split_vocab_and_content_lines(page: pymupdf.Page, pno: int) -> Tuple[List[dict], List[Tuple[float, float, List[dict]]]]:
    """
    Ultra-fast O(N) separation of vocabulary table regions vs normal content lines on a Dap an page.
    Returns (non_vocab_lines, [(y_start, y_end, vocab_lines), ...]).
    """
    lines = page_lines(page, pno)
    if not lines:
        return [], []

    # Identify vocab table header rows ("Từ vựng..." at x0 < 120 with "Nghĩa và ví dụ" at same y0)
    # AND detect continuation tables starting at top of page (POS·CEFR in x0 < 120 before any question card)
    header_ys = []
    for l in lines:
        if l["x0"] < 100 and l["text"].startswith("Từ vựng"):
            header_ys.append(l["y0"])

    # Also detect vocab table border rectangles (excluding full-page viewport rect height > 700pt!)
    table_rects = []
    for dr in page.get_drawings():
        r = dr.get("rect")
        if r and (r.x1 - r.x0) >= 480 and 45 <= (r.y1 - r.y0) <= 710 and r.y0 > HEADER_Y:
            table_rects.append(r)

    # Check which lines belong to a vocab table by checking y-intervals containing header_ys OR POS·CEFR in col 0
    pos_cefr_ys = [l["y0"] for l in lines if l["x0"] < 115 and POS_CEFR_RE.match(l["text"])]
    if not header_ys and not pos_cefr_ys:
        return lines, []

    # Find contiguous vocab table y-intervals ONLY starting at a header_y or top-of-page continuation
    vocab_intervals: List[Tuple[float, float]] = []
    matched_boxes = []
    for r in table_rects:
        # Must start right near a vocab header (within 14pt) OR at top of page (< 65pt) with POS·CEFR
        near_hdr = any(abs(r.y0 - hy) <= 16 for hy in header_ys)
        top_cont = (r.y0 <= 62) and any(r.y0 - 4 <= py <= r.y1 + 4 for py in pos_cefr_ys)
        if near_hdr or top_cont:
            has_col2 = any(r.y0 <= l["y0"] <= r.y1 and 240 <= l["x0"] <= 330 for l in lines)
            if near_hdr or has_col2:
                matched_boxes.append((r.y0, r.y1))

    if matched_boxes:
        matched_boxes.sort()
        for y0, y1 in matched_boxes:
            if vocab_intervals and y0 <= vocab_intervals[-1][1] + 6:
                vocab_intervals[-1] = (vocab_intervals[-1][0], max(vocab_intervals[-1][1], y1))
            else:
                vocab_intervals.append((y0 - 3, y1 + 3))
    else:
        # Fallback: infer from header_ys / top-of-page pos_cefr_ys down to next question card / group header
        starts = sorted(set(header_ys))
        if pos_cefr_ys and (not starts or pos_cefr_ys[0] < starts[0] - 20):
            starts.insert(0, HEADER_Y)
        # Find boundaries where non-vocab blocks begin (e.g., "Questions X-Y", "Part X ·", or a question badge)
        stops = []
        for l in lines:
            if Q_GROUP_RE.match(l["text"]) or re.match(r"^Part\s+[1-7]\s*·", l["text"]):
                stops.append(l["y0"] - 4)
            elif re.match(r"^\d{1,3}$", l["text"]) and 45 <= l["x0"] <= 68:
                stops.append(l["y0"] - 8)
        stops.sort()
        for st in starts:
            end = FOOTER_Y
            for sp in stops:
                if sp > st + 18:
                    end = sp
                    break
            vocab_intervals.append((st - 3, end))

    non_vocab = []
    vocab_blocks: List[Tuple[float, float, List[dict]]] = [(a, b, []) for a, b in vocab_intervals]
    for l in lines:
        cy = (l["y0"] + l["y1"]) / 2
        placed = False
        for idx, (a, b) in enumerate(vocab_intervals):
            if a <= cy <= b:
                vocab_blocks[idx][2].append(l)
                placed = True
                break
        if not placed:
            non_vocab.append(l)
    return non_vocab, vocab_blocks


def parse_vocab_block(vlines: List[dict], part_num: int, q_ref: Optional[int]) -> List[dict]:
    """Parse a single vocab table block using fixed dauenglish.com 6-column x-boundaries."""
    if not vlines:
        return []
    # Check if header specifies question range e.g. "Từ vựng 41–43"
    for l in vlines:
        if l["x0"] < 120:
            mh = re.search(r"Từ vựng\s+(\d{1,3})\s*[-–]\s*(\d{1,3})", l["text"])
            if mh:
                q_ref = int(mh.group(1))
                break

    # Filter out header row lines
    hdr_ys = [l["y0"] for l in vlines if l["x0"] < 120 and l["text"].startswith("Từ vựng")]
    body = [l for l in vlines if not any(abs(l["y0"] - hy) < 6.0 for hy in hdr_ys)]

    # Find each word row anchor by finding POS·CEFR lines in col 0 (x0 < 120)
    # The word line sits right above POS·CEFR (within ~22pt above) in col 0!
    col0 = sorted([l for l in body if l["x0"] < 120 and not l["text"].startswith("Mẹo TOEIC:")], key=lambda l: l["y0"])
    pos_indices = [i for i, l in enumerate(col0) if POS_CEFR_RE.match(l["text"])]
    if not pos_indices:
        return []

    word_starts: List[Tuple[float, str, str, str, str, str]] = []
    for pi_idx, idx in enumerate(pos_indices):
        pos_l = col0[idx]
        mp = POS_CEFR_RE.match(pos_l["text"])
        pos = mp.group(1).strip()
        cefr = mp.group(2).strip()
        # Word lines are the col0 lines immediately above idx (up to 2 lines within 26pt, not IPA)
        prev_pos_idx = pos_indices[pi_idx - 1] if pi_idx > 0 else -1
        word_parts = []
        top_y = pos_l["y0"]
        for j in range(idx - 1, max(prev_pos_idx, idx - 4), -1):
            cand = col0[j]
            if pos_l["y0"] - cand["y0"] > 28:
                break
            if cand["text"].startswith("/") or cand["text"].startswith("US /") or cand["text"].startswith("UK /"):
                break
            word_parts.insert(0, cand["text"])
            top_y = cand["y0"]
        word = " ".join(word_parts).strip()
        # IPA lines sit immediately below idx (within 32pt before next word)
        next_limit_y = col0[pos_indices[pi_idx + 1]]["y0"] - 14 if pi_idx + 1 < len(pos_indices) else 9999.0
        ipa_us, ipa_uk = "", ""
        for j in range(idx + 1, min(len(col0), idx + 5)):
            cand = col0[j]
            if cand["y0"] >= next_limit_y:
                break
            t = cand["text"]
            if t.startswith("US /") or t.startswith("US/"):
                ipa_us = t.replace("US", "").strip()
            elif t.startswith("UK /") or t.startswith("UK/"):
                ipa_uk = t.replace("UK", "").strip()
            elif t.startswith("/") and "/" in t[1:]:
                if not ipa_us:
                    ipa_us = t
        if word:
            word_starts.append((top_y, word, pos, cefr, ipa_us, ipa_uk or ipa_us))

    entries = []
    for i, (sy, word, pos, cefr, ipa_us, ipa_uk) in enumerate(word_starts):
        ey = word_starts[i + 1][0] - 4.0 if i + 1 < len(word_starts) else 9999.0
        row_lines = sorted([l for l in body if sy - 4.0 <= l["y0"] < ey], key=lambda l: (l["y0"], l["x0"]))
        cols = {1: [], 2: [], 3: [], 4: [], 5: []}
        tips = []
        for l in row_lines:
            if l["text"].startswith("Mẹo TOEIC:") or l["text"].startswith("Meo TOEIC:"):
                tips.append(re.sub(r"^Mẹo TOEIC:\s*", "", l["text"]).strip())
                continue
            # Also handle wrapped second line of a Mẹo TOEIC spanning left edge
            if tips and l["x0"] < 120 and not POS_CEFR_RE.match(l["text"]):
                tips.append(l["text"])
                continue
            x = l["x0"]
            if 120 <= x < 240:
                cols[1].append(l["text"])
            elif 240 <= x < 328:
                cols[2].append(l["text"])
            elif 328 <= x < 402:
                cols[3].append(l["text"])
            elif 402 <= x < 478:
                cols[4].append(l["text"])
            elif x >= 478:
                cols[5].append(l["text"])

        meaning_vi = cols[1][0] if cols[1] else ""
        ex_en, ex_vi = split_en_vi_example("\n".join(cols[1][1:]))
        entries.append({
            "word": word,
            "partOfSpeech": pos,
            "cefrLevel": cefr,
            "ipaUs": ipa_us,
            "ipaUk": ipa_uk,
            "meaningVi": meaning_vi,
            "exampleEn": ex_en,
            "exampleVi": ex_vi,
            "collocations": clean_text("\n".join(cols[2])),
            "synonyms": clean_text("\n".join(cols[3])),
            "antonyms": clean_text("\n".join(cols[4])),
            "wordFamily": clean_text("\n".join(cols[5])),
            "toeicTip": clean_text(" ".join(tips)),
            "partNumber": part_num,
            "questionNumber": q_ref,
        })
    return entries


def parse_listening_da(pdf_path: Path, questions: Dict[int, dict], groups: Dict[Tuple[int, int], dict]) -> List[dict]:
    doc = pymupdf.open(str(pdf_path))
    vocab: List[dict] = []

    cur_part = 1
    cur_q: Optional[int] = None
    cur_group: Optional[Tuple[int, int]] = None
    in_conv_box = False

    q_da_lines: Dict[int, List[dict]] = {q: [] for q in range(1, 101)}
    g_script_en: Dict[Tuple[int, int], List[str]] = {}
    g_script_vi: Dict[Tuple[int, int], List[str]] = {}

    for pno in range(2, len(doc)):
        page = doc[pno]
        non_vocab, vocab_blocks = split_vocab_and_content_lines(page, pno)

        # Build chronological stream of content lines + vocab blocks on this page
        events: List[Tuple[float, str, Any]] = []
        for l in non_vocab:
            events.append((l["y0"], "line", l))
        for va, vb, vlines in vocab_blocks:
            events.append((va, "vocab", vlines))
        events.sort(key=lambda e: (e[0], 0 if e[1] == "line" else 1))

        # Group non-vocab lines into visual rows only for Part 1/2/3/4 badge detection
        # Keep raw lines for accurate x0-based splitting!
        for _, etype, payload in events:
            if etype == "vocab":
                q_ref = cur_group[0] if cur_group else cur_q
                vocab.extend(parse_vocab_block(payload, cur_part, q_ref))
                continue

            l = payload
            txt = l["text"]
            if txt.startswith("Part 1 ·"):
                cur_part, in_conv_box, cur_group, cur_q = 1, False, None, None
                continue
            elif txt.startswith("Part 2 ·"):
                cur_part, in_conv_box, cur_group, cur_q = 2, False, None, None
                continue
            elif txt.startswith("Part 3 ·"):
                cur_part, in_conv_box, cur_q = 3, False, None
                continue
            elif txt.startswith("Part 4 ·"):
                cur_part, in_conv_box, cur_q = 4, False, None
                continue
            if txt in ("Đáp án đúng có nền xanh.", "Lời thoại và đáp án.", "Lời thoại, đáp án và giải thích."):
                continue

            mg = Q_GROUP_RE.match(txt)
            if mg:
                s, e = int(mg.group(1)), int(mg.group(2))
                cur_group = (s, e)
                if cur_group not in groups:
                    groups[cur_group] = {
                        "partNumber": 3 if s <= 70 else 4,
                        "questionStart": s, "questionEnd": e,
                        "instruction": txt, "passageEn": "", "passageVi": "", "imageUrl": None,
                    }
                else:
                    groups[cur_group]["instruction"] = txt
                g_script_en.setdefault(cur_group, [])
                g_script_vi.setdefault(cur_group, [])
                in_conv_box = True
                cur_q = None
                continue

            # Detect standalone number badge OR "N text" at left margin (x0 < 68)
            m_badge = re.match(r"^(\d{1,3})$", txt)
            m_pref = re.match(r"^(\d{1,3})\s+(.*)$", txt)
            if cur_part == 1:
                if m_badge and l["x0"] < 75 and 1 <= int(m_badge.group(1)) <= 6:
                    cur_q = int(m_badge.group(1))
                    continue
                if cur_q is not None and 1 <= cur_q <= 6:
                    q_da_lines[cur_q].append(l)
            elif cur_part == 2:
                # Remember badge "7" can arrive 1pt AFTER the first stem line!
                # Check if a badge is within 4pt below the current stem line -> lookahead handled by visual row grouping below!
                if m_badge and l["x0"] < 70 and 7 <= int(m_badge.group(1)) <= 31:
                    qn = int(m_badge.group(1))
                    # Steal any lines within 4pt above this badge that accidentally landed in previous question
                    if cur_q is not None and cur_q != qn:
                        stolen = [x for x in q_da_lines[cur_q] if x["pno"] == pno and abs(x["y0"] - l["y0"]) <= 4.5]
                        if stolen:
                            q_da_lines[cur_q] = [x for x in q_da_lines[cur_q] if x not in stolen]
                            q_da_lines[qn].extend(stolen)
                    cur_q = qn
                    continue
                if cur_q is not None and 7 <= cur_q <= 31:
                    q_da_lines[cur_q].append(l)
                elif cur_q is None:
                    # First line of Q7 arrived 1pt before badge "7" -> store tentatively in Q7
                    q_da_lines[7].append(l)
            elif cur_part in (3, 4):
                qc = None
                if m_badge and l["x0"] < 66:
                    cand = int(m_badge.group(1))
                    if cur_group and cur_group[0] <= cand <= cur_group[1]:
                        qc = cand
                if qc is not None:
                    # Steal stem line that arrived 1.5pt above badge qc!
                    stolen = []
                    if in_conv_box and cur_group:
                        if g_script_en[cur_group]:
                            last_en = g_script_en[cur_group][-1]
                            if not re.match(r"^[MW]\d?:", last_en) and any(last_en.startswith(w) for w in ("What", "Who", "Where", "When", "Why", "How", "Which", "According", "Look", "In ", "At ")):
                                g_script_en[cur_group].pop()
                    elif cur_q is not None and cur_q != qc:
                        stolen = [x for x in q_da_lines[cur_q] if x["pno"] == pno and abs(x["y0"] - l["y0"]) <= 4.5]
                        if stolen:
                            q_da_lines[cur_q] = [x for x in q_da_lines[cur_q] if x not in stolen]
                    in_conv_box = False
                    cur_q = qc
                    q_da_lines[cur_q].extend(stolen)
                    continue

                if in_conv_box and cur_group is not None:
                    if l["x0"] < COL_SPLIT_X:
                        clean_l = " ".join(s["text"] for s in l["spans"] if s["color"] != 0xFFFFFF).strip()
                        if clean_l:
                            g_script_en[cur_group].append(clean_l)
                    else:
                        g_script_vi[cur_group].append(txt)
                elif cur_q is not None:
                    q_da_lines[cur_q].append(l)

    for gk, lines_en in g_script_en.items():
        if gk in groups:
            groups[gk]["passageEn"] = clean_text("\n".join(lines_en))
            groups[gk]["passageVi"] = clean_text("\n".join(g_script_vi.get(gk, [])))

    # Parse per-question bilingual data for Q1-100
    for q in range(1, 101):
        qlines = q_da_lines.get(q, [])
        if not qlines:
            continue
        qlines.sort(key=lambda l: (l["pno"], round(l["y0"], 1), l["x0"]))
        qobj = questions.setdefault(q, {
            "questionNumber": q, "partNumber": part_for_question(q),
            "questionText": "", "options": {}, "imageUrl": None,
        })
        if q <= 6:
            opts_en, opts_vi = extract_bilingual_options(qlines, 4)
            qobj["transcriptOptionsEn"] = opts_en
            qobj["optionsVi"] = opts_vi
        elif q <= 31:
            stem_lines = [l for l in qlines if l["x0"] < 255]
            opt_lines = [l for l in qlines if l["x0"] >= 255]
            en_stem, vi_stem = split_en_vi_spans(stem_lines)
            en_stem = re.sub(r"^\d{1,2}\s+", "", en_stem).strip()
            opts_en, opts_vi = extract_bilingual_options(opt_lines, 3)
            qobj["transcriptQuestionEn"] = en_stem
            qobj["questionTextVi"] = vi_stem
            qobj["transcriptOptionsEn"] = opts_en
            qobj["optionsVi"] = opts_vi
        else:
            exp_lines, body_lines = [], []
            in_exp = False
            for l in qlines:
                if l["text"].startswith("Script:") or l["text"].startswith("Paraphrase:"):
                    in_exp = True
                if in_exp:
                    exp_lines.append(l["text"])
                else:
                    body_lines.append(l)
            first_opt = next((i for i, l in enumerate(body_lines) if re.search(r"\(A\)", l["text"])), len(body_lines))
            stem_en, stem_vi = split_en_vi_spans(body_lines[:first_opt])
            qobj["questionTextVi"] = stem_vi
            if not qobj.get("questionText") and stem_en:
                qobj["questionText"] = re.sub(r"^\d{2,3}\s+", "", stem_en).strip()
            opts_en, opts_vi = extract_bilingual_options_grid(body_lines[first_opt:], 4)
            qobj["optionsVi"] = opts_vi
            if not qobj.get("options") and opts_en:
                qobj["options"] = opts_en
            qobj["explanationVi"] = clean_text("\n".join(exp_lines))

    doc.close()
    return vocab


def parse_reading_da(pdf_path: Path, questions: Dict[int, dict], groups: Dict[Tuple[int, int], dict]) -> List[dict]:
    doc = pymupdf.open(str(pdf_path))
    vocab: List[dict] = []

    cur_part = 5
    cur_q: Optional[int] = None
    cur_group: Optional[Tuple[int, int]] = None
    in_passage_box = False

    q_left_lines: Dict[int, List[dict]] = {q: [] for q in range(101, 201)}
    q_right_lines: Dict[int, List[dict]] = {q: [] for q in range(101, 201)}
    g_bilingual_lines: Dict[Tuple[int, int], List[dict]] = {}
    orphan_lines: List[dict] = []

    for pno in range(2, len(doc)):
        page = doc[pno]
        non_vocab, vocab_blocks = split_vocab_and_content_lines(page, pno)

        events: List[Tuple[float, str, Any]] = []
        for l in non_vocab:
            events.append((l["y0"], "line", l))
        for va, vb, vlines in vocab_blocks:
            events.append((va, "vocab", vlines))
        events.sort(key=lambda e: (e[0], 0 if e[1] == "line" else 1))

        for _, etype, payload in events:
            if etype == "vocab":
                q_ref = cur_q or (cur_group[0] if cur_group else None)
                vocab.extend(parse_vocab_block(payload, cur_part, q_ref))
                continue

            l = payload
            txt = l["text"]
            if txt.startswith("Part 5 ·"):
                cur_part, in_passage_box, cur_group, cur_q = 5, False, None, None
                orphan_lines.clear()
                continue
            elif txt.startswith("Part 6 ·"):
                cur_part, in_passage_box = 6, False
                continue
            elif txt.startswith("Part 7 ·"):
                cur_part, in_passage_box = 7, False
                continue
            if txt in (
                "Đáp án, dịch song ngữ và giải thích chi tiết.",
                "Đáp án đã điền vào bài.",
                "Câu dẫn chứng được tô cùng màu với số câu hỏi.",
            ):
                continue

            mg = Q_GROUP_RE.match(txt)
            if mg:
                s, e = int(mg.group(1)), int(mg.group(2))
                cur_group = (s, e)
                g_bilingual_lines.setdefault(cur_group, [])
                in_passage_box = True
                cur_q = None
                continue

            m_badge = re.match(r"^(1\d{2}|200)$", txt)
            m_pref = re.match(r"^(1\d{2}|200)\s+(.*)$", txt)
            qc = None
            if (m_badge or m_pref) and l["x0"] < 72:
                cand = int((m_badge or m_pref).group(1))
                if cur_part == 5 and 101 <= cand <= 130:
                    qc = cand
                elif cur_part == 6 and 131 <= cand <= 146:
                    if m_badge or (m_pref and m_pref.group(2).startswith("(A)")):
                        qc = cand
                elif cur_part == 7 and 147 <= cand <= 200:
                    # In Part 7 DA, real question cards always use standalone badge at x0 < 60
                    # (inline evidence numbers inside passages like "197 Date:" start at x0 >= 61 as m_pref)
                    if m_badge and l["x0"] < 60:
                        qc = cand

            if qc is not None:
                # Steal lines on the exact same visual row (within 4.5pt above) that arrived right before badge qc
                stolen_l, stolen_r = [], []
                split_x = 260.0 if cur_part == 5 else 270.0
                if cur_q is not None and cur_q != qc:
                    stolen_l = [x for x in q_left_lines[cur_q] if x["pno"] == pno and abs(x["y0"] - l["y0"]) <= 4.5]
                    stolen_r = [x for x in q_right_lines[cur_q] if x["pno"] == pno and abs(x["y0"] - l["y0"]) <= 4.5]
                    if stolen_l:
                        q_left_lines[cur_q] = [x for x in q_left_lines[cur_q] if x not in stolen_l]
                    if stolen_r:
                        q_right_lines[cur_q] = [x for x in q_right_lines[cur_q] if x not in stolen_r]
                elif in_passage_box and cur_group:
                    # Check if a stem line (x1 < 278) or right-col Dẫn chứng (x0 >= 272) arrived 1.5pt before badge qc!
                    bl = g_bilingual_lines[cur_group]
                    keep = []
                    for x in bl:
                        if x["pno"] == pno and abs(x["y0"] - l["y0"]) <= 4.5 and (x["x1"] < 278 or x["x0"] >= 272):
                            if x["x0"] < 272:
                                stolen_l.append(x)
                            else:
                                stolen_r.append(x)
                        else:
                            keep.append(x)
                    g_bilingual_lines[cur_group] = keep
                elif cur_q is None and orphan_lines:
                    # Catch first-question (e.g. Q101) stem/explanation lines sitting ~0.5-1.5pt above badge
                    keep_orph = []
                    for x in orphan_lines:
                        if x["pno"] == pno and abs(x["y0"] - l["y0"]) <= 4.5:
                            if x["x0"] < split_x:
                                stolen_l.append(x)
                            else:
                                stolen_r.append(x)
                        else:
                            keep_orph.append(x)
                    orphan_lines = keep_orph
                in_passage_box = False
                cur_q = qc
                q_left_lines[cur_q].extend(stolen_l)
                q_right_lines[cur_q].extend(stolen_r)
                if m_pref:
                    q_left_lines[cur_q].append(l)
                continue

            if in_passage_box and cur_group is not None:
                g_bilingual_lines[cur_group].append(l)
            elif cur_q is not None:
                split_x = 260.0 if cur_part == 5 else 270.0
                if l["x0"] < split_x:
                    q_left_lines[cur_q].append(l)
                else:
                    q_right_lines[cur_q].append(l)
            else:
                orphan_lines.append(l)

    for gk, blines in g_bilingual_lines.items():
        if gk in groups:
            vi_lines = []
            for l in blines:
                vi_s = [
                    s["text"].replace("\u00a0", " ").replace("\ufffd", "-")
                    for s in l["spans"]
                    if s["color"] in VI_BLUE_COLORS or (VI_CHAR_RE.search(s["text"]) and s["color"] != 0xFFFFFF)
                ]
                joined = "".join(vi_s).strip()
                if joined:
                    vi_lines.append(joined)
            groups[gk]["passageVi"] = clean_text("\n".join(vi_lines))

    for q in range(101, 201):
        qobj = questions.setdefault(q, {
            "questionNumber": q, "partNumber": part_for_question(q),
            "questionText": "", "options": {}, "imageUrl": None,
        })
        left = sorted(q_left_lines.get(q, []), key=lambda l: (l["pno"], round(l["y0"], 1), l["x0"]))
        right = sorted(q_right_lines.get(q, []), key=lambda l: (l["pno"], round(l["y0"], 1), l["x0"]))

        if left:
            first_opt = next((i for i, l in enumerate(left) if re.search(r"\(A\)", l["text"])), len(left))
            _, stem_vi = split_en_vi_spans(left[:first_opt])
            _, opts_vi = extract_bilingual_options(left[first_opt:], 4)
            qobj["questionTextVi"] = stem_vi
            qobj["optionsVi"] = opts_vi

        if right:
            exp_lines = []
            for l in right:
                t = l["text"].strip()
                if not t or re.match(r"^[123]$", t):
                    continue
                if t in ("Xác định dạng câu hỏi", "Phân tích câu", "Chọn đáp án", "Paraphrase", "Loại trừ", "Loại"):
                    exp_lines.append(f"\n**{t}**")
                else:
                    exp_lines.append(t)
            qobj["explanationVi"] = clean_text("\n".join(exp_lines))

    doc.close()
    return vocab


def parse_single_test(year: int, test_num: int, pdf_dir: Path, out_json: Path) -> dict:
    l_de = pdf_dir / "listening_de_thi.pdf"
    l_da = pdf_dir / "listening_dap_an.pdf"
    r_de = pdf_dir / "reading_de_thi.pdf"
    r_da = pdf_dir / "reading_dap_an.pdf"

    questions: Dict[int, dict] = {}
    groups: Dict[Tuple[int, int], dict] = {}
    vocab_all: List[dict] = []

    l_answers = extract_answer_key(l_da, 1, 100) if l_da.exists() else {}
    r_answers = extract_answer_key(r_da, 101, 200) if r_da.exists() else {}
    all_answers = {**l_answers, **r_answers}

    if l_de.exists():
        lq, lg = parse_listening_de(l_de, year, test_num)
        questions.update(lq)
        groups.update(lg)
    if l_da.exists():
        vocab_all.extend(parse_listening_da(l_da, questions, groups))

    if r_de.exists():
        rq, rg = parse_reading_de(r_de, year, test_num)
        questions.update(rq)
        groups.update(rg)
    if r_da.exists():
        vocab_all.extend(parse_reading_da(r_da, questions, groups))

    final_questions = []
    for qnum in range(1, 201):
        q = questions.get(qnum, {
            "questionNumber": qnum, "partNumber": part_for_question(qnum),
            "questionText": "", "options": {}, "imageUrl": None,
        })
        q["correctAnswer"] = all_answers.get(qnum, "A")
        q.setdefault("questionTextVi", "")
        q.setdefault("optionsVi", {})
        q.setdefault("explanationVi", "")
        q.setdefault("transcriptQuestionEn", "")
        q.setdefault("transcriptOptionsEn", {})
        final_questions.append(q)

    final_groups = [groups[k] for k in sorted(groups.keys())]

    audio_dir = MEDIA_ROOT / "audio" / str(year)
    full_audio = audio_dir / f"test_{test_num:02d}_full.mp3"
    part_audios = {}
    for p in (1, 2, 3, 4):
        pa = audio_dir / f"test_{test_num:02d}_part{p}.mp3"
        if pa.exists():
            part_audios[str(p)] = f"/media/audio/{year}/test_{test_num:02d}_part{p}.mp3"

    payload = {
        "year": year,
        "testNumber": test_num,
        "slug": f"toeic-{year}-test-{test_num:02d}",
        "title": f"ETS TOEIC {year} - Test {test_num:02d}",
        "audioFullUrl": f"/media/audio/{year}/test_{test_num:02d}_full.mp3" if full_audio.exists() else None,
        "audioPartUrls": part_audios,
        "hasAudio": full_audio.exists() or len(part_audios) > 0,
        "totalQuestions": len(final_questions),
        "answerCount": len(all_answers),
        "groups": final_groups,
        "questions": final_questions,
        "vocabulary": vocab_all,
    }
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return payload


def _worker(args_tuple):
    yr, tn, tdir, out = args_tuple
    t0 = time.time()
    res = parse_single_test(yr, tn, tdir, out)
    dt = time.time() - t0
    imgs = sum(1 for q in res["questions"] if q.get("imageUrl")) + sum(1 for g in res["groups"] if g.get("imageUrl"))
    return (yr, tn, res["answerCount"], len(res["groups"]), len(res["vocabulary"]), imgs, res["hasAudio"], dt)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample-dir", type=str)
    parser.add_argument("--year", type=int)
    parser.add_argument("--workers", type=int, default=max(1, min(6, (os.cpu_count() or 4))))
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if args.sample_dir:
        t0 = time.time()
        res = parse_single_test(2027, 1, Path(args.sample_dir), PARSED_ROOT / "sample_test.json")
        dt = time.time() - t0
        imgs = sum(1 for q in res["questions"] if q.get("imageUrl")) + sum(1 for g in res["groups"] if g.get("imageUrl"))
        print(
            f"SAMPLE PARSED in {dt:.2f}s: answers={res['answerCount']}/200, "
            f"groups={len(res['groups'])}, vocab={len(res['vocabulary'])}, imgs={imgs}"
        )
        return

    tests_found = []
    for ydir in sorted(PDF_ROOT.iterdir()):
        if not ydir.is_dir() or not ydir.name.isdigit():
            continue
        yr = int(ydir.name)
        if args.year and yr != args.year:
            continue
        for tdir in sorted(ydir.iterdir()):
            m = re.match(r"test_(\d{2})$", tdir.name)
            if m and tdir.is_dir():
                tn = int(m.group(1))
                out = PARSED_ROOT / str(yr) / f"test_{tn:02d}.json"
                if args.force or not out.exists():
                    tests_found.append((yr, tn, tdir, out))

    print(f"Parsing {len(tests_found)} tests with {args.workers} workers...", flush=True)
    ok = 0
    with concurrent.futures.ProcessPoolExecutor(max_workers=args.workers) as ex:
        for fut in concurrent.futures.as_completed([ex.submit(_worker, t) for t in tests_found]):
            try:
                yr, tn, ans, grps, voc, imgs, aud, dt = fut.result()
                ok += 1
                print(
                    f"  [{ok}/{len(tests_found)}] TOEIC {yr} Test {tn:02d} ({dt:.1f}s): "
                    f"ans={ans}/200, groups={grps}, vocab={voc}, imgs={imgs}, audio={aud}",
                    flush=True,
                )
            except Exception as exc:
                print(f"  ERROR: {exc}", flush=True)
    print(f"DONE parsing {ok}/{len(tests_found)} tests.", flush=True)


if __name__ == "__main__":
    main()
