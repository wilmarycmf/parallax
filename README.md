# PARALLAX — Visual Regression Detector

PARALLAX is a local visual review tool for web developers and designers. Its intended first user is Wilmary Montiel, an Applied AI student who develops web interfaces. When an interface changes, comparing before-and-after screenshots manually can miss small regressions such as missing controls, shifted components and changed colors. PARALLAX marks candidate changes so a developer can review them before release. No interview or measured time saving is claimed.

Live site: https://parallax-onjf.netlify.app/ (the new version is pending deployment).

## Use

1. Capture the same page at the same viewport size, browser zoom and state before and after an update.
2. Upload both screenshots and click **Compare images**, or select **Load website example** for an original, synthetic interface fixture with three intentional edits.
3. Drag the before/after slider and optionally enable **Highlight changes**. Review the region count, changed-pixel percentage and processing time. A small region has a bounding box smaller than 1% of the processed frame; larger regions are at or above 1%. The changed-pixel percentage is the fraction of pixels in the thresholded mask, including pixels in small contours that may not be reported as regions. It is not an accuracy score or a severity rating.

## Computer vision

All operations run in `app.js`, function `analyze`, using OpenCV.js 4.10.0 compiled to WebAssembly.

| Course technique | Lab / group | Actual implementation |
|---|---|---|
| Pixel arithmetic and masks | 01, 02 / A | `cv.absdiff`, `cv.split`, `cv.max`, `cv.threshold` identify RGB differences and isolate candidate changes. |
| Gaussian filtering | 08 / A | `cv.GaussianBlur` uses a 3 × 3 kernel to suppress noise. |
| Contours and measurement | 05 / B | `cv.findContours`, `cv.contourArea`, `cv.boundingRect` localize and measure changed regions. |

These are three course menu categories across two groups. Mats and MatVectors are released in a `finally` block. The app does not use deep learning or automatically align screenshots.

## Evaluation

`makeCase` builds 30 deterministic before/after pairs (60 image instances) from five original website-style raster fixtures. They share a dashboard layout with different colors, labels and values; they are not independent production websites or screenshots of historical PARALLAX releases. Six edit types per fixture: button appearance change, missing status control, moved button (old and new locations are labeled), subtle RGB edit, local edit with global brightness/theme interference, and unchanged control. The two demo images are separate from the scored dataset. `score` uses one-to-one greedy bounding-box matching at IoU ≥ 0.30. Exact success requires every expected region matched and no extra region. Settings: RGB threshold 28, minimum contour area 18, 3 × 3 Gaussian filter. Ground truth includes 30 target regions; global brightness is treated as interference, not a target.

Latest local Chromium execution with real OpenCV.js/WASM and injected local assets: 19/30 exact pairs (63.3%), 19 TP, 7 FP, 11 FN; precision 73.1%, recall 63.3%; mean algorithm time 3.69 ms on this run (excludes startup and rendering). All five unchanged controls were correct. The demo detected three regions and 3.3% thresholded pixels. Timing varies by machine. The browser navigation policy prevented direct localhost HTTP navigation; the interface was exercised in Chromium using the exact HTML/CSS/scripts and a local asset-fetch shim. Full HTTP, offline service worker and production deployment checks must run in GitHub Actions after upload. The in-app benchmark recalculates results live.

- Case 16: a +8 RGB edit is below the fixed threshold, so the intended region is missed.
- Case 21: a global brightness/theme shift causes an oversized detected region, which fails the IoU match for the local edit.

The initial visual regression GitHub Actions run reproduced the same region counts in Chromium (2.83 ms mean). Failure cards now show the known target (green) and actual detector output (blue) on separate copies of the updated image, plus enlarged before/after crops and explicit TP/FP/FN explanations. These overlays are not used as detector inputs. The complete table lists per-case match counts.

Precision = TP/(TP+FP); recall = TP/(TP+FN); exact pair accuracy = exact pairs/30. This is a controlled educational experiment, not a guarantee of performance on real websites.

## Architecture and verification

`index.html` and `style.css`: responsive, single-page interface. `app.js`: Canvas rendering, local uploads, OpenCV analysis, benchmark and metrics. `sw.js`: static asset cache. `build.cjs`: creates `dist` and copies the pinned OpenCV runtime and license. `netlify.toml`: deployment settings. `verify.cjs`: Chromium acceptance tests for benchmark, demo, slider, highlighting, uploads, malformed inputs, privacy, offline use and mobile viewport. Source fixtures are included as WebP assets. No login, server-side image processing or external APIs.

```sh
npm install
npm run build
npx playwright install chromium
npm run verify
```

For manual use: `python3 -m http.server 8000 --directory dist`, then visit http://localhost:8000. GitHub Actions runs the same acceptance tests and produces evidence. The initial visual regression revision passed GitHub Actions (https://github.com/wilmarycmf/parallax/actions/runs/48913861512). The revised failure-evidence UI requires a new CI run.

## Limits and responsible use

Use screenshots at the same dimensions, viewport, zoom and UI state. Resized inputs are limited to 800 pixels on the longest side. Dynamic content, animations, fonts, compression, themes and misalignment can cause false alerts. Small changes may be missed. PARALLAX does not infer developer intent or certify that a website is error-free. Review flagged changes manually; avoid using screenshots containing sensitive information without consent. Uploaded images are not transmitted or persisted by the app. Static assets may be cached locally.

## Credits and AI use

Original website-style fixtures and demo were created for this project with scripted drawing; no external photograph or website screenshot is used in this revision. The current app does not include the former cat or sky sample or photographic benchmark. Course references: CAI 2840 Labs 01, 02, 05, 08 and Dr. Ernesto Lee's *The Browser Is the Computer*. OpenCV documentation: https://docs.opencv.org/4.10.0/ ; package: https://www.npmjs.com/package/@techstark/opencv-js (Apache-2.0 license copied into the build). ChatGPT assisted with implementation, debugging, controlled fixture generation, evaluation and documentation under the student's project direction.

### Additional visible stress tests
Two supplemental tests (not part of the 30-pair metrics) remove a 130 × 1 pixel gray divider and shift a screenshot horizontally by two pixels while changing one button. The first illustrates contour-area rejection of thin lines; the second illustrates false alerts due to misalignment. Expected and actual boxes and before/after crops are rendered from the actual inputs. The benchmark JSON includes separate `stressTests` results.
