"""
Stage 3 Pipeline:
  Applies all data upgrades idempotently to the VPS PostgreSQL database (ets_toeic):
    1. Patches all 229 missing 2023 Part 2 English questions (transcript_question_en)
       from Nghe chep 2023 Dap an PDFs (achieving 250/250 = 100%)
    2. Patches the 3 truncated Part 7 Vietnamese translations (2022 T10, 2024 T04, 2027 T04)
    3. Sets audio_full_url, audio_part_urls (Parts 1-4), has_audio=TRUE, has_question_audio=TRUE
       for all 85/85 tests
    4. Sets questions.audio_url (Part 1-2: 2,635 rows) and question_groups.audio_url (Part 3-4: 1,955 rows)
    5. Bulk-imports all ~30,000+ dictation_segments across all 85 tests and sets
       exam_tests.has_dictation=TRUE, dictation_segment_count=...

Generates a compressed SQL payload, transfers it via SFTP to VPS, and executes it
atomically inside the ets-toeic-postgres container!
"""
import argparse
import gzip
import json
import os
import sys
from pathlib import Path

import paramiko

REPO_ROOT = Path(__file__).resolve().parent.parent
PARSED_DICT_DIR = REPO_ROOT / "data" / "raw" / "dictation_parsed"
FIXES_DIR = REPO_ROOT / "data" / "raw" / "fixes"

PART3_GROUPS = [(q, q + 2) for q in range(32, 70, 3)]
PART4_GROUPS = [(q, q + 2) for q in range(71, 100, 3)]
ALL_GROUPS = PART3_GROUPS + PART4_GROUPS


def sql_str(s: str | None) -> str:
    if s is None:
        return "NULL"
    return "'" + s.replace("'", "''") + "'"


