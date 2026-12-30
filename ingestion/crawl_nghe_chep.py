"""
Resumable, rate-limit-aware crawler for the 'Nghe chép TOEIC' Google Drive folder.
Builds data/raw/nghe_chep_manifest.json indexing:
  - 1. Sach PDF / 3. Dap an (85 PDFs)
  - 2. Audio nghe chép (85 Test XX.zip files)
  - 3. Audio 100 câu riêng lẻ (t1..t10 per-question/group MP3 tracks)
"""
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT_ID = "14-WJHQPVxqgqY8pfFwhOGj_w8YEK_cd3"
REPO_ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = REPO_ROOT / "data" / "raw" / "nghe_chep_manifest.json"
GDRIVE_BIN = shutil.which("gdrive") or "gdrive"


def gdrive_ls(folder_id: str, retries: int = 10) -> list[dict]:
    delay = 8.0
    for attempt in range(1, retries + 1):
        proc = subprocess.run(
            [GDRIVE_BIN, "readonly", "ls", folder_id, "--max", "200", "--json"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if proc.returncode == 0:
            raw = proc.stdout.strip()
            if not raw:
                return []
            data = json.loads(raw)
            return data if isinstance(data, list) else [data]
        err = (proc.stderr or "") + (proc.stdout or "")
        if "rateLimitExceeded" in err or "Quota exceeded" in err or "429" in err or "503" in err:
            wait = min(delay * (1.35 ** (attempt - 1)), 45.0)
            print(f"  [rate-limit] folder={folder_id} attempt {attempt}/{retries}, sleep {wait:.1f}s...", flush=True)
            time.sleep(wait)
            continue
        if attempt < retries:
            time.sleep(3.0)
            continue
        raise RuntimeError(f"gdrive ls {folder_id} failed: {err[:400]}")
    raise RuntimeError(f"gdrive ls {folder_id} exhausted retries")


def load_manifest() -> dict:
    if MANIFEST_PATH.exists():
        return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    return {"rootId": ROOT_ID, "complete": False, "years": {}}


def save_manifest(data: dict) -> None:
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")


def parse_test_num(name: str) -> int | None:
    m = re.search(r"(?:test\s*|t)(\d{1,2})\b", name, re.IGNORECASE)
    return int(m.group(1)) if m else None


def main():
    manifest = load_manifest()
    if manifest.get("complete") and "--force" not in sys.argv:
        print("Manifest already complete. Use --force to re-crawl.")
        return

    print("Listing top-level year folders in Nghe chép TOEIC...", flush=True)
    year_items = gdrive_ls(ROOT_ID)
    for y_item in sorted(year_items, key=lambda x: x["name"]):
        if y_item.get("mimeType") != "application/vnd.google-apps.folder":
            continue
        yr = y_item["name"].strip()
        if not re.fullmatch(r"20\d{2}", yr):
            continue

        y_entry = manifest["years"].setdefault(
            yr,
            {
                "folderId": y_item["id"],
                "dapanPdfs": {},
                "dictationZips": {},
                "questionAudio": {},
                "done": False,
            },
        )
        if y_entry.get("done"):
            print(f"Skipping completed year {yr}", flush=True)
            continue

        print(f"\n=== Crawling year {yr} ({y_item['id']}) ===", flush=True)
        subs = gdrive_ls(y_item["id"])
        time.sleep(0.35)

        pdf_root = next((s for s in subs if s["name"].startswith("1.")), None)
        zip_root = next((s for s in subs if s["name"].startswith("2.")), None)
        q_root = next((s for s in subs if s["name"].startswith("3.")), None)

        # 1. Sach PDF -> 3. Dap an
        if pdf_root and not y_entry["dapanPdfs"]:
            pdf_subs = gdrive_ls(pdf_root["id"])
            time.sleep(0.35)
            dapan_dir = next((s for s in pdf_subs if s["name"].startswith("3.")), None)
            if dapan_dir:
                files = gdrive_ls(dapan_dir["id"])
                time.sleep(0.35)
                for f in files:
                    tn = parse_test_num(f["name"])
                    if tn is not None and f["name"].lower().endswith(".pdf"):
                        y_entry["dapanPdfs"][str(tn)] = {
                            "id": f["id"],
                            "name": f["name"],
                            "size": int(f.get("size", 0) or 0),
                        }
                print(f"  1. Dap an PDFs: {len(y_entry['dapanPdfs'])} tests", flush=True)
                save_manifest(manifest)

        # 2. Audio nghe chep (ZIPs)
        if zip_root and not y_entry["dictationZips"]:
            zips = gdrive_ls(zip_root["id"])
            time.sleep(0.35)
            for f in zips:
                tn = parse_test_num(f["name"])
                if tn is not None and f["name"].lower().endswith(".zip"):
                    y_entry["dictationZips"][str(tn)] = {
                        "id": f["id"],
                        "name": f["name"],
                        "size": int(f.get("size", 0) or 0),
                    }
            print(f"  2. Dictation ZIPs: {len(y_entry['dictationZips'])} tests", flush=True)
            save_manifest(manifest)

        # 3. Audio 100 cau rieng le (t1..t10)
        if q_root:
            t_folders = gdrive_ls(q_root["id"])
            time.sleep(0.35)
            for tf in sorted(t_folders, key=lambda x: parse_test_num(x["name"]) or 99):
                if tf.get("mimeType") != "application/vnd.google-apps.folder":
                    continue
                tn = parse_test_num(tf["name"])
                if tn is None:
                    continue
                key = str(tn)
                if key in y_entry["questionAudio"]:
                    continue
                tracks = gdrive_ls(tf["id"])
                time.sleep(0.35)
                mp3s = [
                    {"id": m["id"], "name": m["name"], "size": int(m.get("size", 0) or 0)}
                    for m in tracks
                    if m["name"].lower().endswith(".mp3")
                ]
                y_entry["questionAudio"][key] = {
                    "folderId": tf["id"],
                    "count": len(mp3s),
                    "files": mp3s,
                }
                print(f"  3. {yr} t{tn}: {len(mp3s)} mp3s", flush=True)
                save_manifest(manifest)

        y_entry["done"] = True
        save_manifest(manifest)

    manifest["complete"] = True
    save_manifest(manifest)

    # Summary
    print("\n=== MANIFEST SUMMARY ===")
    for yr in sorted(manifest["years"]):
        ye = manifest["years"][yr]
        q_full = sum(1 for v in ye["questionAudio"].values() if v["count"] >= 54)
        print(
            f"  {yr}: dapanPDF={len(ye['dapanPdfs'])}, zips={len(ye['dictationZips'])}, qAudio54={q_full}/{len(ye['questionAudio'])}"
        )


if __name__ == "__main__":
    main()
