import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { parseCouponText, type OcrReading } from './ocr-parser';
import { orderedOcrText } from './ocr-layout';

export interface PreparedPhoto { canvas: HTMLCanvasElement; preview: string; smallText: boolean; barcodeRegions: number }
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
    const smallText = Math.max(width,height) < 1400;
    const scale = Math.min(smallText ? Math.min(3,1600/Math.max(width,height)) : 1,2600/Math.max(width,height),Math.sqrt(4_000_000/(width*height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(width*scale)); canvas.height = Math.max(1,Math.round(height*scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Ta przeglądarka nie obsługuje odczytu zdjęć.');
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#fff'; context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    const thumb = document.createElement('canvas');
    const ratio = Math.min(1,700/Math.max(canvas.width,canvas.height));
    thumb.width = Math.max(1,Math.round(canvas.width*ratio)); thumb.height = Math.max(1,Math.round(canvas.height*ratio));
    thumb.getContext('2d')!.drawImage(canvas,0,0,thumb.width,thumb.height);
    return {canvas, preview:thumb.toDataURL('image/jpeg',.8), smallText, barcodeRegions:countBarcodeRegions(image,width,height)};
  } catch (error) {
    if (signal.aborted) throw canceled();
    throw error instanceof Error && !('EncodingError' === error.name) ? error : new Error('Nie można otworzyć zdjęcia. Wybierz plik JPG lub PNG.');
  } finally { URL.revokeObjectURL(url); }
}

export async function recognizePhoto(canvas: HTMLCanvasElement, signal: AbortSignal, progress: (value: number) => void, options: {smallText?: boolean; knownStores?: string[]} = {}) {
  if (signal.aborted) throw canceled();
  const base = new URL('./ocr/',document.baseURI);
  let worker: Worker | undefined;
  let alternate: HTMLCanvasElement | undefined;
  let pass = 0;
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
      progress(event.status === 'recognizing text' ? (pass ? .7 + .29*event.progress : .4 + .28*event.progress) : .05 + .3*event.progress);
    },
  });
  // A canceled initialization may finish later. Dispose it without using its result.
  void ready.then(value => { if (stopped || signal.aborted) void value.terminate(); }, () => {});
  try {
    worker = await Promise.race([ready,failure]);
    if (signal.aborted || stopped) throw canceled();
    const read = async (image: HTMLCanvasElement, mode: PSM): Promise<OcrReading> => {
      await Promise.race([worker!.setParameters({tessedit_pageseg_mode:mode,preserve_interword_spaces:'1'}),failure]);
      const result = await Promise.race([worker!.recognize(image,{}, {text:true,blocks:true}),failure]);
      if (signal.aborted || stopped) throw canceled();
      return {text:orderedOcrText(result.data.blocks,result.data.text).slice(0,20000),confidence:result.data.confidence};
    };
    const readings = [await read(canvas,options.smallText ? PSM.SINGLE_BLOCK : PSM.SPARSE_TEXT)];
    const proposal = parseCouponText(readings[0].text,options.knownStores);
    let partial = false;
    if (!proposal.fields.store || !proposal.fields.discount || !proposal.fields.validTo || proposal.warnings.length || readings[0].confidence < 70) {
      pass = 1;
      alternate = enhanceText(canvas,options.smallText ? 4/3 : 1);
      try { readings.push(await read(alternate,options.smallText ? PSM.SPARSE_TEXT : PSM.SINGLE_BLOCK)); }
      catch (error) { if (signal.aborted) throw error; partial = true; }
    }
    if (signal.aborted) throw canceled();
    progress(1);
    return {readings,text:readings.map((reading,i) => readings.length > 1 ? `Odczyt ${i+1}:\n${reading.text}` : reading.text).join('\n\n'),confidence:Math.max(...readings.map(r => r.confidence)),partial};

  } finally {
    stopped = true;
    signal.removeEventListener('abort',abort);
    window.clearTimeout(timer);
    if (worker) await worker.terminate();
    if (alternate) { alternate.width = 1; alternate.height = 1; }
  }
}

/** Grayscale, restrained contrast stretch and sharpening for small receipt print. */
function enhanceText(source: HTMLCanvasElement, extraScale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const scale = Math.min(extraScale,Math.sqrt(4_000_000/(source.width*source.height)));
  canvas.width = Math.max(1,Math.round(source.width*scale)); canvas.height = Math.max(1,Math.round(source.height*scale));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source,0,0,canvas.width,canvas.height);
  const image = context.getImageData(0,0,canvas.width,canvas.height);
  const gray = new Uint8Array(canvas.width*canvas.height), histogram = new Uint32Array(256);
  for (let i=0;i<gray.length;i++) { const value = Math.round(image.data[i*4]*.299+image.data[i*4+1]*.587+image.data[i*4+2]*.114); gray[i]=value; histogram[value]++; }
  const cutoff = gray.length*.01;
  let low=0,high=255,count=0;
  while(low<255 && count+histogram[low]<cutoff) count+=histogram[low++];
  count=0; while(high>low && count+histogram[high]<cutoff) count+=histogram[high--];
  const range = Math.max(32,high-low), width=canvas.width;
  for(let i=0;i<gray.length;i++) {
    const x=i%width, y=Math.floor(i/width);
    // Avoid a hard binary threshold: it can erase pale strokes and Polish accents.
    const near = (gray[y*width+Math.max(0,x-2)]+gray[y*width+Math.min(width-1,x+2)]+gray[Math.max(0,y-2)*width+x]+gray[Math.min(canvas.height-1,y+2)*width+x])/4;
    const value = Math.max(0,Math.min(255,((gray[i]+.45*(gray[i]-near))-low)*255/range));
    image.data[i*4]=image.data[i*4+1]=image.data[i*4+2]=value; image.data[i*4+3]=255;
  }
  context.putImageData(image,0,0);
  return canvas;
}

/** Detect separate tall bands of vertical bars, including an undecodable fragment. */
function countBarcodeRegions(source: CanvasImageSource, width: number, height: number): number {
  const sample=document.createElement('canvas'), scale=Math.min(1,600/Math.max(width,height));
  sample.width=Math.max(1,Math.round(width*scale)); sample.height=Math.max(1,Math.round(height*scale));
  const context=sample.getContext('2d')!;
  context.drawImage(source,0,0,sample.width,sample.height);
  const pixels=context.getImageData(0,0,sample.width,sample.height).data;
  const values=new Uint8Array(sample.width*sample.height), histogram=new Uint32Array(256);
  for(let i=0;i<values.length;i++) { const v=Math.round(pixels[i*4]*.299+pixels[i*4+1]*.587+pixels[i*4+2]*.114); values[i]=v; histogram[v]++; }
  let paper=0,total=0; while(paper<255 && total<values.length*.9) total+=histogram[paper++];
  const threshold=Math.max(40,Math.min(160,paper*.65)), bands:{from:number;to:number}[]=[];
  for(let y=0;y<sample.height;y++) {
    let transitions=0,previous=false;
    for(let x=Math.floor(sample.width*.08);x<sample.width*.92;x++) {
      const dark=values[y*sample.width+x]<threshold;
      if(x>Math.floor(sample.width*.08) && dark!==previous) transitions++;
      previous=dark;
    }
    if(transitions<40) continue;
    const last=bands[bands.length-1];
    if(last && y<=last.to+2) last.to=y; else bands.push({from:y,to:y});
  }
  return bands.filter(b=>b.to-b.from>=Math.max(14,sample.height*.03)).length;
}
