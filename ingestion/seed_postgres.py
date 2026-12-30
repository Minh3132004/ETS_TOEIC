"""
Idempotent PostgreSQL bulk loader for parsed ETS TOEIC 2019-2027 JSON files.
Reads database connection ONLY from environment variables (or .env file):
  POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD
NEVER hardcodes database credentials or hardware paths.
"""
import argparse
import json
import os
import sys
from pathlib import Path

import psycopg2
from psycopg2.extras import Json, execute_values

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:
    pass

REPO_ROOT = Path(__file__).resolve().parent.parent
PARSED_ROOT = REPO_ROOT / "data" / "raw" / "parsed"
SHARED_CONSTANTS = REPO_ROOT / "shared" / "config" / "app-constants.json"


def get_conn():
    host = os.environ.get("POSTGRES_HOST", "localhost")
    port = int(os.environ.get("POSTGRES_PORT", "5432"))
    db = os.environ.get("POSTGRES_DB", "ets_toeic")
    user = os.environ.get("POSTGRES_USER", "ets_toeic_user")
    password = os.environ.get("POSTGRES_PASSWORD", "")
    if not password:
        raise RuntimeError("POSTGRES_PASSWORD environment variable is required")
    return psycopg2.connect(host=host, port=port, dbname=db, user=user, password=password)


def ensure_collections(cur):
    years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027]
    if SHARED_CONSTANTS.exists():
        cfg = json.loads(SHARED_CONSTANTS.read_text(encoding="utf-8"))
        years = cfg.get("years", years)
    col_map = {}
    for idx, yr in enumerate(sorted(years, reverse=True)):
        cur.execute(
            """
            INSERT INTO test_collections (year, title, description, display_order)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (year) DO UPDATE SET
                title = EXCLUDED.title,
                display_order = EXCLUDED.display_order
            RETURNING id
            """,
            (
                yr,
                f"ETS TOEIC {yr}",
                f"Bộ đề thi thử chuẩn ETS TOEIC năm {yr} kèm đáp án chi tiết, dịch song ngữ và từ vựng trọng tâm.",
                idx,
            ),
        )
        col_map[yr] = cur.fetchone()[0]
    return col_map


