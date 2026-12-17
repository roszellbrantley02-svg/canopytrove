// Fast chat_template extraction from GGUF v3 metadata.
// Sequential KV parsing was too slow (huge tokenizer arrays). Instead: load the
// first 64MB into memory, find the 'chat_template' key bytes, then parse the
// value that follows (type u64=8 string, length u64, raw UTF-8 bytes).
import fs from 'node:fs';

const path = process.argv[2];
const outPath = process.argv[3] || 'C:/Users/eleve/AppData/Local/Temp/opencode/chat-template.txt';
const fd = fs.openSync(path, 'r');

const SCAN_BYTES = 64 * 1024 * 1024;
const buf = Buffer.alloc(SCAN_BYTES);
fs.readSync(fd, buf, 0, SCAN_BYTES, 0);
fs.closeSync(fd);

const needle = Buffer.from('chat_template', 'utf8');
let idx = -1;
for (let i = 0; i < SCAN_BYTES - needle.length; i++) {
  if (buf[i] === needle[0] && buf.subarray(i, i + needle.length).equals(needle)) {
    idx = i;
    break;
  }
}
if (idx === -1) {
  console.log('chat_template key not found in first', SCAN_BYTES / 1e6, 'MB');
  process.exit(1);
}
console.log(`key found at offset ${idx}`);

// After the key string ends: u64 type (8 = GGUF string), u64 length, then bytes.
for (let off = idx; off < Math.min(idx + 960, SCAN_BYTES - 16); off++) {
  const type = buf.readBigUInt64LE(off);
  if (type !== 8n) continue; // only string values
  const len = Number(buf.readBigUInt64LE(off + 8));
  if (!Number.isFinite(len) || len <= 0 || len > 2_000_000) continue;
  const start = off + 16;
  if (start + len > SCAN_BYTES) {
    console.log(`candidate at ${off}: len ${len} exceeds scan window`);
    continue;
  }
  const t = buf.subarray(start, start + len).toString('utf8');
  if (!/^\s*[<{]/.test(t)) continue; // jinja templates start with {{ or {% (or plain text)
  console.log(`=== template found: offset ${off}, length ${len} ===`);
  fs.writeFileSync(outPath, t);
  console.log(`saved -> ${outPath}`);
  for (const line of t.split('\n')) {
    if (/think|reason/i.test(line)) console.log('LINE>', line.trim().slice(0, 240));
  }
  process.exit(0);
}
console.log('no string value found after key');