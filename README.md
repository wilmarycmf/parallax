# PARALLAX — Image Difference Detector

A one-page computer vision tool for Wilmary Montiel, a CAI 2840 student at Miami Dade College, and other introductory computer vision students. Looking at two images by eye can miss subtle differences; using a notebook involves changing inputs, running cells and inspecting output separately. Parallax combines these steps in one browser interface. No measured time savings or interviews are claimed.

Existing site: https://parallax-onjf.netlify.app/ — verify the current deployment after publishing this revision.

## How to use

1. Choose an original image and an updated image with the same dimensions and viewpoint, or select **Load sample images**.
2. Select **Compare images** for your uploads. Blue boxes indicate candidate changes; the page reports region count and algorithm time.
3. Drag the before/after slider to reveal either image. Uncheck **Highlight changes** to inspect unannotated images.
4. Expand **Adjust sensitivity & see processing steps** to change the threshold and view the RGB difference, Gaussian-filtered difference and binary mask.
5. **Download result** exports the annotated updated image as PNG. The **Saved comparison** section saves, restores or deletes the latest result on this device. Open **How it works** to see the benchmark and observed failures.

## Computer vision techniques

All four operations perform real processing in `app.js`, function `analyze`:

- Lab 01, Group A — `cv.absdiff`, `cv.split`, `cv.max`: maximum absolute RGB-channel difference, retaining color changes that grayscale may hide.
- Lab 08, Group A — `cv.GaussianBlur`: 3 × 3 Gaussian filtering to reduce isolated noise.
- Lab 02, Group A — `cv.threshold`: binary mask of filtered differences at or above the selected threshold (default 28).
- Lab 05, Group B — `cv.findContours`, `cv.contourArea`, `cv.boundingRect`: external contours and bounding rectangles; contours below 18 square pixels are rejected.

The four operations span three course menu categories across two groups. Allocated Mats and MatVectors are released in a finally block. No trained model or server-side vision is used.

## Architecture and build

`index.html` and `style.css` provide the responsive interface; `app.js` handles Canvas, uploads, OpenCV.js/WASM, benchmark generation, rendering, export and IndexedDB storage. `sw.js` caches static assets for offline reopening after initial caching. `build.cjs` copies the pinned @techstark/opencv-js 4.10.0-release.1 runtime and license into `dist/`. `netlify.toml` configures the build and publish folder. Images are resized to a maximum longest side of 800 pixels; inputs must have identical original dimensions.

```sh
npm install
npm run build
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. For the automated browser tests, run `npx playwright install chromium` and `npm run verify`. GitHub Actions (`.github/workflows/verify.yml`) runs the same tests and uploads benchmark JSON, screenshots and reports. This revision extends the suite to test slider endpoints and midpoint, highlighting, navigation, repeat threshold changes, request privacy, invalid inputs and identical JPEGs. A CI pass is required before treating these tests as verified.

## Scientific evaluation

`makeCase` creates 30 deterministic synthetic pairs (60 images, 480 × 320), five each for color changes, removed objects, added objects, position shifts, degradation and unchanged controls. The generator records expected regions independently of the detector; degradation is treated as nuisance rather than a target change. `score` matches predicted regions one-to-one to unused ground truth boxes at IoU ≥ 0.30. Exact pairs have no extra or missed detections. Fixed threshold 28, minimum contour area 18, Gaussian 3 × 3. Precision = TP/(TP+FP); recall = TP/(TP+FN); exact accuracy = exact pairs/30.

A fresh run of this revision's generator and algorithm on December 11, 2026, using the bundled OpenCV.js 4.10.0 WebAssembly runtime in Node.js with Skia Canvas, returned 24/30 exact pairs (80%), 20 true positives, 7 false positives, 5 false negatives, 74.1% precision and 80% recall. All five unchanged controls matched. Mean algorithm time was 2.80 ms (excludes image generation, startup and rendering; hardware dependent). The browser benchmark reruns locally and displays its own results; the Node result is not an end-to-end browser test. Local Chromium navigation was blocked by the environment, so fresh browser and deployment verification remain pending.

- Case 5 (color shift): expected one, detected zero; an eight-level color change falls below the threshold.
- Case 24 (degraded image): expected one, detected one, but IoU was below the matching cutoff. Global brightness and noise generate a false region and obscure the intended change.

## Limits, privacy and responsible use

Aligned inputs are required. Lighting, movement, compression and small differences can cause false or missed detections. Synthetic shapes do not represent diverse real photographs. Do not treat results as proof of tampering or rely on them for medical or safety decisions. Use personal photos only with consent. Pixels stay on-device; explicitly saved comparisons persist in same-origin IndexedDB until deleted or browser storage is cleared. Offline use depends on previously cached app assets. Exported files and local storage are not permanent backups.

## Credits and AI disclosure

Course: CAI 2840 Labs 01, 02, 05, 08; Dr. Ernesto Lee, *The Browser Is the Computer* (course masterclass). Synthetic data is generated by `app.js`; no external dataset or trained model. OpenCV.js 4.10 documentation: https://docs.opencv.org/4.10.0/; distribution: https://www.npmjs.com/package/@techstark/opencv-js (Apache-2.0, license copied into the build). Browser APIs: https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API, https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API, https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API. ChatGPT assisted with implementation, debugging, dataset generation, testing and documentation under the student's design and project direction.