def build_sql(mode: str, audio_years: set[int] | None) -> str:
    out = ["BEGIN;"]

    if mode in ("all", "dictation-and-fixes"):
        out.append("")
        out.append("-- 1. Patch 2023 Part 2 missing transcript_question_en (all 250 stems)")
        p2_path = FIXES_DIR / "2023_part2_questions.json"
        if p2_path.exists():
            p2 = json.loads(p2_path.read_text(encoding="utf-8"))
            for key, text_en in sorted(p2.items()):
                tn_s, qn_s = key.split(":")
                tn, qn = int(tn_s), int(qn_s)
                out.append(
                    f"UPDATE questions q SET transcript_question_en = {sql_str(text_en)} "
                    f"FROM exam_tests et WHERE q.test_id = et.id AND et.year = 2023 AND et.test_number = {tn} "
                    f"AND q.question_number = {qn} AND COALESCE(TRIM(q.transcript_question_en), '') = '';"
                )

        out.append("")
        out.append("-- 2. Patch 3 truncated Part 7 Vietnamese translations")
        p7_path = FIXES_DIR / "part7_passage_vi_fixes.json"
        if p7_path.exists():
            for fx in json.loads(p7_path.read_text(encoding="utf-8")):
                if fx.get("passageVi") and len(fx["passageVi"]) > 30:
                    out.append(
                        f"UPDATE question_groups qg SET passage_vi = {sql_str(fx['passageVi'])} "
                        f"FROM exam_tests et WHERE qg.test_id = et.id "
                        f"AND et.year = {int(fx['year'])} AND et.test_number = {int(fx['testNumber'])} "
                        f"AND qg.question_start = {int(fx['questionStart'])} AND qg.question_end = {int(fx['questionEnd'])};"
                    )

    dict_files = sorted(PARSED_DICT_DIR.rglob("test_*.json"))
    if not dict_files:
        raise RuntimeError(f"No parsed dictation JSONs found in {PARSED_DICT_DIR}")

    for df in dict_files:
        d = json.loads(df.read_text(encoding="utf-8"))
        yr = int(d["year"])
        tn = int(d["testNumber"])
        segs = d.get("segments", [])

        if mode in ("all", "audio") and (audio_years is None or yr in audio_years):
            full_url = f"/media/audio/{yr}/test_{tn:02d}_full.mp3"
            part_urls = {
                str(p): f"/media/audio/{yr}/test_{tn:02d}_part{p}.mp3"
                for p in (1, 2, 3, 4)
            }
            out.append(
                f"UPDATE exam_tests SET "
                f"audio_full_url = {sql_str(full_url)}, "
                f"audio_part_urls = {sql_str(json.dumps(part_urls))}::jsonb, "
                f"has_audio = TRUE, "
                f"has_question_audio = TRUE, "
                f"updated_at = NOW() "
                f"WHERE year = {yr} AND test_number = {tn};"
            )

            for qn in range(1, 32):
                q_url = f"/media/audio/{yr}/test_{tn:02d}/q/q{qn:02d}.mp3"
                out.append(
                    f"UPDATE questions q SET audio_url = {sql_str(q_url)} "
                    f"FROM exam_tests et WHERE q.test_id = et.id AND et.year = {yr} AND et.test_number = {tn} AND q.question_number = {qn};"
                )

            for qs, qe in ALL_GROUPS:
                g_url = f"/media/audio/{yr}/test_{tn:02d}/q/q{qs:02d}_{qe:02d}.mp3"
                out.append(
                    f"UPDATE question_groups qg SET audio_url = {sql_str(g_url)} "
                    f"FROM exam_tests et WHERE qg.test_id = et.id AND et.year = {yr} AND et.test_number = {tn} "
                    f"AND qg.question_start = {qs} AND qg.question_end = {qe};"
                )

        if mode in ("all", "dictation-and-fixes") and segs:
            out.append(
                f"UPDATE exam_tests SET has_dictation = TRUE, dictation_segment_count = {len(segs)}, updated_at = NOW() "
                f"WHERE year = {yr} AND test_number = {tn};"
            )
            chunk_size = 80
            for i in range(0, len(segs), chunk_size):
                chunk = segs[i : i + chunk_size]
                vals = []
                for s in chunk:
                    vals.append(
                        f"((SELECT id FROM exam_tests WHERE year={yr} AND test_number={tn}), "
                        f"{int(s['partNumber'])}, {int(s['questionStart'])}, {int(s['questionEnd'])}, "
                        f"{int(s['segmentIndex'])}, {sql_str(s.get('label'))}, "
                        f"{sql_str(s['textEn'])}, {sql_str(s.get('textVi') or '')}, "
                        f"{sql_str(json.dumps(s.get('blanks') or [], ensure_ascii=False))}::jsonb, "
                        f"{sql_str(json.dumps(s.get('vocab') or [], ensure_ascii=False))}::jsonb, "
                        f"{sql_str(s.get('audioUrl'))})"
                    )
                out.append(
                    "INSERT INTO dictation_segments "
                    "(test_id, part_number, question_start, question_end, segment_index, label, text_en, text_vi, blanks_json, vocab_json, audio_url) VALUES\n"
                    + ",\n".join(vals)
                    + "\nON CONFLICT (test_id, part_number, question_start, segment_index) DO UPDATE SET "
                    "label = EXCLUDED.label, text_en = EXCLUDED.text_en, text_vi = EXCLUDED.text_vi, "
                    "blanks_json = EXCLUDED.blanks_json, vocab_json = EXCLUDED.vocab_json, audio_url = EXCLUDED.audio_url;"
                )

    out.append("COMMIT;")
    return "\n".join(out) + "\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["all", "dictation-and-fixes", "audio"], default="all")
    parser.add_argument("--years", type=str, default="", help="Comma-separated years for audio mode (empty = all)")
    args = parser.parse_args()

    vps_pass = os.environ.get("VPS_PASS", "")
    if not vps_pass:
        raise RuntimeError("VPS_PASS environment variable is required")

    audio_years = {int(y.strip()) for y in args.years.split(",") if y.strip()} if args.years else None

    print(f"Building atomic PostgreSQL upgrade payload (mode={args.mode}, years={audio_years or 'ALL'})...", flush=True)
    sql_text = build_sql(args.mode, audio_years)
    gz_path = REPO_ROOT / "data" / "raw" / "vps_upgrade.sql.gz"
    with gzip.open(gz_path, "wb") as f:
        f.write(sql_text.encode("utf-8"))
    print(f"SQL payload size: {len(sql_text)/1e6:.2f} MB raw -> {gz_path.stat().st_size/1e6:.2f} MB gzipped", flush=True)

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect("180.93.113.222", port=22, username="root", password=vps_pass, timeout=15, look_for_keys=False, allow_agent=False)
    try:
        sftp = client.open_sftp()
        remote_gz = "/tmp/ets_toeic_upgrade.sql.gz"
        print(f"Uploading {gz_path.name} to VPS...", flush=True)
        sftp.put(str(gz_path), remote_gz)
        sftp.close()

        print("Executing SQL upgrade inside ets-toeic-postgres...", flush=True)
        cmd = (
            "gunzip -c /tmp/ets_toeic_upgrade.sql.gz | "
            "docker exec -i ets-toeic-postgres psql -v ON_ERROR_STOP=1 -U ets_toeic_user -d ets_toeic >/tmp/ets_upgrade.log 2>&1; "
            "RC=$?; rm -f /tmp/ets_toeic_upgrade.sql.gz; "
            "echo \"PSQL_EXIT=$RC\"; tail -n 25 /tmp/ets_upgrade.log; rm -f /tmp/ets_upgrade.log"
        )
        _, stdout, stderr = client.exec_command(cmd, timeout=300)
        print(stdout.read().decode("utf-8", errors="replace"), flush=True)
        err = stderr.read().decode("utf-8", errors="replace")
        if err.strip():
            print("STDERR:", err, flush=True)
    finally:
        client.close()


if __name__ == "__main__":
    main()
