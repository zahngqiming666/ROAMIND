"""Verify the shipped demo APK and the market APK/AAB with Python's standard library."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
PHOTOS = (
    "images/v13/blue-moon-valley.jpg",
    "images/v13/shaxi-old-town.jpg",
    "images/v12/yuanyang-terraces.jpg",
    "images/v12/songzanlin-monastery.jpg",
)


def inspect_archive(path, demo, original):
    book = json.loads(original)
    texts = [moment[field] for moment in book["moments"] for field in ("text", "privateNote")]
    with ZipFile(path) as archive:
        prefix = "base/assets/" if path.suffix == ".aab" else "assets/"
        names = set(archive.namelist())
        sample = prefix + "example/book.json"
        if demo:
            assert sample in names and archive.read(sample) == original, f"{path.name} contains a missing or stale sample"
        else:
            assert not any(name.startswith(prefix + "example/") for name in names), f"{path.name} includes sample files"
        for name in PHOTOS:
            assert prefix + name in names, f"{path.name} lacks licensed editorial image {name}"
        # Strings in Android resources or DEX also count if sample content was accidentally inlined.
        encodings = [(text.encode("utf-8"), text.encode("utf-16le")) for text in texts]
        found = set()
        for entry in archive.infolist():
            if entry.is_dir():
                continue
            content = archive.read(entry)
            found.update(i for i, forms in enumerate(encodings) if any(form in content for form in forms))
        assert len(found) == (len(texts) if demo else 0), f"Unexpected sample body count in {path.name}: {len(found)}"
    return {
        "file": path.name, "sha256": sha256(path.read_bytes()).hexdigest(), "bytes": path.stat().st_size,
        "example_book_json": demo, "sample_body_or_private_note_strings": len(found),
        "licensed_destination_photos": list(PHOTOS),
    }


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("demo_apk", type=Path)
    parser.add_argument("market_apk", type=Path)
    parser.add_argument("market_aab", type=Path)
    args = parser.parse_args()
    original = (ROOT / "public/example/book.json").read_bytes()
    records = [
        inspect_archive(args.demo_apk, True, original),
        inspect_archive(args.market_apk, False, original),
        inspect_archive(args.market_aab, False, original),
    ]
    print(json.dumps(records, ensure_ascii=False, indent=2))
