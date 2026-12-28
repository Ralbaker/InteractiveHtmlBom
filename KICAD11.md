# Interactive HTML BOM - Assembly Tray (KiCad 11, Windows test build)

This is an unofficial build. The local package version 2.13.1 is not an
upstream release. It combines [InteractiveHtmlBom at 8f59793](https://github.com/openscopeproject/InteractiveHtmlBom/commit/8f597930f0018cc2cc502a3127773487c4adbd88),
[mikelemo's experimental IPC implementation](https://github.com/openscopeproject/InteractiveHtmlBom/pull/555)
at aee86ca, and the [Ralbaker organizer](https://github.com/Ralbaker/InteractiveHtmlBom)
including saved tray marks and the reference/value row. See LICENSE.

## Installation

1. In KiCad 11, open Plugin and Content Manager, choose Install from File
   and select the intact PCM ZIP. Apply changes if prompted.
2. Enable the KiCad API server in Preferences under Plugins.
3. Restart the PCB Editor, allowing the plugin environment to finish installing.
   The first setup needs internet access for kicad-python and wxPython.
4. Open a saved board and launch Generate Interactive HTML BOM - Assembly Tray
   from the toolbar or External Plugins. Select Order rows by first reference
   (KiCad BOM) under General to match reference-ordered CSV exports.

Manual alternative: copy the folder containing plugin.json, requirements.txt,
ipc_entrypoint.py and InteractiveHtmlBom into Documents/KiCad/11.0/plugins
as IBOMTray. Do not install both copies. Do not replace the KiCad 10 plugin.

## Viewer

Use the column menu for Position and individual checkbox columns, and the
settings menu for six accent colors. Hover a row, footprint or tray cell to
find the corresponding parts. The grid button cycles hidden, compact and
full-window modes. Compact mode sits over the table in split layouts.

The physical tray has 42 positions, A1 through F7. Further groups get G1 and
later labels in the table. Full-size cells include references alongside the
value, footprint and quantity. Click a populated cell to mark it sorted
(dark gray), or click again to undo. This is separate from Sourced/Placed.
Progress is stored locally by the browser. Regenerate existing HTML to use
this viewer; choose a different output filename to keep an older export.

## Verification

The IPC parser is experimental. Check unusual footprints and variant-specific
parts against the board before assembly. This port does not rely on pcbnew
for toolbar exports. The legacy offline CLI parser still requires pcbnew.
To test against a private headless KiCad server, use Python with requirements
installed and run `python tests/check_ipc_export.py BOARD NEW_DIRECTORY`
with kicad-cli on PATH. The test copies the board, never saving it in place.
