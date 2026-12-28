"""Generate a synthetic, redistributable browser fixture without a PCB file."""

import argparse
import os
from pathlib import Path
import sys

os.environ["INTERACTIVE_HTML_BOM_CLI_MODE"] = "1"
os.environ["INTERACTIVE_HTML_BOM_NO_DISPLAY"] = "1"
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from InteractiveHtmlBom.core import ibom
from InteractiveHtmlBom.core.config import Config
from InteractiveHtmlBom.ecad.common import Component
from InteractiveHtmlBom.version import version


def build_demo(destination):
    destination = Path(destination).resolve()
    config = Config(version, str(destination))
    config.show_fields = ["Value", "Footprint"]
    config.group_fields = ["Value", "Footprint"]
    config.sort_by_reference = True
    config.compression = False
    config.open_browser = False
    config.bom_dest_dir = str(destination)
    config.bom_name_format = "assembly-demo"
    config.bom_view = "left-right"
    config.layer_view = "FB"
    config.checkboxes = "Sourced,Placed"
    components, footprints = [], []
    number = 1
    for group in range(43):
        for duplicate in range(2 if group == 0 else 1):
            ref = "R%d" % number
            layer = "B" if group == 1 else "F"
            x = 10 + (group % 7) * 15 + duplicate * 5
            y = 10 + (group // 7) * 10
            value = "TestPoint" if group == 5 else "%dk" % (group + 1)
            package = "" if group == 5 else "R_0603_1608Metric"
            components.append(Component(ref, value, package, layer, "Normal"))
            pads = [{"pos": [x + offset, y], "size": [1, 1.4],
                     "angle": 0, "shape": "rect", "type": "smd",
                     "layers": [layer], "pin1": offset < 0}
                    for offset in (-0.8, 0.8)]
            footprints.append({"ref": ref, "layer": layer, "pads": pads,
                               "drawings": [], "bbox": {"pos": [x, y],
                               "relpos": [-1.6, -1.2], "size": [3.2, 2.4], "angle": 0}})
            number += 1
    corners = [[0, 0], [115, 0], [115, 75], [0, 75]]
    edges = [{"type": "segment", "start": corners[i], "end": corners[(i + 1) % 4],
              "width": 0.05} for i in range(4)]
    pcbdata = {
        "metadata": {"title": "Assembly organizer demo", "revision": "1",
                     "company": "", "date": "2026-01-01"},
        "edges_bbox": {"minx": 0, "miny": 0, "maxx": 115, "maxy": 75},
        "edges": edges, "footprints": footprints, "font_data": {},
        "drawings": {"silkscreen": {"F": [], "B": []},
                     "fabrication": {"F": [], "B": []}},
        "bom": ibom.generate_bom(components, config), "ibom_version": version,
    }
    ibom.log = ibom.Logger(cli=True)
    return ibom.generate_file(str(destination), "assembly_demo.kicad_pcb", pcbdata, config)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", help="Output directory for assembly-demo.html")
    print(build_demo(parser.parse_args().destination))
