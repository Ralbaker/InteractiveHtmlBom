"""Headless tests for the optional KiCad-style row ordering."""

import argparse
import configparser
import csv
import io
import os
from pathlib import Path
import random
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

os.environ["INTERACTIVE_HTML_BOM_CLI_MODE"] = "1"
os.environ["INTERACTIVE_HTML_BOM_NO_DISPLAY"] = "1"
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from InteractiveHtmlBom.core.config import Config
from InteractiveHtmlBom.core.ibom import generate_bom
from InteractiveHtmlBom.ecad.common import Component


class FileConfig:
    """The small wx.FileConfig surface used by Config, without a wx.App."""

    def __init__(self, localFilename):
        self.path = Path(localFilename)
        self.ini = configparser.ConfigParser(interpolation=None)
        self.ini.read(self.path, encoding="utf-8")
        self.section = ""

    def SetPath(self, path):
        self.section = path.strip("/")

    def Read(self, key, default=""):
        return self.ini.get(self.section, key, fallback=default)

    def ReadBool(self, key, default=False):
        return self.ini.getboolean(self.section, key, fallback=default)

    def ReadInt(self, key, default=0):
        return self.ini.getint(self.section, key, fallback=default)

    def Write(self, key, value):
        if not self.ini.has_section(self.section):
            self.ini.add_section(self.section)
        self.ini.set(self.section, key, str(value))

    def WriteBool(self, key, value):
        self.Write(key, str(bool(value)))

    def WriteInt(self, key, value):
        self.Write(key, str(value))

    def Flush(self):
        with self.path.open("w", encoding="utf-8") as output:
            self.ini.write(output)


def component(reference, value, side="F", footprint="0603"):
    return Component(reference, value, footprint, side, "SMD", {})


def config(directory=".", enabled=False):
    result = Config("test", str(directory))
    result.component_sort_order = list(Config.default_sort_order)
    result.show_fields = ["Value", "Footprint"]
    result.group_fields = ["Value", "Footprint"]
    result.component_blacklist = []
    result.sort_by_reference = enabled
    result.global_config_file = str(Path(directory) / "global.ini")
    return result


def references(table):
    return [[reference for reference, _index in row] for row in table]


class OrderingTests(unittest.TestCase):
    def example(self):
        return [
            component("C10", "1uF"), component("C3", "100nF"),
            component("C1", "12pF"), component("C4", "100nF"),
            component("C2", "12pF"), component("C8", "100nF"),
            component("C5", "1uF"), component("C6", "27pF"),
        ]

    def test_existing_default_remains_quantity_first(self):
        table = generate_bom(self.example(), config())
        self.assertEqual(references(table["both"])[0], ["C3", "C4", "C8"])
        self.assertFalse(Config.sort_by_reference)

    def test_reference_order_matches_the_csv_example(self):
        table = generate_bom(self.example(), config(enabled=True))
        self.assertEqual(references(table["both"]), [
            ["C1", "C2"], ["C3", "C4", "C8"], ["C5", "C10"], ["C6"],
        ])

    def test_prefix_order_is_natural_not_custom_priority(self):
        parts = [component(ref, ref) for ref in ("U10", "R2", "D1", "FB1", "IC1", "C10", "C2", "U2")]
        cfg = config(enabled=True)
        cfg.component_sort_order = ["U", "R", "C"]
        result = generate_bom(parts, cfg)
        self.assertEqual(references(result["both"]),
            [["C2"], ["C10"], ["D1"], ["FB1"], ["IC1"], ["R2"], ["U2"], ["U10"]])
        self.assertEqual(cfg.component_sort_order, ["U", "R", "C"])

    def test_front_back_keep_combined_csv_group_sequence(self):
        parts = [
            component("C1", "12pF", "F"), component("C10", "12pF", "B"),
            component("C3", "100nF", "B"), component("C4", "100nF", "F"),
        ]
        result = generate_bom(parts, config(enabled=True))
        self.assertEqual(references(result["both"]), [["C1", "C10"], ["C3", "C4"]])
        self.assertEqual(references(result["F"]), [["C1"], ["C4"]])
        self.assertEqual(references(result["B"]), [["C10"], ["C3"]])

    def test_default_side_sorting_stays_unchanged(self):
        parts = [component("C1", "12pF", "F"), component("C10", "12pF", "B"),
                 component("C3", "100nF", "B"), component("C4", "100nF", "B")]
        result = generate_bom(parts, config())
        self.assertEqual(references(result["B"]), [["C3", "C4"], ["C10"]])

    def test_order_does_not_depend_on_board_footprint_iteration(self):
        parts = self.example()
        expected = references(generate_bom(parts, config(enabled=True))["both"])
        for seed in range(10):
            random.Random(seed).shuffle(parts)
            self.assertEqual(references(generate_bom(parts, config(enabled=True))["both"]), expected)

    def test_grouping_and_component_indexes_are_preserved(self):
        parts = self.example()
        old = generate_bom(parts, config())
        new = generate_bom(parts, config(enabled=True))
        self.assertEqual({frozenset(row) for row in old["both"]},
                         {frozenset(row) for row in new["both"]})
        self.assertEqual(old["fields"], new["fields"])
        for row in new["both"]:
            for reference, index in row:
                self.assertEqual(reference, parts[index].ref)

    def test_blacklist_dnp_and_variant_filters_still_apply(self):
        parts = self.example()
        parts[2].extra_fields = {"DNP": "yes"}
        cfg = config(enabled=True)
        cfg.component_blacklist = ["C3"]
        cfg.dnp_field = "DNP"
        result = generate_bom(parts, cfg)
        self.assertEqual(references(result["both"])[0], ["C2"])
        self.assertEqual(result["skipped"], [1, 2])
        parts[0].extra_fields = {"Variant": "A"}
        cfg.board_variant_field = "Variant"
        cfg.board_variant_whitelist = ["A"]
        self.assertEqual(references(generate_bom(parts, cfg)["both"]), [["C10"]])

    def test_empty_bom_and_ungrouped_rows(self):
        cfg = config(enabled=True)
        self.assertEqual(generate_bom([], cfg)["both"], [])
        cfg.show_fields = ["Value", "Footprint", "Reference"]
        cfg.group_fields = ["Reference"]
        parts = self.example()
        for part in parts:
            part.extra_fields = {"Reference": part.ref}
        self.assertEqual([row[0][0] for row in generate_bom(parts, cfg)["both"]],
                         ["C1", "C2", "C3", "C4", "C5", "C6", "C8", "C10"])

    @unittest.skipUnless(os.environ.get("IBOM_REFERENCE_CSV"), "Set IBOM_REFERENCE_CSV for an optional KiCad CSV comparison")
    def test_all_rows_of_supplied_csv(self):
        path = Path(os.environ["IBOM_REFERENCE_CSV"])
        with path.open(encoding="utf-8-sig", newline="") as source:
            rows = list(csv.DictReader(source, delimiter=";"))
        parts, expected = [], []
        for row in rows:
            refs = [ref.strip() for ref in row["Designator"].split(",")]
            expected.append(refs)
            parts.extend(component(ref, row["Designation"], footprint=row["Footprint"]) for ref in refs)
        random.Random(12).shuffle(parts)
        result = generate_bom(parts, config(enabled=True))
        self.assertEqual(references(result["both"]), expected)


