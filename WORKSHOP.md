# Reading an impression

## Start with a printed example

Print [the camera card](docs/camera-card.pdf) on A4 at actual size. Measure the 100 mm scale bar before you take any photos. Take a separate photo of each outline. Leave a little clear space around it.

Use the sample targets in the [reader](https://hyunsikparker.github.io/probe-imprint-82/reader.html). Open the photo, then select the four large corner holes clockwise, starting beside the clipped corner. The arrow keys move the crosshair by one pixel. Hold Shift for a larger step and press Enter to place it. Choose Read marks.

On the upper pattern, look for an overhang at P03, two dots at P05, a blank at P06 and a borderline result at P07. On the lower pattern, the paper has shifted 0.68 mm right and 0.36 mm down relative to the holes. The reader should block all twelve measurements. A printer, phone lens, poor focus or a shadow may change the result. The [recorded tests](CHECKS.md) use crops of the PDF itself.

## What to make

Look down at the contact face. Put the clipped corner at the top left. The bottom left is (0, 0). X increases to the right and Y goes up. Keep the drawing, CSV and photograph in this orientation. Dimensions below are in millimetres.

| Part | Nominal size | Details |
| --- | --- | --- |
| Carrier | 82 × 54 × 1.40 | Light, flat, insulating sheet. The 3.10 bore sets the position. The 4.10 × 3.10 slot accommodates pitch variation along X. |
| Paper | 60 × 36 × 0.10 | White, unprinted slip with its lower left corner at (11, 9). Tape it along the edges. |
| Transfer film | 56 × 32 × 0.10 | Place at (13, 11), coating toward the paper. Trim the upper left and lower right corners. Measure 6.4 along each adjoining edge and join the two points. |
| Stencil | 82 × 54 × 2 | A 46 × 24 window and two 1.80 holes for the pencil marks. |
| Nest | 96 × 68 × 5 | Matte, dark base with a 4 mm floor. Check flatness and finish the dowel holes to fit. |
| Desk dowels | Two, Ø3 × 10 | Removable. Rest the bottoms on the bench. The tops sit 6 mm above the pocket floor. |

Use the [drawing set](docs/drawings.pdf) to locate the holes and follow the assembly sequence. The CAD files share the carrier origin. Their Z offsets place the parts at their seated heights. When making a single part, bring its bottom face to the work surface. Use STEP for exact geometry and STL for previews. The DXFs contain closed cut profiles on the CUT layer.

At the bench, fit the carrier over the dowels. Tape the paper flat, shade J and K through the stencil and take the stencil off. The two trimmed corners of the film expose these pencil marks. The film shape fits the supplied example. For another layout, check coverage and clearances again.

Only the carrier, slip and film enter the isolated, unpowered fixture. Use a manual fixture whose instructions permit a dummy plate. Consult the manual for guarding, closure and handling. For examples of the information to look up, see the [INGUN MA fixture manual](https://ingun.com/manuals/INGUN_MA.pdf#page=47) and the [GKS-050 probe data](https://ingun.com/en/products/GKS-050-series/GKS-050-0002). The data list the working stroke, maximum stroke and spring force separately.

Measure the fitted stack, allowing for tape and compression. Check the pin spacing, clearances, probe travel and closing force against your fixture specifications. Stop if the probes could pierce the stack or the extra load could damage the fixture. Close once. Lift off the film and keep the paper in place.

Return the carrier to the nest and photograph it face up in diffuse light. Keep the camera parallel to the plate. Include all eight holes and both pencil marks. Aim for at least 8 pixels per mm. The registration check rejects excessive skew and perspective. A missing reference, a check-hole error over 0.18 mm or a paper-dot offset over 0.30 mm blocks the measurements.

## Read your own targets

Use [sample.csv](parts/sample.csv) as a template. A label starts with a letter. Limit labels to 24 characters. After the first letter, use letters A–Z or a–z, digits or the punctuation marks `.`, `_` and `-`. Supply a unique label per row, then X, Y and pad diameter in decimal millimetres. Use a decimal point and no units in the file.

Space the centres at least 5.5 mm apart within X 18–64 and Y 15–39. The reader accepts round pads from 0.6 to 4 and contact diameters from 0.15 to 1.20. Measure the tip where it touches the paper. Under Setup, change the list, diameter and extra allowance. Choose Apply setup.

The reader converts each mark to a signed offset (ΔX, ΔY). The edge margin is:

```text
(pad diameter − tip diameter) / 2 − distance from the target centre
```

Add your allowance, the largest check-hole error and the largest paper-dot error. Then add 1.2 pixels converted to millimetres at the lowest corner scale. This sum sets the comparison band. The default 0.20 is an example. Estimate the play, stock variation, spread of the film and placement errors on the actual fixture.

| Result | Meaning |
| --- | --- |
| Inside | The margin exceeds the band. |
| Overhang | The margin falls below the negative of the band. |
| Border | The margin is inside the band or on its boundary. |
| Unread | The local window has no single usable dot. |
| Blocked | A registration check failed. Reseat the paper or retake the photo. |

Use the band for screening. Verify the contact position separately before adjusting the fixture, and test continuity independently. A median shift in X and Y appears when four or more contacts are readable. The reader leaves this shift in every measurement.

## Look between the pads

A separate pass scans the inner 56 × 32 of the paper for compact, dark marks. It skips centres within 2.2 of a target or 1.6 of J or K. A diamond asks you to inspect the paper. Dirt can also leave a spot. Check the edges and any smears yourself.

Save CSV records the pin results. The two final columns repeat the paper review on each row. A blank position for an unread or blocked pin means no measurement. The spot list uses X:Y pairs separated by semicolons. Coordinates are in millimetres. The export keeps extra digits for calculations.

Read `none` as no spot flagged and `inspect` as a prompt to check the marked positions. For `manual`, review the whole slip. With `blocked`, resolve the registration problem first.

## First physical trial

Use a fixture with independently known pin positions. Make three impressions. Reseat the carrier and use a fresh slip each time. Record the stack height, tip diameter, allowance and the three sets of offsets. Keep the photos and the exported files. Compare the measured centres with the reference positions and with each other. Investigate a change in sign, a result that changes category or an error beyond the band before adjusting the fixture.
