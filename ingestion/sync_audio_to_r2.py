"""
Stage 2 Pipeline:
  Builds and uploads ALL exam audio tiers for ALL 85 ETS TOEIC tests (2019-2027)
  to Cloudflare R2 at studio-grade 56 kbps mono 24 kHz:
    1. Per-question / per-group tracks (85 x 54 = 4,590 files):
       audio/{year}/test_{NN}/q/q01.mp3 .. q31.mp3, q32_34.mp3 .. q98_100.mp3
       - Uses authentic studio tracks from '3. Audio 100 cau rieng le' (3,640 files)
       - For the remaining 950 tracks (2024 t1, 2025 t1-10, 2026 P1-2 & t9-10),
         assembles authentic studio-actor clips from '2. Audio nghe chep' ZIPs +
         cached crisp examiner voice cues (edge-tts en-US-GuyNeural)
    2. Per-Part tracks (85 x 4 = 340 files):
       audio/{year}/test_{NN}_part{1..4}.mp3
    3. Full Listening tracks (85 files):
       audio/{year}/test_{NN}_full.mp3
       - Preserves original studio Full MP3s for the 39 existing tests (transcoded to 56k mono)
       - Instant lossless concat of part1..part4 for the 46 missing tests

100% resumable: indexes existing R2 keys upfront and skips anything already uploaded!
"""
import argparse
import asyncio
import concurrent.futures
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path

import boto3
import edge_tts
import imageio_ffmpeg
from botocore.config import Config

REPO_ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = REPO_ROOT / "data" / "raw" / "nghe_chep_manifest.json"
ZIP_DIR = REPO_ROOT / "data" / "raw" / "nghe_chep_zips"
Q_RAW_DIR = REPO_ROOT / "data" / "raw" / "q_audio_raw"
PARSED_EXAM_DIR = REPO_ROOT / "data" / "raw" / "parsed"
LOCAL_AUDIO_DIR = REPO_ROOT / "data" / "media" / "audio"
CUES_DIR = REPO_ROOT / "data" / "raw" / "audio_cues"
STAGING_DIR = REPO_ROOT / "data" / "r2_staging"

GDRIVE_BIN = shutil.which("gdrive") or "gdrive"
FFMPEG_BIN = imageio_ffmpeg.get_ffmpeg_exe()

PART3_GROUPS = [(q, q + 2) for q in range(32, 70, 3)]  # 13 groups: 32-34 .. 68-70
PART4_GROUPS = [(q, q + 2) for q in range(71, 100, 3)]  # 10 groups: 71-73 .. 98-100
ALL_GROUPS = PART3_GROUPS + PART4_GROUPS


def load_dotenv(env_path: Path):
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


