import { readFileSync } from 'node:fs';
const src = readFileSync('E:/canopytrove/backend/scripts/_tmp-e2e-detail.mjs', 'utf8');
let depth = 0; let inStr = null; let prev = '';
const lines = src.split('\n');
for (let li = 0; li < lines.length; li++) {
  const line = lines[li];
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inStr) { if (ch === '\\' ) { i++; continue; } if (ch === inStr) inStr = null; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '{' || ch === '(' || ch === '[') depth++;
    if (ch === '}' || ch === ')' || ch === ']') { depth--; if (depth < 0) console.log(`NEGATIVE at line ${li + 1} col ${i + 1}`); }
  }
  if (li >= 14 && li <= 25) console.log(`line ${li + 1}: running depth=${depth} starts="${line.slice(0, 30).trim()}"`);
}
console.log('final depth:', depth);