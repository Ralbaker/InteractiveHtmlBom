"""Export an isolated copy using a private KiCad 11 CLI server (no GUI)."""

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import uuid


def main():
    args = argparse.ArgumentParser()
    args.add_argument("board", type=Path)
    args.add_argument("output", type=Path)
    args.add_argument("--cli", default="kicad-cli")
    args.add_argument("--plugin", type=Path, default=Path(__file__).resolve().parents[1])
    options = args.parse_args()
    out = options.output.resolve()
    out.mkdir(parents=True, exist_ok=False)
    board = out / options.board.name
    shutil.copyfile(options.board, board)
    (out / "ibom.config.ini").write_text(
        "[html_defaults]\nopen_browser=0\ncompression=0\n"
        "[general]\nsort_by_reference=1\ninclude_tracks=1\ninclude_nets=1\n",
        encoding="utf-8")
    # KiCad normalizes --socket to an absolute path, and adds the IPC prefix.
    # Keep it short: the transport truncates long pipe names on Windows.
    socket = os.path.join(os.path.abspath(os.sep), "ibom-" + uuid.uuid4().hex)
    os.environ.update(KICAD_API_SOCKET="ipc://" + socket, INTERACTIVE_HTML_BOM_NO_DISPLAY="1")
    os.environ.pop("KICAD_API_TOKEN", None)
    sys.path.insert(0, str(options.plugin.resolve()))
    import ipc_entrypoint
    from kipy import KiCad

    server = subprocess.Popen([options.cli, "api-server", "--socket", socket, str(board)],
                              cwd=out)
    try:
        deadline = time.monotonic() + 12
        while True:
            try:
                api = KiCad(timeout_ms=1500)
                pcb = api.get_board()
                break
            except Exception:
                if server.poll() is not None or time.monotonic() > deadline:
                    raise
                time.sleep(0.3)
        assert (Path(pcb.get_project().path) / pcb.name).samefile(board)
        from InteractiveHtmlBom.core import ibom
        from InteractiveHtmlBom.core.config import Config
        from InteractiveHtmlBom.ecad import get_kicad_ipc_parser
        parser = get_kicad_ipc_parser(str(board), Config("test", str(out)),
                                      ibom.Logger(cli=True), api, pcb)
        fields = parser.parse_extra_data(str(board), False)
        assert len(fields.fields_by_index) == len(pcb.get_footprints())
        print("Server:", api.get_version(), "Footprints:", len(pcb.get_footprints()))
        assert ipc_entrypoint.main() == 0
        html, = out.rglob("*.html")
        page = html.read_text(encoding="utf-8")
        for marker in ["position-references", "sortedTrayGroups", "setAccentColor"]:
            assert marker in page, marker
        print("Verified", html)
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == "__main__":
    main()
