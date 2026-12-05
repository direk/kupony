import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';

export interface PreparedPhoto { canvas: HTMLCanvasElement; preview: string }
const canceled = () => new DOMException('Anulowano odczyt zdjęcia.', 'AbortError');
export async function preparePhoto(file: File, signal: AbortSignal): Promise<PreparedPhoto> {
  if (file.size > 20 * 1024 * 1024) throw new Error('Zdjęcie jest za duże. Wybierz plik do 20 MB.');
  if (!file.type.startsWith('image/')) throw new Error('Wybierz zdjęcie kuponu.');
  if (signal.aborted) throw canceled();
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (signal.aborted) throw canceled();
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height) throw new Error('Nie można odczytać wymiarów zdjęcia.');
    const scale = Math.min(1,2600/Math.max(width,height),Math.sqrt(4_000_000/(width*height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(width*scale)); canvas.height = Math.max(1,Math.round(height*scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Ta przeglądarka nie obsługuje odczytu zdjęć.');
    context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const thumb = document.createElement('canvas');
    const ratio = Math.min(1,700/Math.max(canvas.width,canvas.height));
    thumb.width = Math.max(1,Math.round(canvas.width*ratio)); thumb.height = Math.max(1,Math.round(canvas.height*ratio));
    thumb.getContext('2d')!.drawImage(canvas,0,0,thumb.width,thumb.height);
    return {canvas, preview:thumb.toDataURL('image/jpeg',.8)};
  } catch (error) {
    if (signal.aborted) throw canceled();
    throw error instanceof Error && !('EncodingError' === error.name) ? error : new Error('Nie można otworzyć zdjęcia. Wybierz plik JPG lub PNG.');
  } finally { URL.revokeObjectURL(url); }
}

export async function recognizePhoto(canvas: HTMLCanvasElement, signal: AbortSignal, progress: (value: number) => void) {
  if (signal.aborted) throw canceled();
  const base = new URL('./ocr/',document.baseURI);
  let worker: Worker | undefined;
  let stopped = false;
  let rejectFailure: (reason: unknown) => void = () => {};
  const failure = new Promise<never>((_,reject) => { rejectFailure = reject; });
  const abort = () => {
    stopped = true;
    if (worker) void worker.terminate();
    rejectFailure(canceled());
  };
  const fail = () => {
    stopped = true;
    rejectFailure(new Error('Nie udało się uruchomić lokalnego OCR. Sprawdź połączenie z aplikacją i spróbuj ponownie.'));
  };
  signal.addEventListener('abort',abort,{once:true});
  const timer = window.setTimeout(() => { fail(); if (worker) void worker.terminate(); },90_000);
  // All paths are explicit and on the application's own origin. Never use CDN defaults.
  const ready = createWorker(['pol','eng'],OEM.LSTM_ONLY,{
    workerPath:new URL('worker-local.js',base).href,
    corePath:base.href,
    langPath:base.href.replace(/\/$/,''),
    workerBlobURL:false,
    cacheMethod:'none',
    gzip:true,
    errorHandler:fail,
    logger:event => {
      if (stopped || signal.aborted) return;
      progress(event.status === 'recognizing text' ? .4 + .6*event.progress : .05 + .3*event.progress);
    },
  });
  // A canceled initialization may finish later. Dispose it without using its result.
  void ready.then(value => { if (stopped || signal.aborted) void value.terminate(); }, () => {});
  try {
    worker = await Promise.race([ready,failure]);
    if (signal.aborted || stopped) throw canceled();
    await Promise.race([worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT,preserve_interword_spaces:'1'}),failure]);
    const result = await Promise.race([worker.recognize(canvas),failure]);
    if (signal.aborted || stopped) throw canceled();
    progress(1);
    return {text:result.data.text.slice(0,20000),confidence:result.data.confidence};
  } finally {
    stopped = true;
    signal.removeEventListener('abort',abort);
    window.clearTimeout(timer);
    if (worker) await worker.terminate();
  }
}
