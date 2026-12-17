// Derive a temp-0.4 + reasoning_effort:none audit variant from the base script.
import { readFileSync, writeFileSync } from 'node:fs';
let t = readFileSync(new URL('./_tmp-e2e-uncensored.mjs', import.meta.url), 'utf8');
t = t.replace('temperature: 0.7', 'temperature: 0.4');
t = t.replace(
  "...(process.env.NO_THINK ? { reasoning_effort: process.env.NO_THINK } : {}),\n      ",
  "reasoning_effort: 'none',\n      ",
);
writeFileSync(new URL('./_tmp-e2e-t04.mjs', import.meta.url), t);
console.log('written; contains reasoning_effort:', t.includes("reasoning_effort: 'none'"), '| temp 0.4:', t.includes('temperature: 0.4'));