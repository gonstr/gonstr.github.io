// Offline helper. Run with playwright-core and @mediapipe/tasks-vision installed
// in Node's module path. Arguments: model.task, frame directory, output.json.
// Frames: throw-z-0.jpg ... (rear), throw-7-0.jpg ... (split front / rear).
// Only normalized joint measurements are saved. No frames enter the build.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const [model, dir, output] = process.argv.slice(2);
const lib = path.dirname(require.resolve('@mediapipe/tasks-vision'));
async function extract() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    // Serve the model and WASM in-memory. No uploads or external requests.
    await page.route('**/*', (route) => {
      const file = new URL(route.request().url()).pathname.slice(1);
      if (!file) return route.fulfill({ contentType: 'text/html', body: '<html></html>' });
      if (file === 'model.task') return route.fulfill({ path: model });
      if (file === 'vision_bundle.mjs' || /^wasm\/[\w.]+$/.test(file))
        return route.fulfill({ path: path.join(lib, file) });
      return route.abort();
    });
    await page.goto('http://localhost/');
    await page.evaluate(async () => {
      const { FilesetResolver, PoseLandmarker } = await import('/vision_bundle.mjs');
      window.pose = await PoseLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('/wasm'), {
        baseOptions: { modelAssetPath: '/model.task' },
        minPoseDetectionConfidence: 0.3,
        minPosePresenceConfidence: 0.35,
      });
    });
    const result = {};
    for (const [key, prefix] of [
      ['backhand', 'z'],
      ['forehand', '7'],
    ]) {
      const frames = fs
        .readdirSync(dir)
        .filter((f) => f.startsWith('throw-' + prefix + '-') && f.endsWith('.jpg'))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      const raw = [];
      for (const frame of frames) {
        const data = fs.readFileSync(path.join(dir, frame)).toString('base64');
        raw.push(
          await page.evaluate(
            async ({ data, split }) => {
              const img = new Image();
              img.src = 'data:image/jpeg;base64,' + data;
              await img.decode();
              const canvas = document.createElement('canvas');
              canvas.width = img.width / (split ? 2 : 1);
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, split ? -canvas.width : 0, 0);
              const joints = window.pose.detect(canvas).worldLandmarks[0];
              if (!joints) return null;
              const vec = (i, j) => ['x', 'y', 'z'].map((c) => joints[i][c] - joints[j][c]);
              const bend = (a, b, c) => {
                const u = vec(a, b),
                  v = vec(b, c);
                const dot = u.reduce((s, x, i) => s + x * v[i], 0) / (Math.hypot(...u) * Math.hypot(...v));
                return Math.acos(Math.min(1, Math.max(-1, dot)));
              };
              const shoulders = vec(12, 11);
              const wrist = vec(16, 12);
              return [
                bend(12, 14, 16),
                bend(11, 13, 15),
                bend(24, 26, 28),
                bend(23, 25, 27),
                Math.abs(shoulders[0]) / Math.hypot(...shoulders),
                -wrist[1],
                vec(14, 12)[0],
              ];
            },
            { data, split: prefix === '7' },
          ),
        );
      }
      const valid = raw.filter(Boolean);
      console.log(key, valid.length, 'of', frames.length);
      if (valid.length < 4) throw Error('Insufficient pose detections');
      // Fill occluded frames and suppress single-frame landmark jumps.
      const samples = raw.map((row, i) => row || raw.slice(i).find(Boolean) || valid.at(-1));
      result[key] = samples.map((row, i) =>
        row.map(
          (val, j) => +((2 * val + (samples[i - 1] || row)[j] + (samples[i + 1] || row)[j]) / 4).toFixed(3),
        ),
      );
    }
    fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  } finally {
    await browser.close();
  }
}
extract().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
