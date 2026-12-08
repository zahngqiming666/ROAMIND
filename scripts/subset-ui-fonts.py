"""Rebuild the bundled interface fonts with fontTools and brotli.

The complete OFL faces remain available to render names and user-written text.
"""
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


root = Path(__file__).resolve().parents[1]
client = root / "mobile-review"
fonts = client / "fonts"
inputs = sorted(client.glob("*.js")) + sorted((client / "foundation").glob("*.js"))
inputs += sorted((root / "android" / "client").glob("*.js"))
inputs += sorted((root / "miniprogram" / "utils").glob("*.js"))
inputs += [client / "index.html", client / "demo-share.json", root / "android" / "client" / "startup.html"]
characters = set(chr(i) for i in range(32, 127))
for file in inputs:
    if file.exists():
        characters.update(file.read_text(encoding="utf-8"))

for weight in ("Regular", "Bold"):
    font = TTFont(fonts / f"SourceHanSansCN-{weight}.ttf", recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    builder = subset.Subsetter(options=options)
    builder.populate(unicodes={ord(c) for c in characters})
    builder.subset(font)
    family = "Roamind UI"
    names = {1: family, 2: weight, 3: family + " " + weight, 4: family + " " + weight,
             6: "RoamindUI-" + weight, 16: family, 17: weight}
    for entry in font["name"].names:
        if entry.nameID in names:
            entry.string = names[entry.nameID].encode(entry.getEncoding())
    font.flavor = "woff2"
    target = fonts / f"RoamindUI-{weight}.woff2"
    font.save(target)
    print(f"{target.name}: {len(font.getBestCmap())} glyph mappings, {target.stat().st_size} bytes")
