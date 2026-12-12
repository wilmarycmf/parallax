# PARALLAX — Image Difference Detector

A one-page computer vision tool for Wilmary Montiel, a CAI 2840 student at Miami Dade College, and other introductory computer vision students. Looking at two images by eye can miss subtle differences; using a notebook involves changing inputs, running cells and inspecting output separately. Parallax combines these steps in one browser interface. No measured time savings or interviews are claimed.

Live site: https://parallax-onjf.netlify.app/

## How to use

1. Choose an original image and an updated image with the same dimensions and viewpoint, or select **Load sample images**.
2. Select **Compare images** for your uploads. Enable **Highlight changes** to see blue boxes marking candidate changes; the page reports region count and algorithm time.
3. Drag the before/after slider to reveal either image. Drag directly on the image or use the range control. Highlights are off initially.
4. Open **How it works** to see the techniques, live benchmark and two observed failures.

The page starts empty. The optional **Load sample images** button loads the original photograph and edited version (`sample-original.webp` and `sample-updated.webp`) and compares them automatically. The original is a real outdoor cat photograph; the updated version is an AI-assisted Christmas edit with a hat, scarf and decorations. Both are stored at matching dimensions. The generative edit may also alter background pixels, so detected regions do not necessarily correspond to accessories. Its region count is not an accuracy score. The interface omits tuning, processing maps, export and persistent image storage; the fixed detector uses threshold 28. Uploads remain available if sample files fail to load.

## Computer vision techniques

All four operations perform real processing in `app.js`, function `analyze`:

- Lab 01, Group A — `cv.absdiff`, `cv.split`, `cv.max`: maximum absolute RGB-channel difference, retaining color changes that grayscale may hide.
- Lab 08, Group A — `cv.GaussianBlur`: 3 × 3 Gaussian filtering to reduce isolated noise.
- Lab 02, Group A — `cv.threshold`: binary mask of filtered differences at or above the fixed threshold (28).
- Lab 05, Group B — `cv.findContours`, `cv.contourArea`, `cv.boundingRect`: external contours and bounding rectangles; contours below 18 square pixels are rejected.

The four operations span three course menu categories across two groups. Allocated Mats and MatVectors are released in a finally block. No trained model or server-side vision is used.

## Architecture and build

`index.html` and `style.css` provide the responsive interface; `app.js` handles Canvas, uploads, OpenCV.js/WASM, benchmark generation and rendering. `sw.js` caches static assets for offline reopening after initial caching. `build.cjs` copies the two sample assets and five separate benchmark photographs and the pinned @techstark/opencv-js 4.10.0-release.1 runtime and license into `dist/`. `netlify.toml` configures the build and publish folder. Images are resized to a maximum longest side of 800 pixels; inputs must have identical original dimensions.

```sh
npm install
npm run build
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. For the automated browser tests, run `npx playwright install chromium` and `npm run verify`. GitHub Actions (`.github/workflows/verify.yml`) runs the same tests and uploads benchmark JSON, screenshots and reports. The simplified interface tests slider endpoints and midpoint, highlighting, navigation, request privacy, invalid inputs and identical JPEGs. The earlier, expanded interface passed all 14 check groups in Chromium (run https://github.com/wilmarycmf/parallax/actions/runs/48905088087). The Clean Final Edition passed all 11 browser check groups (https://github.com/wilmarycmf/parallax/actions/runs/48910031322). This demo-asset revision requires a fresh CI run.

## Scientific evaluation

`makeCase` creates 30 deterministic photographic pairs (60 image instances, 480 × 320) from crops of five source photographs: night sky, coffee cup, cat, rocket launch and astronaut. The five cases in each of six categories use independently specified edit coordinates: local brightening (+85 RGB), local darkening (-85), copied photographic patches, subtle edits (+8), local edits with global exposure interference (+45 outside, +100 inside), and unchanged controls. The global exposure change is treated as nuisance, not a target edit. Each source contributes one pair per edit category (six pairs per source). These are controlled edits, not 60 independent photographs or a representative real-world dataset. The optional original/edited demo pair is not included in the evaluation score.

`score` matches detected regions one-to-one to unused ground truth boxes at IoU ≥ 0.30. Exact pairs have no extra or missed detections. Fixed threshold 28, minimum contour area 18, Gaussian 3 × 3. Precision = TP/(TP+FP); recall = TP/(TP+FN); exact accuracy = exact pairs/30.

A local run of the actual OpenCV.js 4.10.0 WebAssembly algorithm using Node.js and Skia Canvas returned 18/30 exact pairs (60%), 14 true positives, 6 false positives, 11 false negatives, 70% precision and 56% recall. All five unchanged controls matched. Mean algorithm time was 2.08 ms (hardware dependent, excluding startup and rendering). The Clean Final Edition browser run (https://github.com/wilmarycmf/parallax/actions/runs/48910031322) reproduced all counts and measured a mean of 2.72 ms. The benchmark assets and algorithm are unchanged in the Christmas demo revision; a fresh browser run is pending. Earlier geometric benchmark results do not apply to this dataset.

- Case 16 (subtle edit): expected one, detected zero; an eight-level RGB change falls below threshold 28.
- Case 21 (exposure interference): expected one, detected one, but IoU was below the cutoff because the global brightness change obscured localization of the intended edit.

## Limits, privacy and responsible use

Aligned inputs are required. Lighting, movement, compression and small differences can cause false or missed detections. Controlled edits of five source photographs do not represent diverse real-world photographs. Do not treat results as proof of tampering or rely on them for medical or safety decisions. Use personal photos only with consent. Pixels stay on-device and are not persisted by this revision. Offline use depends on previously cached app assets.

## Credits and AI disclosure

Course: CAI 2840 Labs 01, 02, 05, 08; Dr. Ernesto Lee, *The Browser Is the Computer* (course masterclass). Photographic test variants are generated by `app.js` from five source photographs; no external benchmark labels or trained model. Additional photographs distributed with scikit-image (https://scikit-image.org/docs/stable/api/skimage.data.html): coffee — Rachel Michetti / Pikolo Espresso Bar (CC0); Chelsea the cat — Stefan van der Walt (CC0); DSCOVR launch — SpaceX (public domain); Eileen Collins — NASA (public domain). Converted losslessly to WebP for local use. Demo original supplied by Wilmary Montiel with Pexels source link https://www.pexels.com/photo/orange-and-white-cat-sitting-near-grass-12849432/ (listed contributor: Nothing Ahead; https://www.pexels.com/license/). The Christmas version is an AI-assisted edit, not a second camera capture. The night sky benchmark photograph was supplied separately; its apparent source is Greg Rakozy on Unsplash (https://unsplash.com/photos/silhouette-of-man-standing-on-rock-while-looking-in-sky-0LU4vO5iFpM); verify provenance before redistribution. OpenCV.js 4.10 documentation: https://docs.opencv.org/4.10.0/; distribution: https://www.npmjs.com/package/@techstark/opencv-js (Apache-2.0, license copied into the build). Browser APIs: https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API, https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API. ChatGPT assisted with implementation, debugging, dataset generation, testing and documentation under the student's design and project direction.
