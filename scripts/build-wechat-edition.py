"""Extract the opted-in, offline WeChat edition from the approved publication."""
import base64
import io
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "miniprogram"
BOOK = APP / "folio"
TAPES = APP / "folio-tapes"


def raw(uri):
    return base64.b64decode(uri.split(",", 1)[1], validate=True)


def picture(data, path, size, quality):
    image = Image.open(io.BytesIO(data)).convert("RGB")
    image.thumbnail(size, Image.Resampling.LANCZOS)
    image.save(path, "JPEG", optimize=True, quality=quality)


def main():
    publication = json.loads((ROOT / "mobile-review/demo-share.json").read_text("utf-8"))
    for folder in (BOOK / "art", TAPES, APP / "components/edition-home"):
        folder.mkdir(parents=True, exist_ok=True)
    picture((ROOT / "mobile-review/art/demo-erhai-film-first.webp").read_bytes(), APP / "components/edition-home/erhai.jpg", (600, 360), 73)
    picture(raw(publication["cover"]), BOOK / "art/cover.jpg", (660, 825), 83)
    pages = []
    for i, page in enumerate(publication["pages"]):
        name = "leaf-" + str(i + 1)
        picture(raw(page["image"]), BOOK / ("art/" + name + ".jpg"), (864, 1080), 87)
        output = {"title":page["title"], "image":"/folio/art/" + name + ".jpg", "credit":page.get("credit", "")}
        if page.get("audio"):
            (BOOK / "sound.js").write_text("module.exports='" + page["audio"].split(",",1)[1] + "';\n", encoding="ascii")
            output["audio"] = "bundle:birds"
        if page.get("motion"):
            motion = page["motion"]
            kind = motion["kind"]
            (TAPES / (kind + ".js")).write_text("module.exports='" + motion["src"].split(",",1)[1] + "';\n", encoding="ascii")
            output["motion"] = {"kind":kind,"frame":motion["frame"],"src":"bundle:" + kind}
        pages.append(output)
    seed = {"version":publication["version"],"plan":publication["plan"],"cover":"/folio/art/cover.jpg","pages":pages}
    (BOOK / "seed.js").write_text("module.exports = " + json.dumps(seed, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    main()

