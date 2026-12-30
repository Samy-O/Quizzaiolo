#!/usr/bin/env python3
"""Build a .quizzaiolo backup from a JSON manifest and a folder of audio files."""

import json
import mimetypes
import struct
import sys
import uuid
from pathlib import Path

MAGIC = b"QUIZZ001"


def error(message):
    raise SystemExit(f"error: {message}")


def main():
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python3 tools/build_quizzaiolo.py quiz.json output.quizzaiolo")

    manifest_path = Path(sys.argv[1]).resolve()
    output_path = Path(sys.argv[2]).resolve()
    root = manifest_path.parent
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        error(f"could not read {manifest_path}: {exc}")
    if not isinstance(manifest, dict):
        error("the manifest must be a JSON object")

    categories = manifest.get("categories")
    if not isinstance(categories, list):
        error("categories must be an array")
    entries = manifest.get("files", [])
    if not isinstance(entries, list):
        error("files must be an array")

    file_paths = {}
    file_headers = []
    audio = []
    for index, entry in enumerate(entries, start=1):
        if not isinstance(entry, dict):
            error(f"files[{index - 1}] must be an object")
        file_id = entry.get("id")
        relative_path = entry.get("path")
        if not isinstance(file_id, str) or not file_id:
            error(f"files[{index - 1}].id must be a non-empty string")
        if file_id in file_paths:
            error(f"duplicate file id: {file_id}")
        if not isinstance(relative_path, str) or not relative_path:
            error(f"files[{index - 1}].path must be a non-empty string")
        audio_path = root / relative_path
        if not audio_path.is_file():
            error(f"audio file not found: {audio_path}")
        data = audio_path.read_bytes()
        mime_type = entry.get("type") or mimetypes.guess_type(audio_path.name)[0] or "application/octet-stream"
        file_paths[file_id] = relative_path
        file_headers.append({"id": file_id, "type": mime_type, "size": len(data)})
        audio.append(data)

    for category_index, category in enumerate(categories, start=1):
        if not isinstance(category, dict):
            error(f"categories[{category_index - 1}] must be an object")
        category.setdefault("id", str(uuid.uuid4()))
        items = category.get("items", [])
        if not isinstance(items, list):
            error(f"categories[{category_index - 1}].items must be an array")
        for item_index, item in enumerate(items, start=1):
            if not isinstance(item, dict):
                error(f"categories[{category_index - 1}].items[{item_index - 1}] must be an object")
            item.setdefault("id", str(uuid.uuid4()))
            if category.get("type") == "music":
                file_id = item.get("fileId")
                if file_id and file_id not in file_paths:
                    error(f"music item references unknown file id: {file_id}")
                item.setdefault("fileName", Path(file_paths.get(file_id, "")).name)
                item.setdefault("start", 0)
                item.setdefault("end", None)

    header = {"categories": categories, "files": file_headers}
    if "parameters" in manifest:
        header["parameters"] = manifest["parameters"]
    payload = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("wb") as output:
        output.write(MAGIC)
        output.write(struct.pack("<I", len(payload)))
        output.write(payload)
        for data in audio:
            output.write(data)
    print(f"Wrote {output_path} ({len(categories)} categories, {len(file_headers)} audio files)")


if __name__ == "__main__":
    main()
