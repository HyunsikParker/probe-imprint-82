# Probe Imprint 82

All twelve pin marks have shifted to the right. Did the fixture move, or did the paper slip?

Probe Imprint 82 is an 82 × 54 mm gauge for a bed-of-nails fixture. The spring pins transfer a pattern to paper. The reader aligns a photo to four large holes in the plate and checks the fit against four smaller holes. Two pencil dots, J and K, move with the paper. If the holes line up but those dots have shifted too far, the reader withholds every pin measurement.

[Assembly](https://hyunsikparker.github.io/probe-imprint-82/) · [Reader](https://hyunsikparker.github.io/probe-imprint-82/reader.html) · [Drawings](docs/drawings.pdf) · [Camera card](docs/camera-card.pdf)

![Probe Imprint 82. In this synthetic example pin P03 overhangs its pad by 0.62 mm.](figures/contact-map.png)

## Try the reader

Choose **Sample: shifted pin**. P03 has an edge margin of −0.62 mm. Switch to Impression to see the mark. Select P07. Its nominal tip clears the edge but the margin is within the allowance for error.

With **Sample: paper slip**, the image still fits the four corner holes and all four check holes. The two pencil dots have moved relative to them. The reader withholds the measurements for all 12 pins.

Switch to **Sample: extra mark**. All 12 expected contacts sit inside their pads. The diamond points to a thirteenth mark near X 49, Y 33. Turn off Outlines to inspect the paper.

To work offline, download the repository as a ZIP and extract it. Open `docs/index.html` to view the assembly or `docs/reader.html` to import a photo and a target CSV. Both files run in the browser without a server. Photos and target lists stay on your device.

## Fit and files

In the [assembly](https://hyunsikparker.github.io/probe-imprint-82/), switch from Mark to Press. The stencil, nest and desk dowels disappear. Only the carrier, slip and transfer film go into the unpowered fixture. The example uses two round locating pins, 3 mm in diameter and 71 mm apart. The nominal stack height is 1.60 mm. Measure the compressed stack and check probe travel before closing the fixture.

The [parts folder](parts) contains STEP, STL and DXF files and the [sample pad list](parts/sample.csv). The [workshop notes](WORKSHOP.md) cover geometry, allowances and a procedure for a first physical trial. The [checks](CHECKS.md) include CAD, synthetic image tests, the printable patterns and commands for rebuilding the tools.

The gauge is still at the design stage. All measurements in this kit come from CAD or digital test images. OpenAI Codex helped with the design, code, drawings, tests and text.

## Licence

The [MIT licence](LICENSE) covers the original code, drawings, CAD, sample data and documentation. PDF font subsets use Work Sans and IBM Plex Mono under the [SIL Open Font License](licenses).
