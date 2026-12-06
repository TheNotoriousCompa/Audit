"""Metadata-only YouTube search for the online workspace.

This intentionally does not download. The Electron main process spawns it with
a query and a result limit, then returns compact JSON to the renderer.
"""
import json
import sys

import yt_dlp


def main() -> None:
    query = (sys.argv[1] if len(sys.argv) > 1 else "").strip()
    try:
        limit = max(1, min(24, int(sys.argv[2] if len(sys.argv) > 2 else "12")))
    except ValueError:
        limit = 12

    if not query:
        print(json.dumps({"success": False, "results": [], "error": "Empty search query"}))
        return

    search = query if query.startswith(("http://", "https://")) else f"ytsearch{limit}:{query}"
    opts = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "extract_flat": "in_playlist",
        "noplaylist": False,
        "socket_timeout": 15,
        "retries": 1,
    }

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(search, download=False)
    except Exception as exc:  # yt-dlp raises many exception types
        print(json.dumps({"success": False, "results": [], "error": str(exc)[:500]}))
        return

    entries = []
    if isinstance(info, dict):
        entries = info.get("entries") or [info]

    results = []
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        video_id = entry.get("id")
        if not video_id:
            continue
        thumbnails = entry.get("thumbnails") or []
        thumbnail = entry.get("thumbnail")
        if not thumbnail and thumbnails:
            thumbnail = thumbnails[-1].get("url")
        results.append(
            {
                "id": str(video_id),
                "title": str(entry.get("title") or "Untitled"),
                "artist": str(entry.get("artist") or entry.get("uploader") or entry.get("channel") or ""),
                "album": str(entry.get("album") or ""),
                "duration": float(entry.get("duration") or 0),
                "thumbnail": str(thumbnail or ""),
                "url": str(entry.get("webpage_url") or f"https://www.youtube.com/watch?v={video_id}"),
                "isPlaylist": entry.get("_type") == "playlist",
            }
        )
        if len(results) >= limit:
            break

    print(json.dumps({"success": True, "results": results}))


if __name__ == "__main__":
    main()
