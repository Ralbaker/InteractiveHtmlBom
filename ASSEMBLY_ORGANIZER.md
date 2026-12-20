# Assembly Organizer Extensions

Community additions to [InteractiveHtmlBom](https://github.com/openscopeproject/InteractiveHtmlBom),
originally created by qu1ck and maintained by its contributors. The original
project and its MIT license are retained. The companion tray was designed and
provided by this fork's author and is also distributed under MIT.

## Changes Compared With The Unmodified Plugin

### Reference-Based BOM Ordering

- Optional **Order rows by first reference (KiCad BOM)** setting in the exporter's General tab.
- Natural reference ordering instead of quantity-first ordering when enabled.
- Saved local/global settings and `--sort-by-reference` / `--no-sort-by-reference` CLI options.
- Existing ordering remains the default. Grouping and excluded-component handling are unchanged.
- This matches reference-ordered KiCad CSV exports; it does not import arbitrary CSV ordering.

### Reverse Component Hover

- Hover over a footprint bounding box to highlight its BOM row and scroll it into view.
- Moving away restores the previous selection; clicking retains the selection.
- Supports zoom, pan, rotation, mirrored back views and overlapping components.
- Smaller overlapping bounding boxes take hover priority; existing click cycling remains available.
- Hit testing is limited to one scan per animation frame.

### Independent Column Visibility

- Hide Sourced and Placed independently in the table's column menu.
- Custom checkbox names are supported as well.
- Checked states and completion highlighting survive hiding and restoring columns.
- Visibility persists across reloads and settings exports/imports.
- Checkbox shortcuts and bulk actions work after columns are hidden or reordered.

### Stable Position Labels

- Optional Position column: A1-A7, B1-B7, continuing through F7, G1 and beyond.
- Labels follow the combined BOM group order and survive sorting, filtering, side selection and ungrouped viewing.
- Individual components share their group's position.
- Positions are not written to the PCB. Regenerating a different BOM can change assignments.

### Interactive Organizer Grid

- Compact A1-F7 grid pinned to the bottom-right of the table pane, not over PCB components.
- Extra scrolling space lets the last table row scroll completely above the grid.
- Automatic highlighting scrolls matching rows clear of the overlay.
- Table, PCB and grid highlighting work in both directions.
- Hovering a grid cell is temporary; clicking retains a selection.
- Unused and filtered-out cells are disabled. Positions beyond F7 do not wrap onto the grid.
- Available in layouts that also show the PCB; omitted in BOM-only and netlist views.

### Hidden, Small And Large Views

- A toolbar button cycles **Hidden -> Small -> Large** and remembers the selected mode.
- Large view fills the window and shows each cell's position, value, footprint and quantity.
- Clicking a large-view cell selects that group and returns to small view.
- Escape or the close button returns to small view; the overlay's grid button switches to Hidden.
- Cell labels are centered; keyboard focus stays inside the open overlay.
- Large view scrolls on smaller screens and is omitted when printing.
- Upstream's quantity multiplier is preserved and also updates grid quantities.

### Accent Colors

- Settings > Accent color: **Green, Blue, Orange, Purple, Cyan or Gray**.
- Green is the default and retains the original palette.
- Accents apply to active controls, table/grid highlighting, completion text, progress bars and slider thumbs.
- Light and dark themes are supported, including the toolbar's existing dark-mode icon inversion.
- The selection persists across reloads and settings exports/imports.
- PCB pads, tracks, nets, zones and pin colors retain their semantic colors.

## Companion Component Tray

Download [KiCadIBOM.stl](hardware/component-tray/KiCadIBOM.stl).
The original model is included without mesh edits. Read the [tray notes and license](hardware/component-tray/README.md)
before printing. The physical tray complements the fixed A1-F7 organizer view;
groups beyond those 42 positions need separate storage.

Treat the labels as assignments for the current exported BOM, not permanent part IDs.
Check them again after regenerating a BOM with different groups or ordering.

## Photos And Screenshots

### Printed Component Tray

> **Photo placeholder:** add a photo of the printed tray, preferably with components and its labels visible.

<!-- Replace the placeholder above with this image after uploading the file:
![Printed component tray](docs/images/tray-photo.jpg)
-->

### Compact Grid And PCB View

> **Screenshot placeholder:** show the BOM table, compact grid and PCB with the same component group highlighted.

<!-- ![Compact organizer grid and PCB highlighting](docs/images/compact-grid.png) -->

### Large Organizer View

> **Screenshot placeholder:** show the full-window grid with values, footprints and quantities.

<!-- ![Large organizer grid](docs/images/large-grid.png) -->

### Accent Settings

> **Screenshot placeholder:** show the Accent color selector and a selected non-green theme.

<!-- ![Accent color settings](docs/images/accent-settings.png) -->

Only publish screenshots of boards and data you have permission to share.
The [image-folder notes](docs/images/README.md) list the expected filenames.

## Tests

Use a Python interpreter with KiCad's `pcbnew` module for the full upstream and
extension test suite. For PowerShell:

```powershell
$env:INTERACTIVE_HTML_BOM_CLI_MODE = "1"
$env:INTERACTIVE_HTML_BOM_NO_DISPLAY = "1"
python -B -m unittest discover -s tests -v
```

The reference-order tests can also run without KiCad. An optional semicolon-delimited
KiCad CSV comparison uses `IBOM_REFERENCE_CSV`; no private CSV is included.

The browser fixture contains synthetic data only and needs no PCB file:

```text
python -B tests/create_assembly_demo.py .assembly-demo
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/test_assembly_viewer.cjs .assembly-demo/assembly-demo.html
```

To use an installed Chrome instead of Playwright's downloaded Chromium, set
`IBOM_BROWSER_CHANNEL=chrome` in the test environment.

The prepared bundle was checked with KiCad 10's headless Python tests and
headless Chrome at desktop and narrow/high-DPI viewports. Of 36 unittest cases,
34 passed and two optional cases were skipped: the `jsonschema` check because
that package was absent in the KiCad runtime, and the optional external CSV
comparison. The synthetic browser checks passed at both viewport sizes.
Manual native-dialog checks, other KiCad versions and physical print validation
are still to be completed.

## Source And Licensing

This upload was merged onto upstream commit
`e014cadb1be0d5b6e8484423d0fd6defacf10cce`, retaining its fixes and quantity multiplier.
The reference-order control is added in the existing hand-written settings panel;
the generated `dialog_base.py` and its FormBuilder source remain unchanged.

The original [MIT license](LICENSE) is retained. The tray has its own
[MIT notice](hardware/component-tray/LICENSE). Embedded Lucide icon notices remain
in the viewer HTML; existing bundled-library notices are unchanged.
