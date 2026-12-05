export type OcrField = 'store' | 'discount' | 'validFrom' | 'validTo';
export interface OcrExtraction {
  fields: Partial<Record<OcrField, string>>;
  warnings: string[];
}
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
const stores = ['Lidl', 'Biedronka', 'Kaufland', 'Carrefour', 'Auchan', 'Rossmann', 'Hebe', 'dm', 'Dino', 'Netto', 'ALDI', 'Stokrotka', 'Żabka', 'Intermarché', 'E.Leclerc', 'Pepco', 'Action', 'Dealz', 'CCC', 'Deichmann', 'Reserved', 'Sinsay', 'Empik', 'Castorama', 'Leroy Merlin', 'OBI', 'Media Expert', 'MediaMarkt', 'RTV Euro AGD', 'Zalando', 'Decathlon', 'IKEA', 'Douglas', 'Sephora'];
const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findStore(text: string, known: string[], warnings: string[]) {
  const normalized = fold(text);
  const found = new Map<string, string>();
  for (const name of [...stores, ...known]) {
    const key = fold(name.trim());
    if (!key || key.length > 100) continue;
    if (new RegExp(`(^|[^a-z0-9])${escaped(key).replace(/\s+/g, '\\s+')}($|[^a-z0-9])`, 'm').test(normalized)) found.set(key, name.trim());
  }
  if (found.size === 1) return [...found.values()][0];
  if (found.size > 1) { warnings.push('W tekście występuje kilka sklepów. Wybierz właściwy sklep ręcznie.'); return; }
  const explicit = text.match(/^\s*(?:sklep|sieć|siec)\s*:\s*([^\n]{2,100})$/im);
  if (explicit) return explicit[1].trim();
}

function findDiscount(lines: string[], warnings: string[]) {
  const found: { value: string; score: number; capped: boolean }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = fold(lines[i]);
    for (const match of line.matchAll(/([−–-]?\s*\d{1,5}(?:[.,]\d{1,2})?)\s*(%|zl\b|pln\b)/g)) {
      const amount = Number(match[1].replace(/[−–\s-]/g, '').replace(',', '.'));
      const percent = match[2] === '%';
      if (!amount || amount > (percent ? 100 : 10000)) continue;
      const at = match.index!;
      const before = line.slice(0, at);
      const after = line.slice(at + match[0].length);
      const prefix = (before.trim() ? '' : fold(lines[i - 1] || '') + ' ') + before;
      if (/\b(vat|rrso|oprocentowanie)\b/.test(prefix.slice(-35) + after.slice(0, 20))) continue;
      const directDiscount = /^\s*(?:rabatu|znizki|taniej|oszczednosci)\b/.test(after) || /(?:otrzymasz|dostaniesz|zyskasz|rabat|znizka)\s*$/.test(prefix);
      if (!directDiscount && /(?:przy zakupach|wartosc zakupow|minimaln\w*|minimum|\bmin\.?\s*|powyzej|od kwoty|\bcena\b|do zaplaty|zakup\w* za)[^%]*$/.test(prefix)) continue;
      const cue = /rabat|znizk|oszczedz|\bbon\b|\bkupon\b/.test(prefix.slice(-45) + ' ' + after.slice(0, 25));
      const negative = /[−–-]/.test(match[1]);
      const alone = !before.trim() && !after.trim();
      if (!cue && !negative && !alone) continue;
      const capped = /(?:\bdo|nawet)\s*$/.test(prefix);
      found.push({ value: `${capped ? 'do ' : '−'}${String(amount).replace('.', ',')}${percent ? '%' : ' zł'}`, score: cue ? 3 : negative ? 2 : 1, capped });
    }
  }
  if (!found.length) return;
  const strongest = found.filter(item => item.score === Math.max(...found.map(item => item.score)));
  const values = new Set(strongest.map(item => item.value));
  if (values.size !== 1) { warnings.push('Rozpoznano kilka różnych rabatów. Wpisz właściwy rabat po sprawdzeniu warunków.'); return; }
  if (strongest.some(item => item.capped)) warnings.push('Rabat jest opisany jako maksymalny („do”). Sprawdź warunki promocji.');
  return strongest[0].value;
}

