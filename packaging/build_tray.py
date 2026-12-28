"""Build a KiCad 11 PCM archive without local settings, boards or previews."""
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED


ROOT = Path(__file__).resolve().parents[1]


def build(destination):
    source_files = subprocess.check_output(
        ["git", "ls-files", "-z", "--", "InteractiveHtmlBom"], cwd=ROOT
    ).decode().split("\0")
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        archive.write(ROOT / "packaging/metadata.json", "metadata.json")
        for name in source_files + ["ipc_entrypoint.py", "plugin.json",
                                    "requirements.txt", "LICENSE", "KICAD11.md"]:
            if not name or name.endswith((".ini", ".pyc")):
                continue
            archive.write(ROOT / name, "plugins/" + name)


if __name__ == "__main__":
    build(sys.argv[1])
