"""Build the standalone Node server distribution, including the browser app and staff desk."""
import argparse
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
args = parser.parse_args()
folders = ["server", "web", "public", "drizzle", "operations/ui"]
files = ["package.json", "Dockerfile", ".dockerignore", "deploy.env.example",
         "operations/desk.js", "operations/support.js", "operations/project-cover.js",
         "scripts/backup.mjs", "scripts/bootstrap-staff.mjs", "scripts/sync-offline-assets.mjs",
         "scripts/public-shell-revisions.mjs", "docs/DEPLOYMENT.md"]
inputs = {root / name for name in files}
for folder in folders:
    for file in (root / folder).rglob("*"):
        if file.is_file() and not file.is_relative_to(root / "public/example"):
            inputs.add(file)
args.output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(args.output, "w", compression=ZIP_DEFLATED, compresslevel=6) as archive:
    for file in sorted(inputs):
        archive.write(file, "ROAMIND/" + file.relative_to(root).as_posix())
print(args.output.resolve())

