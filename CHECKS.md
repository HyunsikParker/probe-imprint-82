# Digital checks

The [measurements](evidence/metrics.json) cover CAD, simulated marks and the digital camera card. A physical accuracy check would also need a finished gauge, a printer, a camera and a fixture with independently measured probe positions.

## Why the edge margin and the paper both matter

In [shifted-pin.csv](evidence/shifted-pin.csv), P03 lands 1.42312 mm from the target centre. Its edge margin, −0.62312 mm, puts the nominal tip beyond the pad even after allowing for a 0.35189 mm band. The P07 margin of +0.15907 mm falls inside the same band. It is a border case even though the nominal contact fits.

In [extra-mark.csv](evidence/extra-mark.csv), all twelve expected contacts fit. The last column gives the position of one additional spot, near (49, 33). The paper review covers the whole image, so the same spot appears on all twelve rows. See the [paper view](figures/extra-mark.png).

## What was tested

| Check | Input | Result |
| --- | --- | --- |
| Carrier, stencil and nest | Reopen three STEP solids and corresponding STL meshes. Count DXF cuts. | 17 closed profiles on the two flat parts. No unmatched mesh edges. |
| Stack | Intersect the distinct parts that appear together during marking, pressing or photography. | No nominal volume overlap in 17 pairs. |
| Film | Move the cut film relative to the example targets and pencil marks. | 104 positions checked. The smallest reserve beyond the contact envelope was 3.07 mm or more. The smallest gap beyond the pencil envelope was 0.21 mm or more. |
| Initial image test | 162 synthetic scenes on the example layout. | 72 usable registrations. All 90 faulty setups stopped. |
| Second image test | 720 synthetic scenes on two other layouts. | 320 usable registrations. All 400 faulty setups stopped. The reader withheld all 160 missing or doubled targets. |
| Paper survey | 192 additional synthetic scenes. | 64 clear, 64 flagged, 32 for manual review, 32 blocked. The largest position error across 96 added spots was under 0.036 mm. |
| Printable patterns | Two PDF crops at 11 raster resolutions. | All 264 statuses matched, including 132 blocked. Maximum error below 0.011 mm for the 110 measured positions. |

The carrier slot test moved the right dowel in X. A 0.40 mm shift cleared in CAD. At 0.65 mm it interfered. A separate 0.30 mm shift of the carrier into the left lip also caused interference. The deliberate collisions check that the model can detect a bad fit.

The [film trials](evidence/film-poses.json) put a circle of radius 2.72 mm around each sample target and a circle of radius 1.20 mm around each pencil point. The film must cover the contact areas without covering either pencil dot. The uncut blank covers the marks. The cut film moved by 0.25 mm in eight directions, then by the same distance in 48 different directions with rotations of +0.25° and −0.25°. The calculation uses rigid geometry without tape or compression.

The second image test uses two 12-target lists, 40 rounds and nine scene types. The generator varies scale, perspective, illumination, dot size, blur, click location and radial distortion. Five scene types test reversed or rotated corner order, a missing or displaced check hole, and paper movement. Among the 3,680 measurable contacts, the 95th percentile of position error was 0.0262 mm relative to the simulated mark on the paper and 0.0566 mm relative to the pin before the paper moved. Both figures round up. The reader leaves paper movement in the offsets.

Of those contacts, 3,190 received an inside result. None of those nominal tips crossed its simulated pad edge. The remaining contacts include border cases. [The image generator](source/bench.js) defines the range of shapes, intensities and errors in this test.

The [survey trials](evidence/survey.json) test extra spots, smears, shadows and paper movement. After 24 cases on the original target list, the next 168 use grids with small random shifts. The survey samples 16 points per mm and estimates white in 2 mm tiles. It groups adjacent dark samples and discards clusters smaller than 10. Each extra spot in the test lies at least 4.15 mm from the targets and reference dots. Check close neighbours, faint marks and torn paper by eye.

## Reproduce the checks

Use a fresh output directory for each command. Run from the repository root. The core check uses Python 3.13 and Node.js 22 and needs no extra packages. It rebuilds the two HTML files and compares their bytes with the shipped pages. It then checks the example and second image sets and the paper survey against the recorded values.

```sh
mkdir -p checks
python3 -B source/check.py checks/core
```

For the CAD and card checks, install the packages in [requirements.txt](requirements.txt) in a virtual environment. Put Poppler's pdfinfo, pdftoppm and pdftotext on your path. The recorded tests used Python 3.13.12, Node.js 22.23.5 and Poppler 26.10.0.

```sh
mkdir -p checks
python3 -B source/check.py checks/full --cad --card
```

The CAD checks rebuild parts from [imprint.json](source/imprint.json) and compare volume, topology and interference. Exporters can change timestamps and file identifiers. The PDF check uses the supplied camera card with a fixed file digest. Other rasterisers can produce slightly different positions.

To run the browser checks, use Playwright for Python with Chromium and Poppler installed. The tests use local pages and disable network access. Set CHROMIUM_PATH to use a particular Chromium executable.

```sh
mkdir -p checks
python3 -B tests/assembly.py checks/assembly
python3 -B tests/reader.py checks/reader
```

To redraw the PDFs and the two illustrated examples, supply a folder containing WorkSans-Regular.ttf, WorkSans-Bold.ttf, IBMPlexMono-Regular.ttf and IBMPlexMono-Bold.ttf. Use the same font versions for identical layout. See the font licences in [licenses](licenses).

```sh
mkdir -p checks
python3 -B source/drawings.py checks/drawings FONT_DIRECTORY
python3 -B source/figures.py checks/figures FONT_DIRECTORY
```
