import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
const source = fs.readFileSync(new URL('../src/model.ts', import.meta.url), 'utf8');
const compiled = ts.transpile(source, {module:ts.ModuleKind.ES2022, target:ts.ScriptTarget.ES2022});
const { status, localDate } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
const base = {used:false, validFrom:'2026-12-01', validTo:'2026-12-05', weekdays:[]};
const saturday = new Date(2026,11,5,23,59);
test('validity includes last day until local midnight',()=> {
 assert.equal(status(base,saturday),'today');
 assert.equal(status(base,new Date(2026,11,6,0,0)),'expired');
});
test('future coupons, weekdays and used status',()=> {
 assert.equal(status({...base,validFrom:'2026-12-06',validTo:''},saturday),'upcoming');
 assert.equal(status({...base,weekdays:[5]},saturday),'today');
 assert.equal(status({...base,weekdays:[0]},saturday),'upcoming');
 assert.equal(status({...base,used:true},saturday),'used');
 assert.equal(status({...base,validFrom:'',validTo:''},saturday),'today');
});
test('local calendar date is preserved',()=>assert.equal(localDate(saturday),'2026-12-05'));
