// Puts the camera's readers next to the app, so a phone never fetches them from another company.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const from = (name, file = 'package.json') => dirname(require.resolve(`${name}/${file}`));
const out = join(dirname(fileURLToPath(import.meta.url)), '../public/vision/lib');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const hands = join(dirname(require.resolve('@mediapipe/tasks-vision')), 'wasm');
cpSync(hands, join(out, 'hands'), { recursive: true });

cpSync(join(from('tesseract.js'), 'dist/worker.min.js'), join(out, 'worker.min.js'));
const core = from('tesseract.js-core');
for (const kind of ['', '-simd', '-relaxedsimd'])
  cpSync(
    join(core, `tesseract-core${kind}-lstm.wasm.js`),
    join(out, `tesseract-core${kind}-lstm.wasm.js`),
  );
cpSync(
  join(from('@tesseract.js-data/eng'), '4.0.0_best_int/eng.traineddata.gz'),
  join(out, 'eng.traineddata.gz'),
);
