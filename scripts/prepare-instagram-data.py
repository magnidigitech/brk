#!/usr/bin/env python3
"""
Prepares Instagram export data for Sanity CMS:
1. Fixes Instagram's double-encoded UTF-8 mojibake (latin1 -> utf-8).
2. Converts all .heic images to web-friendly .jpg using macOS `sips`.
3. Copies existing .jpg, .webp, and .mp4 media into a self-contained output folder.
4. Outputs decoded JSONs + a normalized `normalized_posts.json` ready for Sanity import.
"""

import json
import os
import re
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

META_DIR = "/Users/venkatavivek/Downloads/instagram-ramakrishnabhashyam-2026-12-16-iKnOgMFx/your_instagram_activity/media"
MEDIA_SRC_DIR = "/Users/venkatavivek/Downloads/instagram-ramakrishnabhashyam-2026-12-16-99idoGfg"
OUT_DIR = "/Users/venkatavivek/Downloads/instagram-sanity-ready"


def fix_mojibake(val):
    if isinstance(val, str):
        try:
            return val.encode("latin1").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            return val
    if isinstance(val, list):
        return [fix_mojibake(x) for x in val]
    if isinstance(val, dict):
        return {k: fix_mojibake(v) for k, v in val.items()}
    return val


def derive_title(caption: str, date_str: str) -> str:
    if not caption or not caption.strip():
        return f"Update - {date_str}"
    first_line = next((line.strip() for line in caption.splitlines() if line.strip()), "")
    # Strip leading emojis/symbols if needed, keep up to 100 chars cleanly
    if len(first_line) > 100:
        return first_line[:97].rstrip() + "..."
    return first_line or f"Update - {date_str}"


