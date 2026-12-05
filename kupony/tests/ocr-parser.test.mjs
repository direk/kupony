import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
const source = fs.readFileSync(new URL('../src/ocr-parser.ts',import.meta.url),'utf8');
const compiled = ts.transpile(source,{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022});
const {parseCouponText,parseCouponReadings} = await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
const read = (text,known=[]) => parseCouponText(text,known,new Date(2026,11,5));

test('discount is distinct from minimum purchase amount and barcode digits',()=> {
 const result=read('LIDL\n20 zł rabatu przy zakupach za 150 zł\nKupon ważny od 05.12.2026 do 12.12.2026\n5901234123457');
 assert.deepEqual(result.fields,{store:'Lidl',discount:'−20 zł',validFrom:'2026-12-05',validTo:'2026-12-12'});
});
test('Polish month names and percentage discount',()=>assert.deepEqual(read('ŻABKA\nRabat 15%\nWażny do 31 grudnia 2026').fields,{store:'Żabka',discount:'−15%',validTo:'2026-12-31'}));
test('separate label lines and comma decimal amounts',()=>assert.equal(read('Rossmann\nRABAT\n12,50 zł\nMINIMUM ZAKUPÓW\n150 zł').fields.discount,'−12,5 zł'));
test('conditional discount keeps its maximum qualifier',()=> {
 const result=read('Hebe\nRabat do 30%');assert.equal(result.fields.discount,'do 30%');assert.ok(result.warnings.length);
});
test('multiple discounts are flagged rather than choosing one',()=> {
 const result=read('Rabat 10% na kosmetyki\nRabat 20% na perfumy');assert.equal(result.fields.discount,undefined);assert.ok(result.warnings.some(w=>w.includes('rabatów')));
});
test('VAT and spending threshold alone are not discounts',()=>assert.equal(read('VAT 23%\nMinimalna wartość zakupów 150 zł').fields.discount,undefined));
test('unknown store remains empty; user stores and explicit labels can be recognized',()=> {
 assert.equal(read('SUPERMARKET NIEZNANY\nRabat 20%').fields.store,undefined);
 assert.equal(read('Market Osiedlowy\nRabat 20%',['Market Osiedlowy']).fields.store,'Market Osiedlowy');
 assert.equal(read('Sklep: Market U Ani').fields.store,'Market U Ani');
});
test('multiple stores and substring collisions are handled conservatively',()=> {
 const result=read('Kupon nie obowiązuje w Lidl ani Biedronka');assert.equal(result.fields.store,undefined);assert.ok(result.warnings.length);
 assert.equal(read('Zrobiono transakcję').fields.store,undefined);
});
test('single-day validity fills both bounds',()=>assert.deepEqual(read('Lidl\nWażny tylko 12.12.2026').fields,{store:'Lidl',validFrom:'2026-12-12',validTo:'2026-12-12'}));
test('missing year is proposed with a warning and past dates are not rolled forward',()=> {
 const result=read('Ważny do 15.01');assert.equal(result.fields.validTo,'2026-01-15');assert.ok(result.warnings.some(w=>w.includes('roku')));
});
test('cross-year ranges share the explicit year correctly',()=>assert.deepEqual(read('Ważny od 28.12 do 05.01.2027').fields,{validFrom:'2026-12-28',validTo:'2027-01-05'}));
test('invalid dates are rejected rather than normalized by Date',()=> {
 const result=read('Ważny do 30.02.2026');assert.equal(result.fields.validTo,undefined);assert.ok(result.warnings.some(w=>w.includes('nieprawidłową')));
});
test('printing and production dates do not become expiry dates',()=>assert.deepEqual(read('Data wydruku 01.12.2026\nWażny do 31.12.2026\nData produkcji 02.12.2026').fields,{validTo:'2026-12-31'}));
test('conflicting expiry dates require manual entry',()=> {
 const result=read('Ważny do 10.12.2026\nWażny do 20.12.2026');assert.equal(result.fields.validTo,undefined);assert.ok(result.warnings.some(w=>w.includes('terminów')));
});
test('ISO expiry dates are supported',()=>assert.equal(read('Termin ważności: 2026-12-31').fields.validTo,'2026-12-31'));
test('validity printed across lines remains a range',()=>assert.deepEqual(read('Ważny\nod 05.12.2026\ndo 12.12.2026').fields,{validFrom:'2026-12-05',validTo:'2026-12-12'}));
test('minimum purchase before the actual discount is not mistaken for a discount',()=>assert.equal(read('Przy zakupach za 150 zł otrzymasz 20 zł rabatu').fields.discount,'−20 zł'));
test('short date ranges share month and year without losing the first day',()=> {
 assert.deepEqual(read('Ważny 5–7.12.2026').fields,{validFrom:'2026-12-05',validTo:'2026-12-07'});
 assert.deepEqual(read('Ważny od 5 do 7 grudnia 2026').fields,{validFrom:'2026-12-05',validTo:'2026-12-07'});
 assert.deepEqual(read('Ważny od 05.12 - 12.12.2026').fields,{validFrom:'2026-12-05',validTo:'2026-12-12'});
});
test('spaces around date separators are tolerated',()=>assert.equal(read('Ważny do 31. 12. 2026').fields.validTo,'2026-12-31'));
test('price and abbreviated minimum spend labels do not produce discounts',()=> {
 assert.equal(read('Cena\n50 zł').fields.discount,undefined);
 assert.equal(read('MIN.\n150 zł').fields.discount,undefined);
});
test('standalone validity labels are accepted without a separate validity heading',()=> {
 assert.equal(read('DO: 31.12.2026').fields.validTo,'2026-12-31');
 assert.deepEqual(read('TYLKO 12.12.2026').fields,{validFrom:'2026-12-12',validTo:'2026-12-12'});
 assert.equal(read('Wydruk 12.12.2026').fields.validTo,undefined);
});
test('the Polish year suffix does not drop an explicitly printed past year',()=> {
 assert.equal(read('Ważny do 31.12.2025r.').fields.validTo,'2025-12-31');
 assert.equal(read('Ważny do 31 grudnia 2025 r.').fields.validTo,'2025-12-31');
});
test('receipt vouchers use one particular day printed under two separate labels',()=> {
 for(const day of [6,7]) {
  const result=read(`VOUCHER RABATOWY O WARTOŚCI\n******************\n30 zł\n******************\ndo wykorzystania\nw dniu\n${day}.12.2026 r.\nprzy jednorazowych\nzakupach\nza min. 249 zł*\nwww.biedronka.pl/regulaminy`);
  assert.deepEqual(result.fields,{store:'Biedronka',discount:'−30 zł',validFrom:`2026-12-0${day}`,validTo:`2026-12-0${day}`});
 }
});
test('retailer domains split inside the brand name are recognized',()=>assert.equal(read('www .biedron\nka .pl/regulaminy').fields.store,'Biedronka'));
test('reversed URL fragments require exact matching letters and an explicit prefix',()=> {
 const result=read('dostępne w ka .pl/regulaminy\nwww .biedron');
 assert.equal(result.fields.store,'Biedronka');assert.ok(result.warnings.some(w=>w.includes('fragmentów adresu')));
 assert.equal(read('ka .pl\nbiedron').fields.store,undefined);
 assert.equal(read('ka .pl\nwww .bledron').fields.store,undefined);
});
test('uncertain numeric currency is repaired only next to a voucher value heading',()=> {
 const result=read('VOUCHER RABATOWY O WARTOŚCI\n***********\n30 21\ndo wykorzystania\nw dniu\n7.12.2026 r.');
 assert.equal(result.fields.discount,'−30 zł');assert.ok(result.warnings.some(w=>w.includes('Symbol waluty')));
 assert.equal(read('30 21').fields.discount,undefined);
 assert.equal(read('Rabat\n30 21').fields.discount,undefined);
});
test('different readings can supply missing fields without concatenating unrelated dates',()=> {
 const result=parseCouponReadings([
  {text:'VOUCHER RABATOWY O WARTOŚCI\ndo wykorzystania\nw dniu\n7.12.2026 r.\nwww.biedronka.pl',confidence:68},
  {text:'VOUCHER RABATOWY O WARTOŚCI\n30 21\ndo wykorzystania\nw dniu\n7.12.2026 r.\nwww.biedron\nka.pl',confidence:67},
 ]);
 assert.deepEqual(result.fields,{store:'Biedronka',discount:'−30 zł',validFrom:'2026-12-07',validTo:'2026-12-07'});
});
test('conflicting readings leave dates and discounts for manual review',()=> {
 const result=parseCouponReadings([
  {text:'Lidl\nRabat 30 zł\nWażny tylko 6.12.2026',confidence:90},
  {text:'Lidl\nRabat 50 zł\nWażny tylko 7.12.2026',confidence:60},
 ]);
 assert.equal(result.fields.store,'Lidl');assert.equal(result.fields.discount,undefined);assert.equal(result.fields.validFrom,undefined);assert.equal(result.fields.validTo,undefined);assert.ok(result.warnings.length);
});
test('one clear reading cannot hide ambiguity in another reading',()=> {
 const result=parseCouponReadings([{text:'Rabat 10%\nRabat 20%',confidence:80},{text:'Rabat 10%',confidence:95}]);
 assert.equal(result.fields.discount,undefined);
});
test('an explicit single-day label overrides a generic validity heading',()=> {
 assert.deepEqual(read('Termin realizacji\nw dniu\n7.12.2026 r.').fields,{validFrom:'2026-12-07',validTo:'2026-12-07'});
 assert.equal(read('Termin ważności\n7.12.2026 r.').fields.validFrom,undefined);
});
