# PARALLAX — Image Difference Detector

A simple browser-local visual change detector for introductory computer vision students. Compare two aligned images, detect changed areas and see the OpenCV processing stages without writing code. No account or processing server. All image processing runs on the device.

Live site: https://parallax-onjf.netlify.app/ (upload-first revision requires live deployment verification).

## How to use

1. Upload an original image.
2. Upload a changed image with the same original dimensions and viewpoint.
3. Select **Detect differences**. Blue bounding boxes show candidate changed areas; the result reports the count and computation time.

Choose **Try working example** to load and immediately compare a synthetic image pair. The optional Detection settings and processing steps section contains the adjustable threshold, RGB difference map, Gaussian-filtered difference and binary mask. Use Export result to download an annotated PNG. Save locally and Restore saved result use IndexedDB; Delete saved result removes the saved comparison. Processing dimensions are capped at 800 pixels on the longest side, preserving aspect ratio. User images are never transmitted to a server.

## Course techniques

All four techniques are implemented in `app.js`, function `analyze`:
- Lab 01 / Group A: `cv.absdiff`, `cv.split`, `cv.max` compute maximum absolute RGB channel difference.
- Lab 08 / Group A: `cv.GaussianBlur` smooths isolated noise (3 × 3 kernel).
- Lab 02 / Group A: `cv.threshold` creates a binary mask (default 28).
- Lab 05 / Group B: `cv.findContours`, `cv.contourArea`, `cv.boundingRect` localize candidate changes (minimum contour area 18).
Every allocated Mat and MatVector is released in a finally block. Canvas displays images. `sw.js` caches the local assets for offline reopening after a successful initial visit.

## Evaluation

The How it works section runs 30 deterministic synthetic pairs (60 images) with known expected bounding boxes using default parameters, separate from the interactive threshold. A one-to-one match requires intersection-over-union ≥ 0.30. An exact pair has no extra or missing detections. The benchmark displays results and two concrete failure cases. Preliminary native OpenCV validation on browser-generated input images returned 24/30 exact pairs, 20 true detections, 7 false alarms, 5 missed changes (74.1% precision, 80.0% recall). This native reference is not verification of the updated browser revision; inspect the actual deployed benchmark and GitHub Actions report.

## Build and publish

Run `npm install` and `npm run build` to create `dist/`. The pinned npm dependency @techstark/opencv-js 4.10.0-release.1 contains the real OpenCV.js WebAssembly runtime. The build copies it into the static site; no CDN or fallback detector runs at page load. For local serving, run `python3 -m http.server 8000 --directory dist`, then open localhost:8000. Netlify imports this repository and uses `netlify.toml` to run the build and publish `dist/`.

Run `npx playwright install chromium` and `npm run verify` for isolated Chromium acceptance checks. GitHub Actions runs those tests and uploads the real benchmark JSON, screenshots and verification report. Tests check WASM instantiation, benchmark controls, working example, custom uploads, threshold, IndexedDB save/restore/delete, PNG export, offline reload, and a fresh 390px mobile viewport. A pending or failed workflow is not a pass.

## Limits, responsibility and sources

Aligned inputs are required; perspective, shadows, compression or tiny changes can cause errors. The benchmark uses synthetic shapes, not a representative set of real photographs. Do not use this educational application to authenticate evidence or make medical or safety decisions. Images remain in memory or in the browser's storage only when explicitly saved.

Original synthetic artwork generated in app.js; no external dataset or trained model. CAI 2840 Labs 01, 02, 05, 08; Ernesto Lee, The Browser Is the Computer. OpenCV.js: https://docs.opencv.org/4.10.0/; npm distribution https://www.npmjs.com/package/@techstark/opencv-js (Apache-2.0); MDN Canvas, IndexedDB and Service Worker documentation. ChatGPT assisted implementation, evaluation, documentation and refinement of the upload-first user experience.
