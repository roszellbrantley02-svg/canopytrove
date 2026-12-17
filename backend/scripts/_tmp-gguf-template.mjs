// Extract chat_template from a GGUF file's metadata (GGUF v3).
import fs from 'node:fs';
const path = process.argv[2];
const outPath = process.argv[3] || 'C:/Users/eleve/AppData/Local/Temp/opencode/chat-template.txt';
const fd = fs.openSync(path, 'r');

let off = 0; // magic 'GGUF' (4 bytes)
off += 4; // version u32
off += 8; // tensor_count u64
const kvCountBuf = Buffer.alloc(8);
fs.readSync(fd, kvCountBuf, 0, 8, off);
off += 8;
const kvCount = Number(kvCountBuf.readBigUInt64LE(0));

function readU64(o) { const b = Buffer.alloc(8); fs.readSync(fd, b, 0, 8, o); return Number(b.readBigUInt64LE(0)); }
function readKeyString(o) {
  const len = readU64(o);
  const buf = Buffer.alloc(len);
  fs.readSync(fd, buf, 0, len, o + 8);
  return { s: buf.toString('utf8'), end: o + 8 + len };
}
function skipValue(type, o) {
  const sizes = { 0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8 };
  if (type === 8) return o + 8 + readU64(o); // string
  if (type === 9) { // array
    const atype = readU64(o); o += 8;
    const count = readU64(o); o += 8;
    for (let i = 0; i < count; i++) o = skipValue(atype, o);
    return o;
  }
  if (!(type in sizes)) throw new Error(`unknown ggml type ${type} at offset ${o}`);
  return o + sizes[type];
}

for (let i = 0; i < kvCount; i++) {
  const key = readKeyString(off); off = key.end;
  const type = readU64(off); off += 8;
  try {
    if (/template/i.test(key.s)) {
      // string value
      const len = readU64(off);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, off + 8);
      const t = buf.toString('utf8');
      console.log(`=== ${key.s} (len ${len}) ===`);
      for (const line of t.split('\n')) if (/think|reason/i.test(line)) console.log('LINE>', line.trim().slice(0, 240));
      fs.writeFileSync(outPath, t);
      console.log(`saved -> ${outPath}`);
      off = off + 8 + len;
    } else {
      off = skipValue(type, off);
    }
  } catch (e) {
    console.log(`kv[${i}] key=${key.s} type=${type} failed: ${e.message} — aborting scan`);
    break;
  }
}
console.log('done');