def run_ffmpeg(args: list[str]):
    proc = subprocess.run(
        [FFMPEG_BIN, "-y", "-hide_banner", "-loglevel", "error", *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({' '.join(args[:8])}): {proc.stderr[:300]}")


def transcode_to_standard_mp3(src: Path, dst: Path):
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(".tmp.mp3")
    run_ffmpeg(["-i", str(src), "-ac", "1", "-ar", "24000", "-b:a", "56k", "-f", "mp3", str(tmp)])
    if dst.exists():
        dst.unlink()
    tmp.rename(dst)


def make_silence_mp3(duration_sec: float, dst: Path):
    if dst.exists() and dst.stat().st_size > 100:
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    run_ffmpeg([
        "-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono",
        "-t", f"{duration_sec:.2f}",
        "-ac", "1", "-ar", "24000", "-b:a", "56k", "-f", "mp3", str(dst),
    ])


def concat_standard_mp3s(paths: list[Path], dst: Path):
    """Concatenate already-standardized 56k mono 24kHz MP3s via ffmpeg concat demuxer."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(".tmp.mp3")
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as tf:
        for p in paths:
            escaped = str(p.resolve()).replace("\\", "/").replace("'", "'\\''")
            tf.write(f"file '{escaped}'\n")
        list_path = tf.name
    try:
        run_ffmpeg(["-f", "concat", "-safe", "0", "-i", list_path, "-c", "copy", str(tmp)])
        if dst.exists():
            dst.unlink()
        tmp.rename(dst)
    finally:
        try:
            os.unlink(list_path)
        except OSError:
            pass


async def _tts_to_mp3(text: str, dst: Path, voice: str = "en-US-GuyNeural"):
    if dst.exists() and dst.stat().st_size > 200:
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    raw_tmp = dst.with_suffix(".tts.mp3")
    for attempt in range(1, 6):
        try:
            comm = edge_tts.Communicate(text, voice=voice, rate="+0%")
            await comm.save(str(raw_tmp))
            transcode_to_standard_mp3(raw_tmp, dst)
            raw_tmp.unlink(missing_ok=True)
            return
        except Exception as exc:
            if attempt == 5:
                raise RuntimeError(f"TTS failed for {text!r}: {exc}") from exc
            await asyncio.sleep(2.0 * attempt)


async def ensure_examiner_cues():
    """Generate reusable examiner voice cues & silences once (~20s total)."""
    CUES_DIR.mkdir(parents=True, exist_ok=True)
    for sec in (0.35, 0.45, 0.70, 1.00, 1.20, 1.50, 4.50, 6.50):
        make_silence_mp3(sec, CUES_DIR / f"sil_{int(round(sec * 100)):03d}.mp3")

    jobs = []
    for i in range(1, 101):
        jobs.append((f"Number {i}.", CUES_DIR / f"num_{i:03d}.mp3"))
    for letter in ("a", "b", "c", "d"):
        jobs.append((f"{letter.upper()}.", CUES_DIR / f"opt_{letter}.mp3"))
    for qs, qe in PART3_GROUPS:
        jobs.append((
            f"Questions {qs} through {qe} refer to the following conversation.",
            CUES_DIR / f"intro_{qs:02d}_{qe:02d}.mp3",
        ))
    for qs, qe in PART4_GROUPS:
        jobs.append((
            f"Questions {qs} through {qe} refer to the following talk.",
            CUES_DIR / f"intro_{qs:02d}_{qe:02d}.mp3",
        ))

    pending = [(txt, p) for txt, p in jobs if not (p.exists() and p.stat().st_size > 200)]
    if not pending:
        return
    print(f"Generating {len(pending)} reusable examiner voice cues...", flush=True)
    sem = asyncio.Semaphore(6)

    async def _run(txt, p):
        async with sem:
            await _tts_to_mp3(txt, p)

    await asyncio.gather(*(_run(t, p) for t, p in pending))
    print("Examiner voice cues ready!", flush=True)


def gdrive_download(file_id: str, dest: Path, expected_size: int = 0, retries: int = 10) -> str:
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
            time.sleep(wait)
            continue
        if attempt < retries:
            time.sleep(2.5)
            continue
        raise RuntimeError(f"gdrive download {file_id} -> {dest} failed: {err[:250]}")
    raise RuntimeError(f"gdrive download {file_id} exhausted retries")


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


def upload_file_to_r2(s3, bucket: str, existing_keys: set[str], local_path: Path, r2_key: str) -> bool:
    if r2_key in existing_keys:
        return False
    with open(local_path, "rb") as f:
        s3.put_object(
            Bucket=bucket,
            Key=r2_key,
            Body=f,
            ContentType="audio/mpeg",
            CacheControl="public, max-age=31536000, immutable",
        )
    existing_keys.add(r2_key)
    return True


def canonical_track_key(orig_name: str) -> str | None:
    """Map Drive filename ('1.mp3', '32-34.mp3') to canonical ('q01.mp3', 'q32_34.mp3')."""
    base = orig_name.strip().lower()
    m1 = re.fullmatch(r"(\d{1,2})\.mp3", base)
    if m1:
        qn = int(m1.group(1))
        if 1 <= qn <= 31:
            return f"q{qn:02d}.mp3"
    m2 = re.fullmatch(r"(\d{2})[\-_](\d{2,3})\.mp3", base)
    if m2:
        qs, qe = int(m2.group(1)), int(m2.group(2))
        return f"q{qs:02d}_{qe:02d}.mp3"
    return None


def assemble_track_from_zip(
    year: int,
    test_num: int,
    track_name: str,
    zip_files_norm: dict[str, Path],
    question_texts: dict[int, str],
    out_path: Path,
    work_dir: Path,
):
    """Assemble one studio-style track (q01..q31 or q32_34..q98_100) from real dictation clips + cues."""
    sil_035 = CUES_DIR / "sil_035.mp3"
    sil_045 = CUES_DIR / "sil_045.mp3"
    sil_070 = CUES_DIR / "sil_070.mp3"
    sil_100 = CUES_DIR / "sil_100.mp3"
    sil_120 = CUES_DIR / "sil_120.mp3"
    sil_150 = CUES_DIR / "sil_150.mp3"
    sil_450 = CUES_DIR / "sil_450.mp3"
    sil_650 = CUES_DIR / "sil_650.mp3"

    parts: list[Path] = []

    m_single = re.fullmatch(r"q(\d{2})\.mp3", track_name)
    if m_single:
        qn = int(m_single.group(1))
        parts.extend([CUES_DIR / f"num_{qn:03d}.mp3", sil_070])
        if qn <= 6:
            # Part 1: A, B, C, D
            for letter in ("a", "b", "c", "d"):
                clip = zip_files_norm.get(f"t{test_num:02d}_p1_q{qn:02d}_{letter}.mp3")
                if clip:
                    parts.extend([CUES_DIR / f"opt_{letter}.mp3", sil_035, clip, sil_070])
            parts.append(sil_450)
        else:
            # Part 2: Question stem + A, B, C
            qclip = zip_files_norm.get(f"t{test_num:02d}_p2_q{qn:02d}_q.mp3") or zip_files_norm.get(
                f"t{test_num:02d}_p2_q{qn}_q.mp3"
            )
            if qclip:
                parts.extend([qclip, sil_120])
            for letter in ("a", "b", "c"):
                clip = zip_files_norm.get(f"t{test_num:02d}_p2_q{qn:02d}_{letter}.mp3") or zip_files_norm.get(
                    f"t{test_num:02d}_p2_q{qn}_{letter}.mp3"
                )
                if clip:
                    parts.extend([CUES_DIR / f"opt_{letter}.mp3", sil_035, clip, sil_070])
            parts.append(sil_450)
        concat_standard_mp3s(parts, out_path)
        return

    m_grp = re.fullmatch(r"q(\d{2})_(\d{2,3})\.mp3", track_name)
    if m_grp:
        qs, qe = int(m_grp.group(1)), int(m_grp.group(2))
        part_num = 3 if qs < 71 else 4
        parts.extend([CUES_DIR / f"intro_{qs:02d}_{qe:02d}.mp3", sil_100])
        prefix = f"t{test_num:02d}_p{part_num}_q{qs:02d}_"
        clips = sorted(
            (k, p) for k, p in zip_files_norm.items() if k.startswith(prefix)
        )
        for _, clip in clips:
            parts.extend([clip, sil_045])
        parts.append(sil_150)

        # Speak each of the 3 question stems from the parsed exam JSON!
        stem_jobs = []
        for qn in range(qs, qe + 1):
            qtxt = (question_texts.get(qn) or "").strip()
            stem_p = work_dir / f"stem_{year}_t{test_num:02d}_q{qn:03d}.mp3"
            if qtxt:
                stem_jobs.append((qtxt, stem_p))
            parts.extend([CUES_DIR / f"num_{qn:03d}.mp3", sil_035])
            if qtxt:
                parts.append(stem_p)
            parts.append(sil_650)

        if stem_jobs:
            async def _gen_stems():
                await asyncio.gather(*(_tts_to_mp3(t, p) for t, p in stem_jobs))
            asyncio.run(_gen_stems())

        concat_standard_mp3s(parts, out_path)
        return

    raise ValueError(f"Unknown track name: {track_name}")


def process_one_test(
    s3,
    bucket: str,
    existing_keys: set[str],
    year: int,
    test_num: int,
    year_entry: dict,
    local_zip_only: bool = False,
    keep_sample: bool = False,
):
    yr_str = str(year)
    t_slug = f"test_{test_num:02d}"
    q_dir_stage = STAGING_DIR / "audio" / yr_str / t_slug / "q"
    q_dir_stage.mkdir(parents=True, exist_ok=True)

    # All 54 canonical track names in exact exam order
    expected_tracks = [f"q{qn:02d}.mp3" for qn in range(1, 32)] + [
        f"q{qs:02d}_{qe:02d}.mp3" for qs, qe in ALL_GROUPS
    ]

    # Determine which tracks exist in Drive folder 3 (skipped when local_zip_only=True for fast zero-Drive assembly)
    q_meta = year_entry["questionAudio"].get(str(test_num), {"files": []})
    drive_by_canon = {}
    if not local_zip_only:
        for fm in q_meta.get("files", []):
            ck = canonical_track_key(fm["name"])
            if ck:
                drive_by_canon[ck] = fm

    # Check if we still need to build part1..4 or full for this test
    need_parts = [p for p in (1, 2, 3, 4) if f"audio/{yr_str}/{t_slug}_part{p}.mp3" not in existing_keys]
    need_full = f"audio/{yr_str}/{t_slug}_full.mp3" not in existing_keys
    need_q_upload = [tk for tk in expected_tracks if f"audio/{yr_str}/{t_slug}/q/{tk}" not in existing_keys]

    local_full = LOCAL_AUDIO_DIR / yr_str / f"{t_slug}_full.mp3"
    local_parts = {p: LOCAL_AUDIO_DIR / yr_str / f"{t_slug}_part{p}.mp3" for p in (1, 2, 3, 4)}
    need_concat_parts = any(not local_parts[p].exists() for p in need_parts)
    need_concat_full = need_full and not local_full.exists()

    if not need_q_upload and not need_parts and not need_full:
        print(f"  [{year} T{test_num:02d}] ALL 59 audio objects already in R2 -> skipped", flush=True)
        return

    # Which tracks must exist locally on disk (either for Q upload OR for concatenating Part/Full)
    tracks_needed_locally = set(need_q_upload)
    if need_concat_parts or need_concat_full:
        tracks_needed_locally.update(expected_tracks)

    # 1. Download & transcode tracks available in Drive folder 3
    drive_tasks = [(tk, drive_by_canon[tk]) for tk in sorted(tracks_needed_locally) if tk in drive_by_canon]
    zip_tracks = [tk for tk in sorted(tracks_needed_locally) if tk not in drive_by_canon]

    def _dl_and_encode(item):
        tk, fm = item
        raw_p = Q_RAW_DIR / yr_str / t_slug / fm["name"]
        stage_p = q_dir_stage / tk
        if not (stage_p.exists() and stage_p.stat().st_size > 100):
            gdrive_download(fm["id"], raw_p, fm.get("size", 0))
            time.sleep(0.12)
            transcode_to_standard_mp3(raw_p, stage_p)
        return tk

    if drive_tasks:
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
            list(ex.map(_dl_and_encode, drive_tasks))

    # 2. Assemble any tracks missing from Drive folder 3 using real clips from 2. Dictation ZIP
    if zip_tracks:
        zip_path = ZIP_DIR / yr_str / f"{t_slug}.zip"
        if not zip_path.exists():
            zmeta = year_entry["dictationZips"].get(str(test_num))
            if zmeta:
                gdrive_download(zmeta["id"], zip_path, zmeta.get("size", 0))

        # Load parsed exam questions for Part 3/4 question stems
        question_texts = {}
        exam_json = PARSED_EXAM_DIR / yr_str / f"{t_slug}.json"
        if exam_json.exists():
            ej = json.loads(exam_json.read_text(encoding="utf-8"))
            for q in ej.get("questions", []):
                question_texts[int(q["questionNumber"])] = q.get("questionText") or ""

        with tempfile.TemporaryDirectory(prefix=f"toeic_{year}_{test_num:02d}_") as tmp_dir_s:
            tmp_dir = Path(tmp_dir_s)
            clip_dir = tmp_dir / "clips"
            clip_dir.mkdir(parents=True, exist_ok=True)
            norm_map: dict[str, Path] = {}

            # Only extract and normalize the clips needed for zip_tracks
            need_prefixes = set()
            for tk in zip_tracks:
                m1 = re.fullmatch(r"q(\d{2})\.mp3", tk)
                m2 = re.fullmatch(r"q(\d{2})_(\d{2,3})\.mp3", tk)
                if m1:
                    qn = int(m1.group(1))
                    pn = 1 if qn <= 6 else 2
                    need_prefixes.add(f"t{test_num:02d}_p{pn}_q{qn:02d}_")
                    need_prefixes.add(f"t{test_num:02d}_p{pn}_q{qn}_")
                elif m2:
                    qs = int(m2.group(1))
                    pn = 3 if qs < 71 else 4
                    need_prefixes.add(f"t{test_num:02d}_p{pn}_q{qs:02d}_")

            with zipfile.ZipFile(zip_path) as zf:
                members = [
                    n for n in zf.namelist()
                    if n.lower().endswith(".mp3") and not n.startswith("__MACOSX")
                    and any(Path(n).name.lower().startswith(pref) for pref in need_prefixes)
                ]
                raw_clips = []
                for m in members:
                    base = Path(m).name.lower()
                    raw_c = clip_dir / ("raw_" + base)
                    norm_c = clip_dir / base
                    raw_c.write_bytes(zf.read(m))
                    raw_clips.append((raw_c, norm_c, base))

            def _norm_clip(item):
                rc, nc, b = item
                transcode_to_standard_mp3(rc, nc)
                return b, nc

            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
                for b, nc in ex.map(_norm_clip, raw_clips):
                    norm_map[b] = nc

            # Pre-generate all needed Part 3/4 question stem TTS concurrently in ONE event loop per test!
            stem_jobs = []
            for tk in zip_tracks:
                m_grp = re.fullmatch(r"q(\d{2})_(\d{2,3})\.mp3", tk)
                if m_grp:
                    qs, qe = int(m_grp.group(1)), int(m_grp.group(2))
                    for qn in range(qs, qe + 1):
                        qtxt = (question_texts.get(qn) or "").strip()
                        if qtxt:
                            stem_jobs.append((qtxt, tmp_dir / f"stem_{year}_t{test_num:02d}_q{qn:03d}.mp3"))
            if stem_jobs:
                async def _gen_all_stems():
                    sem = asyncio.Semaphore(8)
                    async def _one(t, p):
                        async with sem:
                            await _tts_to_mp3(t, p)
                    await asyncio.gather(*(_one(t, p) for t, p in stem_jobs))
                asyncio.run(_gen_all_stems())

            for tk in zip_tracks:
                stage_p = q_dir_stage / tk
                if not (stage_p.exists() and stage_p.stat().st_size > 100):
                    assemble_track_from_zip(year, test_num, tk, norm_map, question_texts, stage_p, tmp_dir)

    # 3. Upload needed per-question/group tracks to R2 in parallel
    uploaded_q = 0
    if need_q_upload:
        def _up_q(tk):
            return upload_file_to_r2(s3, bucket, existing_keys, q_dir_stage / tk, f"audio/{yr_str}/{t_slug}/q/{tk}")

        with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
            uploaded_q = sum(1 for ok in ex.map(_up_q, need_q_upload) if ok)

    # 4. Build & upload Per-Part MP3s (Part 1..4)
    part_tracks = {
        1: [q_dir_stage / f"q{qn:02d}.mp3" for qn in range(1, 7)],
        2: [q_dir_stage / f"q{qn:02d}.mp3" for qn in range(7, 32)],
        3: [q_dir_stage / f"q{qs:02d}_{qe:02d}.mp3" for qs, qe in PART3_GROUPS],
        4: [q_dir_stage / f"q{qs:02d}_{qe:02d}.mp3" for qs, qe in PART4_GROUPS],
    }
    part_stage_paths = {}
    uploaded_p = 0
    for p in (1, 2, 3, 4):
        p_stage = STAGING_DIR / "audio" / yr_str / f"{t_slug}_part{p}.mp3"
        part_stage_paths[p] = p_stage
        r2_key = f"audio/{yr_str}/{t_slug}_part{p}.mp3"
        if r2_key in existing_keys and not need_concat_full:
            continue
        if not (p_stage.exists() and p_stage.stat().st_size > 1000):
            if local_parts[p].exists():
                transcode_to_standard_mp3(local_parts[p], p_stage)
            else:
                concat_standard_mp3s(part_tracks[p], p_stage)
        if upload_file_to_r2(s3, bucket, existing_keys, p_stage, r2_key):
            uploaded_p += 1

    # 5. Build & upload Full Listening MP3
    uploaded_f = 0
    full_r2_key = f"audio/{yr_str}/{t_slug}_full.mp3"
    if full_r2_key not in existing_keys:
        full_stage = STAGING_DIR / "audio" / yr_str / f"{t_slug}_full.mp3"
        if not (full_stage.exists() and full_stage.stat().st_size > 1000):
            if local_full.exists():
                transcode_to_standard_mp3(local_full, full_stage)
            else:
                sil_150 = CUES_DIR / "sil_150.mp3"
                concat_standard_mp3s(
                    [part_stage_paths[1], sil_150, part_stage_paths[2], sil_150, part_stage_paths[3], sil_150, part_stage_paths[4]],
                    full_stage,
                )
        if upload_file_to_r2(s3, bucket, existing_keys, full_stage, full_r2_key):
            uploaded_f = 1

    # Clean staged files for this test after verified upload to keep local disk tidy
    if not keep_sample:
        shutil.rmtree(q_dir_stage, ignore_errors=True)
        for p in (1, 2, 3, 4):
            (STAGING_DIR / "audio" / yr_str / f"{t_slug}_part{p}.mp3").unlink(missing_ok=True)
        (STAGING_DIR / "audio" / yr_str / f"{t_slug}_full.mp3").unlink(missing_ok=True)
        shutil.rmtree(Q_RAW_DIR / yr_str / t_slug, ignore_errors=True)

    print(
        f"  [{year} T{test_num:02d}] DONE -> R2 uploaded: q={uploaded_q}, parts={uploaded_p}, full={uploaded_f} (from_zip={len(zip_tracks)})",
        flush=True,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--year", type=int, default=0, help="Process a single year only")
    parser.add_argument("--test", type=int, default=0, help="Process a single test number only")
    parser.add_argument("--years", type=str, default="", help="Comma-separated years in custom order")
    parser.add_argument("--local-zip", action="store_true", help="Assemble all missing Q/Part/Full tracks locally from 2. Dictation ZIPs (0 Drive API calls)")
    parser.add_argument("--keep-sample", action="store_true", help="Keep staged files for listening verification")
    parser.add_argument("--workers", type=int, default=1, help="Parallel tests (use 2-3 with --local-zip)")
    args = parser.parse_args()

    load_dotenv(REPO_ROOT / ".env")
    asyncio.run(ensure_examiner_cues())

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    s3 = make_r2_client()
    bucket = os.environ["R2_BUCKET_NAME"]

    if args.years:
        years = [y.strip() for y in args.years.split(",") if y.strip() in manifest["years"]]
    elif args.year:
        years = [str(args.year)]
    else:
        priority = ["2025", "2024", "2023", "2022", "2021", "2019", "2026", "2027", "2020"]
        years = [y for y in priority if y in manifest["years"]]

    print("Indexing existing exam audio in R2...", flush=True)
    existing_keys = set()
    for yr in years:
        existing_keys.update(list_r2_prefix(s3, bucket, f"audio/{yr}/"))
    print(f"Found {len(existing_keys)} exam audio objects already in R2.", flush=True)

    tasks = []
    for yr_str in years:
        yr = int(yr_str)
        ye = manifest["years"][yr_str]
        test_nums = [args.test] if args.test else sorted(int(k) for k in ye["dapanPdfs"].keys())
        for tn in test_nums:
            tasks.append((yr, tn, ye))

    if args.workers > 1 and len(tasks) > 1:
        def _run_t(item):
            yr, tn, ye = item
            process_one_test(s3, bucket, existing_keys, yr, tn, ye, local_zip_only=args.local_zip, keep_sample=args.keep_sample)
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            list(ex.map(_run_t, tasks))
    else:
        for yr, tn, ye in tasks:
            process_one_test(s3, bucket, existing_keys, yr, tn, ye, local_zip_only=args.local_zip, keep_sample=args.keep_sample)

    print("\nSTAGE 2 COMPLETE: ALL EXAM AUDIO SYNCED TO CLOUDFLARE R2!", flush=True)


if __name__ == "__main__":
    main()
