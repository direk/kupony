import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, copyFile, readdir, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/ocr');
const packageDir = name => dirname(require.resolve(`${name}/package.json`));
await mkdir(out, { recursive: true });
await copyFile(resolve(packageDir('tesseract.js'), 'dist/worker.min.js'), resolve(out, 'worker.min.js'));
const core = packageDir('tesseract.js-core');
for (const name of await readdir(core)) {
  if (/^tesseract-core.*\.wasm(?:\.js)?$/.test(name)) await copyFile(resolve(core,name),resolve(out,name));
}
for (const language of ['pol','eng']) {
  await copyFile(resolve(packageDir(`@tesseract.js-data/${language}`),`4.0.0_best_int/${language}.traineddata.gz`),resolve(out,`${language}.traineddata.gz`));
}
// Tesseract reports errors through postMessage. Close a failed worker even when
// initialization failed before createWorker could return a terminate() handle.
await writeFile(resolve(out,'worker-local.js'), `const send = self.postMessage.bind(self);
self.postMessage = (data, ...rest) => { send(data, ...rest); if (data?.status === 'reject') self.close(); };
importScripts(new URL('./worker.min.js', self.location.href).href);
`);
await copyFile(resolve(core,'LICENSE'),resolve(out,'TESSERACT-LICENSE.txt'));
console.log('Lokalne pliki OCR i języki pol/eng przygotowane.');