def process_media_file(rel_uri: str) -> tuple[str, str, bool, str]:
    """
    Returns (old_uri, new_uri, success, action)
    """
    src_path = os.path.join(MEDIA_SRC_DIR, rel_uri)
    if not os.path.exists(src_path):
        return (rel_uri, rel_uri, False, "missing")

    ext = os.path.splitext(rel_uri)[1].lower()
    if ext == ".heic":
        new_uri = os.path.splitext(rel_uri)[0] + ".jpg"
        dst_path = os.path.join(OUT_DIR, new_uri)
        os.makedirs(os.path.dirname(dst_path), exist_ok=True)
        if os.path.exists(dst_path):
            return (rel_uri, new_uri, True, "cached_jpg")
        res = subprocess.run(
            ["sips", "-s", "format", "jpeg", "-s", "formatOptions", "85", src_path, "--out", dst_path],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
        )
        if res.returncode != 0:
            return (rel_uri, new_uri, False, f"sips_error: {res.stderr.strip()}")
        return (rel_uri, new_uri, True, "converted_heic")
    else:
        dst_path = os.path.join(OUT_DIR, rel_uri)
        os.makedirs(os.path.dirname(dst_path), exist_ok=True)
        if not os.path.exists(dst_path):
            shutil.copy2(src_path, dst_path)
        return (rel_uri, rel_uri, True, "copied")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    # Load and decode posts_1.json and reels.json
    with open(os.path.join(META_DIR, "posts_1.json"), "r", encoding="utf-8") as f:
        posts_raw = fix_mojibake(json.load(f))

    with open(os.path.join(META_DIR, "reels.json"), "r", encoding="utf-8") as f:
        reels_raw = fix_mojibake(json.load(f))

    with open(os.path.join(META_DIR, "posts.json"), "r", encoding="utf-8") as f:
        posts_meta_raw = fix_mojibake(json.load(f))

    # Collect all unique media URIs
    uris = set()
    for post in posts_raw:
        for m in post.get("media", []):
            if m.get("uri"):
                uris.add(m["uri"])
    for reel in reels_raw.get("ig_reels_media", []):
        for m in reel.get("media", []):
            if m.get("uri"):
                uris.add(m["uri"])

    print(f"Found {len(uris)} unique media files to process...")

    uri_map: dict[str, str] = {}
    stats = {"converted_heic": 0, "cached_jpg": 0, "copied": 0, "errors": 0}

    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(process_media_file, u): u for u in sorted(uris)}
        done_count = 0
        for fut in as_completed(futures):
            old_uri, new_uri, ok, action = fut.result()
            done_count += 1
            if ok:
                uri_map[old_uri] = new_uri
                stats[action] = stats.get(action, 0) + 1
            else:
                stats["errors"] += 1
                print(f"ERROR [{old_uri}]: {action}")
            if done_count % 200 == 0 or done_count == len(uris):
                print(f"Progress: {done_count}/{len(uris)} ({stats})")

    # Update URIs in decoded JSONs and build normalized_posts.json
    normalized_posts = []
    for idx, post in enumerate(posts_raw):
        media_items = post.get("media", [])
        if not media_items:
            continue

        # Post-level caption can be on post.title or media[0].title
        caption = (post.get("title") or "").strip()
        if not caption:
            for m in media_items:
                if m.get("title") and m["title"].strip():
                    caption = m["title"].strip()
                    break

        ts = media_items[0].get("creation_timestamp") or 0
        dt = datetime.fromtimestamp(ts, tz=timezone.utc)
        date_str = dt.strftime("%Y-%m-%d")
        iso_str = dt.isoformat()

        converted_media = []
        for m in media_items:
            old_u = m.get("uri", "")
            new_u = uri_map.get(old_u, old_u)
            m["uri"] = new_u
            ext = os.path.splitext(new_u)[1].lower()
            converted_media.append({
                "uri": new_u,
                "type": "video" if ext == ".mp4" else "image",
                "creation_timestamp": m.get("creation_timestamp"),
            })

        normalized_posts.append({
            "index": idx,
            "kind": "post",
            "title": derive_title(caption, date_str),
            "date": date_str,
            "publishedAt": iso_str,
            "caption": caption,
            "media": converted_media,
        })

    for idx, reel in enumerate(reels_raw.get("ig_reels_media", [])):
        media_items = reel.get("media", [])
        if not media_items:
            continue
        m0 = media_items[0]
        caption = (m0.get("title") or "").strip()
        ts = m0.get("creation_timestamp") or 0
        dt = datetime.fromtimestamp(ts, tz=timezone.utc)
        date_str = dt.strftime("%Y-%m-%d")
        iso_str = dt.isoformat()
        uri = uri_map.get(m0.get("uri", ""), m0.get("uri", ""))
        m0["uri"] = uri

        normalized_posts.append({
            "index": idx,
            "kind": "reel",
            "title": derive_title(caption, date_str),
            "date": date_str,
            "publishedAt": iso_str,
            "caption": caption,
            "media": [{"uri": uri, "type": "video", "creation_timestamp": ts}],
        })

    # Write output JSON files
    with open(os.path.join(OUT_DIR, "posts_1_decoded.json"), "w", encoding="utf-8") as f:
        json.dump(posts_raw, f, ensure_ascii=False, indent=2)

    with open(os.path.join(OUT_DIR, "posts_decoded.json"), "w", encoding="utf-8") as f:
        json.dump(posts_meta_raw, f, ensure_ascii=False, indent=2)

    with open(os.path.join(OUT_DIR, "reels_decoded.json"), "w", encoding="utf-8") as f:
        json.dump(reels_raw, f, ensure_ascii=False, indent=2)

    with open(os.path.join(OUT_DIR, "normalized_posts.json"), "w", encoding="utf-8") as f:
        json.dump(normalized_posts, f, ensure_ascii=False, indent=2)

    print("\nDone!")
    print(f"Output directory: {OUT_DIR}")
    print(f"Stats: {stats}")
    print(f"Total normalized items: {len(normalized_posts)}")


if __name__ == "__main__":
    main()