def upsert_test(cur, col_map, payload: dict):
    yr = int(payload["year"])
    tn = int(payload["testNumber"])
    if yr not in col_map:
        cur.execute(
            "INSERT INTO test_collections (year, title, display_order) VALUES (%s, %s, %s) ON CONFLICT (year) DO UPDATE SET title=EXCLUDED.title RETURNING id",
            (yr, f"ETS TOEIC {yr}", 99),
        )
        col_map[yr] = cur.fetchone()[0]

    cur.execute(
        """
        INSERT INTO exam_tests (collection_id, year, test_number, slug, title, audio_full_url, audio_part_urls, has_audio, total_questions, duration_minutes, published)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 120, TRUE)
        ON CONFLICT (slug) DO UPDATE SET
            title = EXCLUDED.title,
            audio_full_url = COALESCE(EXCLUDED.audio_full_url, exam_tests.audio_full_url),
            audio_part_urls = CASE
                WHEN jsonb_typeof(EXCLUDED.audio_part_urls) = 'object' AND EXCLUDED.audio_part_urls <> '{}'::jsonb
                THEN EXCLUDED.audio_part_urls
                ELSE exam_tests.audio_part_urls
            END,
            has_audio = EXCLUDED.has_audio OR exam_tests.has_audio,
            total_questions = EXCLUDED.total_questions,
            updated_at = NOW()
        RETURNING id
        """,
        (
            col_map[yr],
            yr,
            tn,
            payload["slug"],
            payload["title"],
            payload.get("audioFullUrl"),
            Json(payload.get("audioPartUrls") or {}),
            bool(payload.get("hasAudio")),
            int(payload.get("totalQuestions", 200)),
        ),
    )
    test_id = cur.fetchone()[0]

    # Upsert question_groups and collect group_id map
    group_id_by_range = {}
    for g in payload.get("groups", []):
        qs, qe = int(g["questionStart"]), int(g["questionEnd"])
        cur.execute(
            """
            INSERT INTO question_groups (test_id, part_number, question_start, question_end, instruction, passage_en, passage_vi, image_url)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (test_id, question_start, question_end) DO UPDATE SET
                part_number = EXCLUDED.part_number,
                instruction = EXCLUDED.instruction,
                passage_en = EXCLUDED.passage_en,
                passage_vi = EXCLUDED.passage_vi,
                image_url = COALESCE(EXCLUDED.image_url, question_groups.image_url)
            RETURNING id
            """,
            (
                test_id,
                int(g["partNumber"]),
                qs,
                qe,
                g.get("instruction") or "",
                g.get("passageEn") or "",
                g.get("passageVi") or "",
                g.get("imageUrl"),
            ),
        )
        gid = cur.fetchone()[0]
        for qn in range(qs, qe + 1):
            group_id_by_range[qn] = gid

    # Upsert all 200 questions in bulk
    q_rows = []
    for q in payload.get("questions", []):
        qn = int(q["questionNumber"])
        ans = (q.get("correctAnswer") or "A").strip()[:1].upper()
        if ans not in ("A", "B", "C", "D"):
            ans = "A"
        q_rows.append((
            test_id,
            group_id_by_range.get(qn),
            qn,
            int(q["partNumber"]),
            q.get("questionText") or "",
            q.get("questionTextVi") or "",
            q.get("transcriptQuestionEn") or "",
            Json(q.get("options") or {}),
            Json(q.get("transcriptOptionsEn") or {}),
            Json(q.get("optionsVi") or {}),
            ans,
            q.get("explanationVi") or "",
            q.get("imageUrl"),
        ))

    execute_values(
        cur,
        """
        INSERT INTO questions (
            test_id, group_id, question_number, part_number,
            question_text, question_text_vi, transcript_question_en,
            options_json, transcript_options_en, options_vi_json,
            correct_answer, explanation_vi, image_url
        ) VALUES %s
        ON CONFLICT (test_id, question_number) DO UPDATE SET
            group_id = EXCLUDED.group_id,
            part_number = EXCLUDED.part_number,
            question_text = EXCLUDED.question_text,
            question_text_vi = EXCLUDED.question_text_vi,
            transcript_question_en = EXCLUDED.transcript_question_en,
            options_json = EXCLUDED.options_json,
            transcript_options_en = EXCLUDED.transcript_options_en,
            options_vi_json = EXCLUDED.options_vi_json,
            correct_answer = EXCLUDED.correct_answer,
            explanation_vi = EXCLUDED.explanation_vi,
            image_url = COALESCE(EXCLUDED.image_url, questions.image_url)
        """,
        q_rows,
        page_size=200,
    )

    # Replace vocab_entries for this test cleanly
    cur.execute("DELETE FROM vocab_entries WHERE test_id = %s", (test_id,))
    v_rows = []
    seen = set()
    for v in payload.get("vocabulary", []):
        w = (v.get("word") or "").strip()[:200]
        if not w:
            continue
        key = (w.lower(), v.get("questionNumber"))
        if key in seen:
            continue
        seen.add(key)
        v_rows.append((
            test_id,
            int(v.get("partNumber") or 1),
            v.get("questionNumber"),
            w,
            (v.get("partOfSpeech") or "")[:80],
            (v.get("cefrLevel") or "")[:12],
            (v.get("ipaUs") or "")[:150],
            (v.get("ipaUk") or "")[:150],
            v.get("meaningVi") or "",
            v.get("exampleEn") or "",
            v.get("exampleVi") or "",
            v.get("collocations") or "",
            v.get("synonyms") or "",
            v.get("antonyms") or "",
            v.get("wordFamily") or "",
            v.get("toeicTip") or "",
        ))

    if v_rows:
        execute_values(
            cur,
            """
            INSERT INTO vocab_entries (
                test_id, part_number, question_number, word, part_of_speech,
                cefr_level, ipa_us, ipa_uk, meaning_vi, example_en, example_vi,
                collocations, synonyms, antonyms, word_family, toeic_tip
            ) VALUES %s
            """,
            v_rows,
            page_size=250,
        )
    return len(q_rows), len(v_rows)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--parsed-dir", type=str, default=str(PARSED_ROOT))
    args = parser.parse_args()

    pdir = Path(args.parsed_dir)
    json_files = sorted(p for p in pdir.rglob("test_*.json") if p.is_file())
    if not json_files:
        print(f"No parsed test_*.json files found in {pdir}")
        sys.exit(1)

    print(f"Seeding {len(json_files)} tests into PostgreSQL...", flush=True)
    conn = get_conn()
    try:
        with conn.cursor() as cur:
            col_map = ensure_collections(cur)
            total_q = 0
            total_v = 0
            for idx, jf in enumerate(json_files, 1):
                payload = json.loads(jf.read_text(encoding="utf-8"))
                qc, vc = upsert_test(cur, col_map, payload)
                total_q += qc
                total_v += vc
                conn.commit()
                if idx % 10 == 0 or idx == len(json_files):
                    print(f"  Seeded {idx}/{len(json_files)} tests (total_q={total_q}, total_vocab={total_v})", flush=True)
        print(f"SEED COMPLETE: {len(json_files)} tests, {total_q} questions, {total_v} vocab entries.", flush=True)
    finally:
        conn.close()


if __name__ == "__main__":
    main()
