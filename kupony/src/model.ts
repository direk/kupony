export const formats: Record<string, { label: string; bcid: string }> = {
  CODE_128: { label: 'Code 128', bcid: 'code128' }, EAN_13: { label: 'EAN-13', bcid: 'ean13' },
  EAN_8: { label: 'EAN-8', bcid: 'ean8' }, UPC_A: { label: 'UPC-A', bcid: 'upca' },
  CODE_39: { label: 'Code 39', bcid: 'code39' },
  CODE_93: { label: 'Code 93', bcid: 'code93ext' }, ITF: { label: 'ITF', bcid: 'interleaved2of5' },
  CODABAR: { label: 'Codabar', bcid: 'rationalizedCodabar' }, QR_CODE: { label: 'QR', bcid: 'qrcode' },
  DATA_MATRIX: { label: 'Data Matrix', bcid: 'datamatrix' }, PDF_417: { label: 'PDF417', bcid: 'pdf417' },
  AZTEC: { label: 'Aztec', bcid: 'azteccode' },
};
export interface Coupon {
  id: string; store: string; title: string; discount: string; notes: string; code: string;
  format: string; validFrom: string; validTo: string; weekdays: number[]; used: boolean; createdAt: string;
}
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function status(c: Coupon, now = new Date()): 'used' | 'expired' | 'upcoming' | 'today' {
  const today = localDate(now);
  if (c.used) return 'used';
  if (c.validTo && c.validTo < today) return 'expired';
  if (c.validFrom && c.validFrom > today) return 'upcoming';
  if (c.weekdays.length && !c.weekdays.includes((now.getDay() + 6) % 7)) return 'upcoming';
  return 'today';
}
export function daysLeft(c: Coupon): number | null {
  if (!c.validTo) return null;
  return Math.round((Date.parse(c.validTo + 'T12:00:00Z') - Date.parse(localDate() + 'T12:00:00Z')) / 86400000);
}
