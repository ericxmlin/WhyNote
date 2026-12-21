"""Package a clean demo build and the Git-tracked sources for the downloads page."""

from pathlib import Path
from shutil import copyfile
from subprocess import check_output
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
DOWNLOADS = ROOT / "dist" / "downloads"
OFFLINE = ROOT / "artifacts" / "WhyBook-Offline.html"


def source_files():
    entries = check_output(["git", "ls-files", "-z"], cwd=ROOT)
    for name in entries.decode("utf-8").split("\0"):
        if name:
            yield ROOT / name
    for path in sorted((ROOT / "dist").rglob("*")):
        if path.is_file() and DOWNLOADS not in path.parents:
            yield path
    yield OFFLINE


def package():
    for required in [ROOT / "dist/index.html", ROOT / "dist/sw.js", OFFLINE]:
        if not required.is_file():
            raise SystemExit("Run npm run build and npm run offline before packaging.")

    files = list(source_files())
    for path in files:
        rel = path.relative_to(ROOT)
        if (
            path.is_symlink()
            or not path.is_file()
            or path.resolve() != path
            or any(p.startswith(".env") and p != ".env.example" for p in rel.parts)
            or path.suffix.lower() in {".key", ".pem", ".jks", ".p12", ".keystore"}
            or "node_modules" in rel.parts
        ):
            raise SystemExit(f"Refusing to bundle {rel}")

    DOWNLOADS.mkdir(exist_ok=True)
    archive = DOWNLOADS / "WhyBook-v1.0.zip"
    with ZipFile(archive, "w", compression=ZIP_DEFLATED, compresslevel=8) as output:
        for path in files:
            output.write(path, Path("whybook") / path.relative_to(ROOT))
    with ZipFile(archive) as output:
        if output.testzip() is not None:
            raise SystemExit("Archive validation failed.")

    copyfile(OFFLINE, DOWNLOADS / OFFLINE.name)
    copyfile(ROOT / "scripts/downloads.html", DOWNLOADS / "index.html")
    for src, dest in [("m", "home"), ("d", "analysis")]:
        copyfile(ROOT / f"docs/screenshots/{src}.png", DOWNLOADS / f"{dest}.png")
    print(f"Packaged {len(files)} files in {archive.relative_to(ROOT)}")


if __name__ == "__main__":
    package()
