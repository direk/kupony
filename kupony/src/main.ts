import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import bwipjs from 'bwip-js/browser';
import { formats, status, daysLeft, localDate, type Coupon } from './model';
import './style.css';
import { initTheme } from './theme';
import { parseCouponReadings, type OcrField } from './ocr-parser';

const icons: Record<string, string> = {
 palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="9" r=".7"/><circle cx="13" cy="7" r=".7"/><circle cx="17" cy="11" r=".7"/><path d="M7 16h6l-1 5"/>',
 sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 moon: '<path d="M20.5 13A9 9 0 0 1 11 3.5 9 9 0 1 0 20.5 13Z"/>',
 ticket: '<path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5Z"/><path d="M15 5v2m0 3v1m0 3v1m0 3v1M7 9h4m-4 6h4"/>',
 scan: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M7 7v10m3-10v10m4-10v10m3-10v10"/>',
 plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="10.8" cy="10.8" r="7"/><path d="m16 16 5 5"/>',
 close: '<path d="m6 6 12 12M6 18 18 6"/>', calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
 arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>', check: '<path d="m5 12 4 4L19 6"/>',
 photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1"/><path d="m3 17 6-5 4 3 4-5 4 6"/>',
 edit: '<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-4-4L5 15l-1 5Z"/>',
 download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
const icon = (name: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.ticket}</svg>`;
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const weekdays = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'];
let coupons: Coupon[] = [], activeFilter = 'active', search = '', storeFilter = '', loading = true, loadError = '';
let controls: IScannerControls | undefined, scanSession = 0;
let wakeLock: WakeLockSentinel | undefined;
let currentCoupon: Coupon | undefined;
let lastDate = localDate();
let photoController: AbortController | undefined;
interface PhotoReview { text: string; preview: string; warnings: string[]; applied: (OcrField | 'code')[] }

const app = $('#app');
app.innerHTML = `
<div class="shell"><main><header class="topbar"><div class="topbar-inner"><a href="./" class="brand" aria-label="kupON — strona główna">${icon('ticket')}<span>kup<span class="brand-dot">ON</span></span></a><div class="topbar-actions"><label class="theme-picker" id="theme-picker"><span id="theme-icon" aria-hidden="true"></span><select id="theme-select" aria-label="Motyw aplikacji"><option value="home-assistant">Motyw Home Assistant</option><option value="dark">Ciemny</option><option value="light">Jasny</option></select></label><button class="icon-button" data-action="export" title="Eksportuj kopię kuponów" aria-label="Eksportuj kopię kuponów">${icon('download')}</button></div></div></header>
<section class="page"><div class="page-heading"><div><h1>Moje kupony<span>.</span></h1><p>Dobry rabat zawsze pod ręką.</p></div><button class="primary desktop-add" data-action="scan">${icon('plus')} Dodaj kupon</button></div>
<div id="stats" class="stats"></div>
<div class="wallet-heading"><h2>Twój portfel</h2><button class="text-button" data-action="manual">Dodaj ręcznie ${icon('plus')}</button></div>
<div class="tools"><label class="search">${icon('search')}<input id="search" type="search" placeholder="Szukaj sklepu lub kuponu…" aria-label="Szukaj kuponów"></label><select id="store-filter" aria-label="Filtruj według sklepu"><option value="">Wszystkie sklepy</option></select></div>
<div class="tabs" role="group" aria-label="Status kuponów"><button data-filter="active" class="active">Aktywne <span id="active-count">0</span></button><button data-filter="today">Na dziś</button><button data-filter="archive">Archiwum</button></div>
<div id="list" class="coupon-grid" aria-live="polite"></div>
<footer class="page-footer">${icon('ticket')} Papier zostaw w domu. Rabaty weź ze sobą.</footer></section></main></div>
<button class="primary floating-add" data-action="scan">${icon('scan')} Dodaj kupon</button>
<dialog id="modal"><div id="modal-content"></div></dialog><div id="toast" role="status" class="toast" hidden></div>`;

const disposeTheme = initTheme($<HTMLSelectElement>('#theme-select'), (mode, label) => {
  $('#theme-icon').innerHTML = icon(mode === 'home-assistant' ? 'palette' : mode === 'dark' ? 'moon' : 'sun');
  $('#theme-picker').title = label;
});
window.addEventListener('pagehide', event => { if (!event.persisted) { disposeTheme(); photoController?.abort(); } });

async function api(path = '', method = 'GET', data?: unknown) {
  const response = await fetch(`./api/coupons${path}`, { method, headers: { 'Content-Type': 'application/json', 'X-Kupony-Request': '1' }, body: data === undefined ? undefined : JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Nie udało się połączyć.');
  return result;
}
function toast(message: string) {
  const el = $('#toast'); el.textContent = message; el.hidden = false;
  window.setTimeout(() => { el.hidden = true; }, 4500);
}
async function load() {
  try { coupons = await api(); loadError = ''; } catch { loadError = 'Nie udało się wczytać kuponów. Sprawdź połączenie z Home Assistant.'; }
  loading = false; render();
}
function dateLabel(value: string) { return new Date(value + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' }); }
function validity(c: Coupon) {
  const parts: string[] = [];
  if (c.validFrom && c.validTo && c.validFrom === c.validTo) parts.push(dateLabel(c.validTo));
  else { if (c.validFrom) parts.push(`Od ${dateLabel(c.validFrom)}`); if (c.validTo) parts.push(`Do ${dateLabel(c.validTo)}`); }
  if (!parts.length) parts.push('Bez określonej daty');
  if (c.weekdays.length) parts.push(c.weekdays.map(d => weekdays[d]).join(', '));
  return parts.join(' · ');
}
function render() {
  const active = coupons.filter(c => !['used', 'expired'].includes(status(c)));
  const today = active.filter(c => status(c) === 'today');
  const soon = active.filter(c => { const d = daysLeft(c); return d !== null && d >= 0 && d <= 3; });
  $('#stats').innerHTML = [ ['ticket', active.length, 'Aktywne kupony', 'purple'], ['calendar', today.length, 'Do użycia dzisiaj', 'green'], ['clock', soon.length, 'Kończą się do 3 dni', 'orange'] ].map(([i,n,t,color]) => `<div class="stat"><div class="stat-icon ${color}">${icon(String(i))}</div><div><strong>${n}</strong><span>${t}</span></div></div>`).join('');
  $('#active-count').textContent = String(active.length);
  const stores = [...new Set(coupons.map(c => c.store))].sort((a,b) => a.localeCompare(b, 'pl'));
  $('#store-filter').innerHTML = '<option value="">Wszystkie sklepy</option>' + stores.map(s => `<option ${s === storeFilter ? 'selected' : ''} value="${esc(s)}">${esc(s)}</option>`).join('');
  const filtered = coupons.filter(c => {
    const s = status(c);
    return (activeFilter === 'archive' ? ['used','expired'].includes(s) : activeFilter === 'today' ? s === 'today' : !['used','expired'].includes(s)) && (!storeFilter || c.store === storeFilter) && `${c.store} ${c.title} ${c.discount} ${c.notes}`.toLocaleLowerCase('pl').includes(search.toLocaleLowerCase('pl'));
  }).sort((a,b) => (a.validTo || '9999').localeCompare(b.validTo || '9999'));
  const list = $('#list');
  if (loading) { list.innerHTML = '<div class="empty"><p>Wczytuję Twój portfel…</p></div>'; return; }
  if (loadError) { list.innerHTML = `<div class="empty">${icon('clock')}<h3>Portfel chwilowo niedostępny</h3><p>${esc(loadError)}</p><button class="secondary" data-action="retry">Spróbuj ponownie</button></div>`; return; }
  if (!filtered.length) {
    list.innerHTML = `<div class="empty"><div class="empty-symbol">${icon('ticket')}</div><h3>${coupons.length ? 'Tu na razie jest pusto' : 'Pierwszy kupon? Zeskanuj go.'}</h3><p>${coupons.length ? 'Wybierz inną kategorię lub zmień wyszukiwanie.' : 'Dodaj papierowy kupon, uzupełnij rabat i termin.<br>Przy kasie wystarczy ekran telefonu.'}</p>${coupons.length ? '' : '<button class="primary" data-action="scan">' + icon('scan') + ' Zeskanuj pierwszy kupon</button>'}</div>`; return;
  }
  list.innerHTML = filtered.map(c => {
    const s = status(c), d = daysLeft(c), urgent = d !== null && d >= 0 && d <= 3 && !c.used;
    const label = s === 'used' ? 'Wykorzystany' : s === 'expired' ? 'Po terminie' : s === 'upcoming' ? 'Na później' : urgent ? d === 0 ? 'Ostatni dzień' : `Jeszcze ${d} dni` : 'Do użycia';
    const hue = [...c.store].reduce((n,ch) => n + ch.charCodeAt(0), 0) % 360;
    return `<article class="coupon-card"><div class="card-top"><div class="store-mark" style="--store-hue:${hue}">${esc(c.store.substring(0,2).toLocaleUpperCase('pl'))}</div><span class="store-name">${esc(c.store)}</span><button class="icon-button" data-edit="${c.id}" aria-label="Edytuj kupon ${esc(c.title)}">${icon('edit')}</button></div><div class="card-body"><span class="badge ${urgent ? 'warning' : s}">${label}</span><div class="discount">${esc(c.discount || 'Twój rabat')}</div><h3>${esc(c.title)}</h3>${c.notes ? `<p class="card-note">${esc(c.notes)}</p>` : ''}<div class="validity">${icon('calendar')}<span>${esc(validity(c))}</span></div></div><div class="ticket-divider"></div><button class="show-code" data-show="${c.id}">${icon('scan')} Pokaż kod ${icon('arrow')}</button></article>`;
  }).join('');
}
const modal = $<HTMLDialogElement>('#modal');
function releaseCamera() { controls?.stop(); controls = undefined; const video = document.querySelector<HTMLVideoElement>('#camera'); (video?.srcObject as MediaStream | null)?.getTracks().forEach(t => t.stop()); }
function stopCamera() { scanSession++; releaseCamera(); }
function cleanup() { photoController?.abort(); photoController = undefined; stopCamera(); void wakeLock?.release().catch(() => {}); wakeLock = undefined; currentCoupon = undefined; modal.classList.remove('checkout'); }
function closeModal() { modal.close(); cleanup(); }
modal.addEventListener('close', cleanup);
modal.addEventListener('cancel', cleanup);
function openModal(html: string, checkout = false) {
  cleanup(); modal.classList.toggle('checkout', checkout); $('#modal-content').innerHTML = html;
  if (!modal.open) modal.showModal();
}
function modalHeader(title: string, subtitle = '') { return `<div class="modal-header"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div><button class="icon-button" data-action="close" aria-label="Zamknij">${icon('close')}</button></div>`; }
function barcode(c: Pick<Coupon, 'code' | 'format'>) {
  if (!formats[c.format]) throw new Error('Nieobsługiwany format.');
  // SVG preserves crisp bars and quiet zones on high-density phone screens.
  return bwipjs.toSVG({ bcid: formats[c.format].bcid, text: c.code, scale: 3, height: 22, padding: 14, backgroundcolor: 'FFFFFF', barcolor: '000000', parsefnc: false, includecheck: c.format === 'CODE_93' });
}
function drawCode(c: Coupon) {
  try { $('#barcode').innerHTML = barcode(c); } catch { $('#barcode').textContent = 'Nie można odtworzyć tego kodu. Sprawdź format i treść w edycji.'; }
}
async function showCoupon(c: Coupon) {
  const valid = status(c) === 'today';
  openModal(`${modalHeader(esc(c.store), esc(c.title))}<div class="checkout-offer">${esc(c.discount || 'Twój kupon')}</div>${!valid ? `<div class="notice">${c.used ? 'Ten kupon jest oznaczony jako wykorzystany.' : status(c) === 'expired' ? 'Termin tego kuponu już minął.' : 'Ten kupon nie jest ważny dzisiaj.'}</div>` : ''}<p class="checkout-validity">${esc(validity(c))}</p><div class="barcode-container"><div id="barcode" role="img" aria-label="Kod kuponu ${esc(formats[c.format]?.label || c.format)}"></div><code class="barcode-value">${esc(c.code)}</code><span class="code-format">${esc(formats[c.format]?.label || c.format)}</span></div><p class="checkout-hint">Zwiększ jasność ekranu i pokaż kod przy kasie.</p>${c.notes ? `<p class="checkout-notes">${esc(c.notes)}</p>` : ''}<button class="primary full" id="toggle-used">${icon('check')} ${c.used ? 'Przywróć jako niewykorzystany' : 'Oznacz jako wykorzystany'}</button><button class="text-button full" data-edit="${c.id}">Edytuj kupon</button>`, true);
  currentCoupon = c; drawCode(c);
  $('#toggle-used').onclick = async () => {
    const button = $<HTMLButtonElement>('#toggle-used'); button.disabled = true;
    try { await api('/' + c.id, 'PUT', {...c, used: !c.used}); closeModal(); await load(); toast(c.used ? 'Kupon przywrócony do portfela.' : 'Kupon oznaczony jako wykorzystany.'); }
    catch (e) { toast((e as Error).message); button.disabled = false; }
  };
  if ('wakeLock' in navigator) {
    try { const lock = await navigator.wakeLock.request('screen'); if (modal.open && currentCoupon?.id === c.id) wakeLock = lock; else void lock.release(); } catch { /* Screen lock is optional. */ }
  }
}
const blank = (): Coupon => ({ id:'',store:'',title:'',discount:'',notes:'',code:'',format:'CODE_128',validFrom:'',validTo:'',weekdays:[],used:false,createdAt:'' });
function editCoupon(c = blank(), scanned = false, review?: PhotoReview) {
  openModal(`${modalHeader(c.id ? 'Edytuj kupon' : 'Nowy kupon', review ? 'Sprawdź dane ze zdjęcia i uzupełnij opis kuponu.' : scanned ? 'Kod odczytany. Uzupełnij informacje z kuponu.' : 'Zapisz rabat, żeby mieć go pod ręką.')}<form id="coupon-form">${review ? `<section class="ocr-review"><h3>Sprawdź dane ze zdjęcia</h3><p>Propozycje OCR mogą zawierać błędy. Porównaj sklep, rabat, daty i kod z papierowym kuponem.</p>${review.warnings.length ? `<ul>${review.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}<details><summary>Zdjęcie kuponu</summary><img class="ocr-photo" src="${esc(review.preview)}" alt="Zdjęcie kuponu do sprawdzenia"></details><details><summary>Odczytany tekst</summary><pre class="ocr-text">${esc(review.text || 'Nie udało się odczytać tekstu.')}</pre></details></section>` : ''}<label class="secondary upload-button">${icon('photo')} ${review ? 'Odczytaj inne zdjęcie' : 'Uzupełnij ze zdjęcia kuponu'}<input type="file" id="form-photo" accept="image/*"></label><div id="form-error" class="notice" role="alert" hidden></div><div class="form-row"><label>Sklep<input name="store" value="${esc(c.store)}" placeholder="np. Lidl" maxlength="100" required></label><label>Rabat / kwota<input name="discount" value="${esc(c.discount)}" placeholder="np. −20 zł lub −15%" maxlength="60"></label></div><label>Na co jest kupon?<input name="title" value="${esc(c.title)}" placeholder="np. 20 zł rabatu przy zakupach za 150 zł" required maxlength="160"></label><div class="form-row"><label>Ważny od<input type="date" name="validFrom" value="${c.validFrom}"></label><label>Ważny do<input type="date" name="validTo" value="${c.validTo}"></label></div><fieldset><legend>Tylko w wybrane dni <span>· opcjonalnie</span></legend><div class="weekdays">${weekdays.map((d,i) => `<label><input type="checkbox" name="day" value="${i}" ${c.weekdays.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div></fieldset><label>Warunki i notatki<textarea name="notes" rows="2" maxlength="2000" placeholder="np. Z kartą klienta, nie łączy się z innymi promocjami">${esc(c.notes)}</textarea></label><details ${!c.code || (!scanned && !c.id) ? 'open' : ''}><summary>${icon('scan')} Kod i format ${scanned ? '<span class="recognized">Rozpoznano: ' + esc(formats[c.format].label) + '</span>' : ''}</summary><label>Typ kodu<select name="format">${Object.entries(formats).map(([v,f]) => `<option value="${v}" ${v === c.format ? 'selected' : ''}>${f.label}</option>`).join('')}</select></label><label>Treść kodu<textarea class="code-input" name="code" rows="2" required maxlength="4096" spellcheck="false" autocomplete="off">${esc(c.code)}</textarea></label><p class="field-hint">Zachowaj zera na początku. Przy wpisywaniu ręcznym wybierz format z papierowego kuponu.</p></details>${review ? '<label class="ocr-confirm"><input type="checkbox" name="ocrConfirmed" required><span>Sprawdziłem dane z kuponem i uzupełniłem brakujące informacje.</span></label>' : ''}<div class="form-actions">${c.id ? '<button type="button" class="danger text-button" id="delete-coupon">Usuń</button>' : ''}<button type="submit" class="primary">${icon('check')} Zapisz kupon</button></div></form>`);
  const form = $<HTMLFormElement>('#coupon-form');
  for (const name of review?.applied || []) {
    const field = form.querySelector<HTMLElement>(`[name="${name}"]`);
    if (!field) continue;
    field.classList.add('ocr-suggested');
    const hint = document.createElement('span'); hint.className = 'ocr-field-source'; hint.textContent = 'Ze zdjęcia — sprawdź';
    field.after(hint);
    field.addEventListener('input', () => { hint.remove(); field.classList.remove('ocr-suggested'); }, {once:true});
  }
  $<HTMLInputElement>('#form-photo').onchange = event => {
    const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return;
    const data = new FormData(form);
    const draft = {...c};
    for (const key of ['store','title','discount','notes','code','format','validFrom','validTo'] as const) draft[key] = String(data.get(key) || '');
    draft.weekdays = data.getAll('day').map(Number);
    const previous = review ? {...review, applied:review.applied.filter(key => draft[key] === c[key])} : undefined;
    void readPhoto(file,draft,previous);
  };
  form.onsubmit = async event => {
    event.preventDefault(); const data = new FormData(form);
    const next = {...c, ...Object.fromEntries(data), weekdays: data.getAll('day').map(Number)} as Coupon;
    const errorEl = $('#form-error');
    const fail = (message: string) => { errorEl.textContent = message; errorEl.hidden = false; errorEl.scrollIntoView({block:'nearest'}); };
    if (review && !data.get('ocrConfirmed')) { fail('Potwierdź sprawdzenie danych ze zdjęcia.'); return; }
    if (next.validFrom && next.validTo && next.validFrom > next.validTo) { fail('Data końcowa musi przypadać po dacie początkowej.'); return; }
    try { barcode(next); } catch { fail('Nie można utworzyć kodu. Sprawdź jego treść i wybrany format.'); return; }
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!; submit.disabled = true;
    try { await api(c.id ? '/' + c.id : '', c.id ? 'PUT' : 'POST', next); closeModal(); await load(); toast('Kupon zapisany w portfelu.'); }
    catch(e) { fail((e as Error).message); submit.disabled = false; }
  };
  if (c.id) $('#delete-coupon').onclick = async () => {
    if (!confirm('Usunąć ten kupon na stałe?')) return;
    try { await api('/' + c.id, 'DELETE'); closeModal(); await load(); toast('Kupon usunięty.'); } catch(e) { toast((e as Error).message); }
  };
}
function reader() {
  return new BrowserMultiFormatReader(new Map<DecodeHintType, unknown>([[DecodeHintType.POSSIBLE_FORMATS, Object.keys(formats).map(f => BarcodeFormat[f as keyof typeof BarcodeFormat])], [DecodeHintType.TRY_HARDER, true], [DecodeHintType.ASSUME_GS1, true], [DecodeHintType.RETURN_CODABAR_START_END, true]]));
}
function scanned(code: string, format: string) {
  if (!formats[format]) { toast('Ten format kodu nie jest obsługiwany.'); return; }
  // GS1 and binary payloads need richer metadata than plain decoded text.
  if (/[\u0000-\u001f]/.test(code) || /^\][A-Za-z][0-9]/.test(code)) { toast('Ten kod zawiera dane specjalne. Zachowaj papierowy oryginał.'); return; }
  const existing = coupons.find(c => c.code === code && c.format === format && !c.used);
  if (existing) { toast('Ten kod jest już w portfelu.'); void showCoupon(existing); return; }
  editCoupon({...blank(), code, format}, true);
}
function scanCoupon() {
  openModal(`${modalHeader('Zeskanuj kupon', 'Skieruj aparat na kod na papierowym kuponie.')}<div class="viewfinder"><video id="camera" muted playsinline></video><div class="scan-guide"></div><span>Umieść cały kod w kadrze</span></div><p id="camera-message" class="field-hint" role="status">Przygotowuję aparat…</p><div class="scan-options"><button class="text-button" data-action="scan">Uruchom aparat ponownie</button><label class="secondary upload-button">${icon('photo')} Odczytaj cały kupon ze zdjęcia<input type="file" id="photo" accept="image/*"></label><button class="text-button" data-action="manual">Wpisz kod ręcznie ${icon('arrow')}</button></div><p class="field-hint">Aparat odczytuje kod. Ze zdjęcia całego kuponu odczytamy także sklep, rabat i daty — do sprawdzenia przed zapisem.</p>`);
  const session = scanSession;
  let found = false;
  const accept = (result: {getText(): string; getBarcodeFormat(): BarcodeFormat}) => {
    if (found || session !== scanSession) return;
    found = true; stopCamera(); scanned(result.getText(), BarcodeFormat[result.getBarcodeFormat()]);
  };
  $<HTMLInputElement>('#photo').onchange = event => {
    const file = (event.target as HTMLInputElement).files?.[0]; if (file) void readPhoto(file);
  };
  if (!navigator.mediaDevices?.getUserMedia) {
    $('#camera-message').textContent = 'Aparat wymaga dostępu przez HTTPS i zgody przeglądarki. Możesz odczytać kod ze zdjęcia.';
    return;
  }
  void reader().decodeFromConstraints({video:{facingMode:{ideal:'environment'}, width:{ideal:1920},height:{ideal:1080}},audio:false}, $<HTMLVideoElement>('#camera'), result => { if (result) accept(result); }).then(c => {
    if (session !== scanSession) c.stop();
    else { controls = c; $('#camera-message').textContent = 'Aparat gotowy. Zadbaj o dobre światło i odsuń telefon, aby wyostrzyć kod.'; }
  }).catch(() => { if (session === scanSession) $('#camera-message').textContent = 'Nie udało się uruchomić aparatu. Sprawdź zgodę na dostęp do kamery lub wybierz zdjęcie.'; });
}
async function readPhoto(file: File, draft = blank(), previous?: PhotoReview) {
  openModal(`${modalHeader('Odczytuję kupon', 'Zdjęcie jest przetwarzane lokalnie na tym urządzeniu.')}<div class="ocr-progress"><progress id="photo-progress" max="1" value="0" aria-label="Odczytywanie zdjęcia kuponu"></progress><p id="photo-status" role="status">Przygotowuję zdjęcie…</p><p class="field-hint">Uwzględnij na zdjęciu nazwę sklepu, rabat, termin i cały kod. Pierwszy odczyt może potrwać dłużej.</p></div><button class="secondary full" id="cancel-photo">Anuluj odczyt</button>`);
  const controller = new AbortController(); photoController = controller;
  const session = scanSession;
  $('#cancel-photo').onclick = () => { controller.abort(); editCoupon(draft,false,previous); };
  const active = () => !controller.signal.aborted && session === scanSession;
  let canvas: HTMLCanvasElement | undefined;
  try {
    const {preparePhoto,recognizePhoto} = await import('./ocr');
    if (!active()) return;
    const photo = await preparePhoto(file,controller.signal); canvas = photo.canvas;
    if (!active()) return;
    let progress = 0;
    const results = await Promise.allSettled([
      recognizePhoto(photo.canvas,controller.signal,value => {
        if (!active()) return;
        progress = Math.max(progress,value);
        $<HTMLProgressElement>('#photo-progress').value = progress;
        $('#photo-status').textContent = progress < .4 ? 'Przygotowuję lokalny odczyt tekstu…' : progress >= .7 && progress < 1 ? 'Sprawdzam drobny druk drugim odczytem…' : `Odczytuję tekst… ${Math.round(progress*100)}%`;
      },{smallText:photo.smallText,knownStores:[...new Set(coupons.map(c => c.store))]}),
      Promise.resolve().then(() => reader().decodeFromCanvas(photo.canvas)),
    ]);
    if (!active()) return;
    const [ocr, code] = results;
    const warnings: string[] = [];
    const review: PhotoReview = {text:'',preview:photo.preview,warnings,applied:[]};
    const next = {...draft};
    if (ocr.status === 'fulfilled') {
      review.text = ocr.value.text;
      const extraction = parseCouponReadings(ocr.value.readings,[...new Set(coupons.map(c => c.store))]);
      warnings.push(...extraction.warnings);
      if (ocr.value.partial) warnings.push('Dodatkowy odczyt nie powiódł się. Sprawdź propozycje z pierwszego odczytu.');
      if (ocr.value.confidence < 70) warnings.push('Odczyt tekstu jest niepewny. Dokładnie porównaj propozycje ze zdjęciem.');
      for (const [key,value] of Object.entries(extraction.fields) as [OcrField,string][]) {
        if (!next[key].trim()) { next[key] = value; review.applied.push(key); }
      }
      if (next.validFrom && next.validTo && next.validFrom > next.validTo) {
        next.validFrom = draft.validFrom; next.validTo = draft.validTo;
        review.applied = review.applied.filter(key => key !== 'validFrom' && key !== 'validTo');
        warnings.push('Proponowane daty kolidują z datami w formularzu. Sprawdź okres ważności ręcznie.');
      }
    } else warnings.push('Nie udało się odczytać tekstu. Uzupełnij sklep, rabat i daty ręcznie lub wybierz wyraźniejsze zdjęcie.');
    let codeScanned = false;
    if (photo.barcodeRegions > 1) {
      warnings.push('Na zdjęciu wykryto kilka obszarów z kodami. Zrób zdjęcie tylko jednego kuponu lub wpisz właściwy kod ręcznie.');
    } else if (code.status === 'fulfilled') {
      const value = code.value.getText(), format = BarcodeFormat[code.value.getBarcodeFormat()];
      if (!formats[format] || /[\u0000-\u001f]/.test(value) || /^\][A-Za-z][0-9]/.test(value)) {
        warnings.push('Odczytany kod wymaga specjalnej obsługi. Zachowaj oryginał i sprawdź kod ręcznie.');
      } else if (!next.code) {
        next.code = value; next.format = format; codeScanned = true; review.applied.push('code');
      } else if (next.code !== value || next.format !== format) warnings.push('Zdjęcie zawiera inny kod niż formularz. Zachowano dotychczasowy kod — sprawdź, czy to właściwy kupon.');
    }
    if (!next.store) warnings.push('Nie rozpoznano sklepu. Wpisz go w formularzu.');
    if (!next.discount) warnings.push('Nie rozpoznano jednoznacznego rabatu. Sprawdź kwotę lub procent.');
    if (!next.validTo) warnings.push('Nie rozpoznano daty końcowej. Sprawdź termin lub pozostaw puste pole, jeśli kupon go nie określa.');
    if (!next.code) warnings.push('Nie odczytano kodu. Wpisz go ręcznie albo odczytaj inne zdjęcie z wyraźnym kodem.');
    if (next.code && coupons.some(c => c.id !== next.id && c.code === next.code && c.format === next.format && !c.used)) warnings.push('Ten kod jest już zapisany w portfelu. Sprawdź, czy nie dodajesz tego samego kuponu ponownie.');
    editCoupon(next,codeScanned,review);
  } catch (error) {
    if (!active()) return;
    editCoupon(draft,false,previous);
    toast(error instanceof Error ? error.message : 'Nie udało się otworzyć zdjęcia. Spróbuj ponownie.');
  } finally { if (canvas) { canvas.width = 1; canvas.height = 1; } }
}

function exportCoupons() {
  if (loading || loadError) { toast('Najpierw wczytaj kupony, aby utworzyć pełną kopię.'); return; }
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1, exportedAt:new Date().toISOString(), coupons}, null, 2)], {type:'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = `kupony-${localDate()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.addEventListener('click', event => {
  const target = (event.target as Element).closest<HTMLElement>('button, [data-action]'); if (!target) return;
  const action = target.dataset.action;
  if (action === 'scan') scanCoupon(); if (action === 'manual') editCoupon(); if (action === 'close') closeModal();
  if (action === 'retry') void load(); if (action === 'export') exportCoupons();
  if (target.dataset.filter) { activeFilter = target.dataset.filter; document.querySelectorAll('[data-filter]').forEach(el => el.classList.toggle('active', el === target)); render(); }
  const id = target.dataset.show || target.dataset.edit; const c = coupons.find(c => c.id === id);
  if (c) { if (target.dataset.show) void showCoupon(c); else editCoupon(c); }
});
$('#search').addEventListener('input', event => { search = (event.target as HTMLInputElement).value; render(); });
$('#store-filter').addEventListener('change', event => { storeFilter = (event.target as HTMLSelectElement).value; render(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseCamera(); else { render(); if (!modal.open) void load(); } });
setInterval(() => { if (lastDate !== localDate()) { lastDate = localDate(); render(); } }, 30_000);
render(); void load();
