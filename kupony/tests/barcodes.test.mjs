import { test } from 'node:test';
import assert from 'node:assert/strict';
import bwipjs from 'bwip-js/node';
import { PNG } from 'pngjs';
import zxing from '@zxing/library';
const { MultiFormatReader, BarcodeFormat, DecodeHintType, RGBLuminanceSource, HybridBinarizer, BinaryBitmap } = zxing;
const cases = [
  ['CODE_128', 'code128', '001234567890123456789'],
  ['EAN_13', 'ean13', '5901234123457'],
  ['EAN_8', 'ean8', '96385074'],
  ['UPC_A', 'upca', '012345678905'],
  ['CODE_39', 'code39', 'ABC12345'],
  ['CODE_93', 'code93ext', 'Abc12345'],
  ['ITF', 'interleaved2of5', '001234567890'],
  ['CODABAR', 'rationalizedCodabar', 'A123456A'],
  ['QR_CODE', 'qrcode', 'KUPON-001234-2026'],
  ['DATA_MATRIX', 'datamatrix', '001234567890123456'],
  ['PDF_417', 'pdf417', 'KUPON-001234567890'],
  ['AZTEC', 'azteccode', 'KUPON-001234567890'],
];
for (const [format, bcid, text] of cases) {
  test(`${format}: rendered code preserves its payload and format`, async () => {
    const png = PNG.sync.read(await bwipjs.toBuffer({bcid, text, scale:3, height:22, padding:14, backgroundcolor:'FFFFFF', parsefnc:false, includecheck:format === 'CODE_93'}));
    const luminance = new Uint8ClampedArray(png.width * png.height);
    for (let i=0; i<luminance.length; i++) luminance[i] = (png.data[i*4] + 2 * png.data[i*4+1] + png.data[i*4+2]) / 4;
    const reader = new MultiFormatReader();
    const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat[format]]], [DecodeHintType.TRY_HARDER,true], [DecodeHintType.ASSUME_GS1,true], [DecodeHintType.RETURN_CODABAR_START_END,true]]);
    const result = reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luminance,png.width,png.height))), hints);
    assert.equal(result.getText(),text);
    assert.equal(BarcodeFormat[result.getBarcodeFormat()],format);
  });
}
