import {test} from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../src/ocr-layout.ts',import.meta.url),'utf8');
const compiled=ts.transpile(source,{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022});
const {orderedOcrText}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
const line=(text,x0,y0,x1,y1)=>({text,bbox:{x0,y0,x1,y1}});
test('fragments on one physical line are sorted from left to right',()=> {
 const blocks=[{paragraphs:[{lines:[line('ka.pl/regulaminy',150,100,300,120),line('www .biedron',20,101,145,121),line('w dniu',100,55,170,75),line('7.12.2026 r.',80,78,230,98)]}]}];
 assert.equal(orderedOcrText(blocks,''),'w dniu\n7.12.2026 r.\nwww .biedron ka.pl/regulaminy');
});
test('adjacent printed rows and overlapping columns are not fused',()=> {
 const blocks=[{paragraphs:[{lines:[line('do wykorzystania',0,10,200,30),line('w dniu',50,31,100,50),line('7.12.2026',40,51,140,70)]}]}];
 assert.equal(orderedOcrText(blocks,''),'do wykorzystania\nw dniu\n7.12.2026');
});
test('missing layout uses the original recognized text',()=>assert.equal(orderedOcrText(null,'original'),'original'));