class ConfigTests(unittest.TestCase):
    def parser(self):
        parser = argparse.ArgumentParser()
        Config.add_options(parser, "test")
        return parser

    def test_cli_default_enable_and_disable(self):
        cfg = config()
        cfg.set_from_args(self.parser().parse_args([]))
        self.assertFalse(cfg.sort_by_reference)
        cfg.set_from_args(self.parser().parse_args(["--sort-by-reference"]))
        self.assertTrue(cfg.sort_by_reference)
        cfg.set_from_args(self.parser().parse_args(["--sort-by-reference", "--no-sort-by-reference"]))
        self.assertFalse(cfg.sort_by_reference)

    def test_local_and_global_ini_round_trip_and_cli_overrides(self):
        with tempfile.TemporaryDirectory() as folder, patch(
                "InteractiveHtmlBom.core.config.get_wx",
                return_value=type("WX", (), {"FileConfig": FileConfig})):
            for locally in (False, True):
                cfg = config(folder, enabled=True)
                cfg.netlist_initial_directory = folder
                cfg.save(locally)
                loaded = config(folder)
                loaded.load_from_ini()
                self.assertTrue(loaded.sort_by_reference)
                parser = self.parser()
                parser.set_defaults(**loaded.get_ini_defaults())
                loaded.set_from_args(parser.parse_args([]))
                self.assertTrue(loaded.sort_by_reference)
                loaded.set_from_args(parser.parse_args(["--no-sort-by-reference"]))
                self.assertFalse(loaded.sort_by_reference)

    def test_old_ini_without_new_setting_keeps_default(self):
        with tempfile.TemporaryDirectory() as folder:
            cfg = config(folder)
            Path(cfg.local_config_file).write_text("[general]\ncomponent_sort_order=C,R,~\n", encoding="utf-8")
            with patch("InteractiveHtmlBom.core.config.get_wx",
                       return_value=type("WX", (), {"FileConfig": FileConfig})):
                cfg.load_from_ini()
            self.assertFalse(cfg.sort_by_reference)
            self.assertNotIn("sort_by_reference", cfg.get_ini_defaults())

    def dialog(self):
        dlg = MagicMock()
        dlg.html.bomDefaultView.Selection = 1
        dlg.html.layerDefaultView.Selection = 1
        dlg.html.highlightPin1.Selection = 0
        dlg.general.referenceOrderCheckbox.IsChecked.return_value = True
        dlg.general.componentSortOrderBox.GetItems.return_value = ["C", "R", "~"]
        dlg.fields.boardVariantWhitelist.GetCheckedStrings.return_value = []
        dlg.fields.boardVariantBlacklist.GetCheckedStrings.return_value = []
        return dlg

    def test_dialog_checkbox_transfer_both_directions(self):
        cfg = config()
        dlg = self.dialog()
        cfg.set_from_dialog(dlg)
        self.assertTrue(cfg.sort_by_reference)
        cfg.netlist_initial_directory = ""
        cfg.bom_dest_dir = "bom"
        cfg.board_variant_field = ""
        cfg.dnp_field = ""
        cfg.show_fields = ["Value", "Footprint"]
        cfg.group_fields = ["Value", "Footprint"]
        dlg.fields.boardVariantWhitelist.GetStrings.return_value = []
        dlg.fields.boardVariantBlacklist.GetStrings.return_value = []
        cfg.transfer_to_dialog(dlg)
        self.assertTrue(dlg.general.referenceOrderCheckbox.Value)
        dlg.general.UpdateSortOrderControls.assert_called_once()


if __name__ == "__main__":
    unittest.main()