interface DateToken { day: number; month: number; year?: number; start: number; end: number; raw: string }
const months = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'wrzesnia', 'pazdziernika', 'listopada', 'grudnia'];
function dateTokens(line: string): DateToken[] {
  const out: DateToken[] = [];
  const shortRanges = [
    /\b(\d{1,2})\s*(?:-|do)\s*(\d{1,2})\s*[./]\s*(\d{1,2})(?:\s*[./]\s*(\d{4}|\d{2})(?!\d))?\b/g,
    new RegExp(`\\b(\\d{1,2})\\s*(?:-|do)\\s*(\\d{1,2})\\s+(${months.join('|')})(?:\\s+(\\d{4}))?\\b`, 'g'),
  ];
  for (let kind = 0; kind < shortRanges.length; kind++) for (const m of line.matchAll(shortRanges[kind])) {
    if (/[\d./]/.test(line[m.index!-1] || '')) continue;
    const separator = /(?:-|do)\s*/.exec(m[0])!;
    const start = m.index!, right = start + separator.index + separator[0].length;
    const month = kind === 0 ? +m[3] : months.indexOf(m[3])+1;
    const year = m[4] ? +m[4] < 100 ? 2000 + +m[4] : +m[4] : undefined;
    out.push({day:+m[1],month,year,start,end:start+m[1].length,raw:m[1]}, {day:+m[2],month,year,start:right,end:start+m[0].length,raw:m[0]});
  }
  for (const m of line.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) out.push({year:+m[1], month:+m[2], day:+m[3], start:m.index!, end:m.index!+m[0].length, raw:m[0]});
  for (const m of line.matchAll(/\b(\d{1,2})\s*([./-])\s*(\d{1,2})(?:\s*\2\s*(\d{4}|\d{2})(?!\d|\s*[./-]\s*\d))?\b/g)) {
    if (out.some(t => m.index! < t.end && m.index! + m[0].length > t.start)) continue;
    out.push({day:+m[1], month:+m[3], year:m[4] ? +m[4] < 100 ? 2000 + +m[4] : +m[4] : undefined, start:m.index!, end:m.index!+m[0].length, raw:m[0]});
  }
  const words = new RegExp(`\\b(\\d{1,2})\\s+(${months.join('|')})(?:\\s+(\\d{4}))?\\b`, 'g');
  for (const m of line.matchAll(words)) {
    if (!out.some(t => m.index! < t.end && m.index! + m[0].length > t.start)) out.push({day:+m[1], month:months.indexOf(m[2])+1, year:m[3] ? +m[3] : undefined, start:m.index!, end:m.index!+m[0].length, raw:m[0]});
  }
  return out.sort((a,b) => a.start-b.start);
}
function iso(token: DateToken, year: number): string | undefined {
  if (year < 1900 || year > 2199) return;
  const date = new Date(Date.UTC(year, token.month - 1, token.day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== token.month-1 || date.getUTCDate() !== token.day) return;
  return `${year}-${String(token.month).padStart(2,'0')}-${String(token.day).padStart(2,'0')}`;
}
function findDates(lines: string[], today: Date, warnings: string[]) {
  const starts: DateToken[] = [], ends: DateToken[] = [];
  const cue = /wazn|obowiaz|realiz|wykorzyst|termin|aktywn/;
  for (let i = 0; i < lines.length; i++) {
    const line = fold(lines[i]).replace(/[–—]/g, '-').replace(/\b(\d{4})\s*r(?:\.|\b)/g, '$1');
    const tokens = dateTokens(line);
    if (!tokens.length) continue;
    const previous = fold(lines[i-1] || '');
    const context = cue.test(previous) && !dateTokens(previous).length ? previous + ' ' : '';
    const range = tokens.length === 2 && /^\s*(?:-|do)\s*$/.test(line.slice(tokens[0].end,tokens[1].start));
    const continuation = /^(?:od|do)\b/.test(line) && cue.test(fold(lines.slice(Math.max(0,i-2),i).join(' ')));
    const standalone = /^(?:tylko\s+)?(?:od|do)?\s*:?\s*$/.test(line.slice(0,tokens[0].start)) && /\b(?:tylko|od|do)\b/.test(line.slice(0,tokens[0].start));
    if (!cue.test(context+line) && !continuation && !standalone && !(range && /\bod\b/.test(line))) continue;
    for (let j = 0; j < tokens.length; j++) {
      const token = tokens[j];
      const prefix = (j === 0 ? context : '') + line.slice(j ? tokens[j-1].end : 0, token.start);
      if (/wydruk|wystaw|produkc|paragon|przydatnos|data zakupu/.test(prefix)) continue;
      if (range) { (j === 0 ? starts : ends).push(token); continue; }
      if (/\bod\s*:?\s*$/.test(prefix)) starts.push(token);
      else if (/\bdo\s*:?\s*$/.test(prefix) || /termin|waznosci|waznosc/.test(prefix)) ends.push(token);
      else if ((cue.test(context+line) || standalone) && tokens.length === 1) { starts.push(token); ends.push(token); }
    }
  }
  const unique = (tokens: DateToken[]) => [...new Map(tokens.map(t => [`${t.day}/${t.month}/${t.year || ''}`, t])).values()];
  const from = unique(starts), to = unique(ends);
  if (from.length > 1 || to.length > 1) { warnings.push('Wykryto kilka możliwych terminów ważności. Ustaw daty ręcznie.'); return {}; }
  const start = from[0], end = to[0];
  if (!start && !end) return {};
  const crossYear = start && end && start.month * 32 + start.day > end.month * 32 + end.day;
  const startYear = start?.year ?? (end?.year ? end.year - (crossYear ? 1 : 0) : today.getFullYear());
  const endYear = end?.year ?? (start ? startYear + (crossYear ? 1 : 0) : today.getFullYear());
  const validFrom = start ? iso(start,startYear) : undefined;
  const validTo = end ? iso(end,endYear) : undefined;
  if ((start && !validFrom) || (end && !validTo) || (validFrom && validTo && validFrom > validTo)) {
    warnings.push('Odczytany termin zawiera nieprawidłową lub sprzeczną datę. Wpisz daty ręcznie.'); return {};
  }
  if ((start && !start.year) || (end && !end.year)) warnings.push('Co najmniej jedna data nie zawiera roku. Zaproponowany rok trzeba sprawdzić z kuponem.');
  return { ...(validFrom ? {validFrom} : {}), ...(validTo ? {validTo} : {}) };
}

/** Conservative proposals only; every photo import must be reviewed before save. */
export function parseCouponText(text: string, knownStores: string[] = [], today = new Date()): OcrExtraction {
  const lines = text.slice(0,20000).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const warnings: string[] = [];
  const store = findStore(lines.join('\n'), knownStores, warnings);
  const discount = findDiscount(lines, warnings);
  return {
    fields: { ...(store ? {store} : {}), ...(discount ? {discount} : {}), ...findDates(lines,today,warnings) },
    warnings,
  };
}
