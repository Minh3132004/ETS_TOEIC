"""
Resumable, rate-limit-aware Google Drive downloader for ETS TOEIC 2019-2027.
Uses the authenticated `gdrive` CLI to build a manifest of all folders/files,
then downloads all PDFs (De thi / Dap an) into data/raw/pdfs/ and all MP3s
into data/media/audio/.
"""
import argparse
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT_FOLDER_ID = "18-tIDcghj1T3Vl9GzMUTdwAANjgsPCjC"  # TOEIC 2019-2027 (owned)
REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
RAW_DIR = DATA_DIR / "raw"
PDF_DIR = RAW_DIR / "pdfs"
MEDIA_AUDIO_DIR = DATA_DIR / "media" / "audio"
MANIFEST_PATH = RAW_DIR / "drive_manifest.json"


def run_gdrive(args, retries=8):
    delay = 3.0
    for attempt in range(1, retries + 1):
        proc = subprocess.run(
            ["gdrive", *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if proc.returncode == 0:
            return proc.stdout
        err = (proc.stderr or "") + (proc.stdout or "")
        if "rateLimitExceeded" in err or "Quota exceeded" in err or "429" in err or "503" in err:
            wait = min(delay * (1.7 ** (attempt - 1)), 45.0)
            print(f"  [rate-limit] attempt {attempt}/{retries}, sleeping {wait:.1f}s...", flush=True)
            time.sleep(wait)
            continue
        if attempt < retries:
            time.sleep(2.0)
            continue
        raise RuntimeError(f"gdrive {' '.join(args)} failed: {err[:400]}")
    raise RuntimeError(f"gdrive {' '.join(args)} exhausted retries")


def ls_folder(folder_id):
    out = run_gdrive(["readonly", "ls", folder_id, "--json"])
    if not out.strip():
        return []
    return json.loads(out)


def crawl_manifest():
    if MANIFEST_PATH.exists():
        data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        if data.get("complete"):
            print(f"Loaded complete manifest: {len(data['files'])} files", flush=True)
            return data

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    files = []
    queue = [(ROOT_FOLDER_ID, "")]
    visited = set()

    while queue:
        fid, rel_path = queue.pop(0)
        if fid in visited:
            continue
        visited.add(fid)
        print(f"Listing {rel_path or 'TOEIC 2019-2027'} ({fid})...", flush=True)
        items = ls_folder(fid)
        for item in items:
            name = item["name"]
            mime = item.get("mimeType", "")
            child_path = f"{rel_path}/{name}" if rel_path else name
            if mime == "application/vnd.google-apps.folder":
                queue.append((item["id"], child_path))
            else:
                files.append({
                    "id": item["id"],
                    "name": name,
                    "path": child_path,
                    "mimeType": mime,
                    "size": int(item.get("size", 0) or 0),
                })
        # Checkpoint every folder
        MANIFEST_PATH.write_text(
            json.dumps({"rootId": ROOT_FOLDER_ID, "complete": False, "files": files}, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        time.sleep(0.15)

    manifest = {"rootId": ROOT_FOLDER_ID, "complete": True, "files": files}
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Manifest complete: {len(files)} files indexed.", flush=True)
    return manifest


def target_path_for(entry):
    rel = entry["path"]
    name = entry["name"]
    # Standard test PDFs: TOEIC YYYY/(Listening|Reading)/(De thi|Dap an)/TOEIC YYYY - Test NN - ...pdf
    m_pdf = re.match(
        r"^TOEIC (\d{4})/(Listening|Reading)/(De thi|Dap an)/TOEIC \1 - Test (\d{2}) - \2 - \3\.pdf$",
        rel,
        re.IGNORECASE,
    )
    if m_pdf:
        year, skill, kind, test_num = m_pdf.groups()
        slug_kind = "de_thi" if kind.lower() == "de thi" else "dap_an"
        return PDF_DIR / year / f"test_{test_num}" / f"{skill.lower()}_{slug_kind}.pdf"

    # Full listening audio: TOEIC YYYY/Listening/Audio/TOEIC YYYY - Test NN - Listening - Audio.mp3
    m_aud = re.match(
        r"^TOEIC (\d{4})/Listening/Audio/TOEIC \1 - Test (\d{2}) - Listening - Audio\.mp3$",
        rel,
        re.IGNORECASE,
    )
    if m_aud:
        year, test_num = m_aud.groups()
        return MEDIA_AUDIO_DIR / year / f"test_{test_num}_full.mp3"

    # Per-part listening audio (2026): TOEIC 2026/Audio theo part/Test_NN/Test_NN-PartP.mp3
    m_part_aud = re.match(
        r"^TOEIC (\d{4})/Audio theo part/Test_(\d{2})/Test_\2-Part(\d)\.mp3$",
        rel,
        re.IGNORECASE,
    )
    if m_part_aud:
        year, test_num, part_num = m_part_aud.groups()
        return MEDIA_AUDIO_DIR / year / f"test_{test_num}_part{part_num}.mp3"

    return None


def download_one(task):
    entry, dest = task
    expected_size = entry["size"]
    if dest.exists() and (expected_size == 0 or dest.stat().st_size == expected_size):
        return ("skipped", str(dest))
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    run_gdrive(["readonly", "download", entry["id"], "--out", str(tmp)])
    if tmp.exists():
        if dest.exists():
            dest.unlink()
        tmp.rename(dest)
    return ("downloaded", str(dest))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=["all", "manifest", "pdfs", "audio"], default="all")
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()

    manifest = crawl_manifest()
    if args.only == "manifest":
        return

    tasks = []
    for entry in manifest["files"]:
        dest = target_path_for(entry)
        if not dest:
            continue
        is_pdf = dest.suffix.lower() == ".pdf"
        is_audio = dest.suffix.lower() == ".mp3"
        if args.only == "pdfs" and not is_pdf:
            continue
        if args.only == "audio" and not is_audio:
            continue
        tasks.append((entry, dest))

    # Download PDFs first, then full audio, then per-part audio
    tasks.sort(key=lambda t: (0 if t[1].suffix == ".pdf" else (1 if "_full.mp3" in t[1].name else 2), str(t[1])))
    total = len(tasks)
    print(f"Queued {total} files (only={args.only}, workers={args.workers})", flush=True)

    done = 0
    downloaded = 0
    skipped = 0
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(download_one, t): t for t in tasks}
        for fut in concurrent.futures.as_completed(futs):
            entry, dest = futs[fut]
            done += 1
            try:
                status, _ = fut.result()
                if status == "downloaded":
                    downloaded += 1
                else:
                    skipped += 1
                if done % 10 == 0 or done == total:
                    print(f"Progress: {done}/{total} (downloaded={downloaded}, skipped={skipped}, failed={len(failed)})", flush=True)
            except Exception as exc:
                failed.append((entry["path"], str(exc)))
                print(f"FAILED {entry['path']}: {exc}", flush=True)

    print(f"FINISHED: total={total}, downloaded={downloaded}, skipped={skipped}, failed={len(failed)}", flush=True)
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
