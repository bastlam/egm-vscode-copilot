// An action as a zip, to send to someone who looks into a problem: the run's files, the documents
// it wrote if wanted, and what is needed to understand the setup (versions, a few settings).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { deflateRawSync } = require('node:zlib');

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(data) {
  let c = 0xffffffff;
  for (const byte of data) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip of `entries`: [{ name (with /), data (Buffer or string), mtime (Date) }]. */
function zip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const { name, data, mtime = new Date() } of entries) {
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const packed = deflateRawSync(raw);
    const file = Buffer.from(name, 'utf8');
    const year = Math.max(1980, mtime.getFullYear());
    const header = Buffer.alloc(26);
    header.writeUInt16LE(20, 0); // version needed
    header.writeUInt16LE(0x0800, 2); // names in UTF-8
    header.writeUInt16LE(8, 4); // deflate
    header.writeUInt16LE((mtime.getHours() << 11) | (mtime.getMinutes() << 5) | (mtime.getSeconds() >> 1), 6);
    header.writeUInt16LE(((year - 1980) << 9) | ((mtime.getMonth() + 1) << 5) | mtime.getDate(), 8);
    header.writeUInt32LE(crc32(raw), 10);
    header.writeUInt32LE(packed.length, 14);
    header.writeUInt32LE(raw.length, 18);
    header.writeUInt16LE(file.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), header, file, packed);
    const rest = Buffer.alloc(14); // comment, disk, attributes: none; then where the file starts
    rest.writeUInt32LE(offset, 10);
    central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), header, rest, file);
    offset += 30 + file.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

/** Documents of the project the run wrote or worked on, relative paths ([] when none is left). */
function runDocuments(events, folder) {
  const found = new Set();
  for (const event of events) {
    if (!['deliverable', 'source'].includes(event?.type) || typeof event.path !== 'string') continue;
    const rel = path.relative(folder, path.resolve(folder, event.path));
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) continue;
    try {
      const stat = fs.lstatSync(path.join(folder, rel));
      if (stat.isFile() && stat.size < 5_000_000) found.add(rel.split(path.sep).join('/'));
    } catch { /* removed since */ }
  }
  return [...found];
}

/**
 * What goes in the archive: every file of the run under `run/`, `documents` (relative to `folder`)
 * under `documents/`, `diagnostics.json`, and `activity.json` when VS Code still holds the agents'
 * live activity. Links are left out, so nothing outside the run gets in by one.
 */
function archiveEntries({ runDir, folder, documents = [], diagnostics, activity = [] }) {
  const entries = [{ name: 'diagnostics.json', data: `${JSON.stringify(diagnostics, null, 2)}\n` }];
  if (activity.length) entries.push({ name: 'activity.json', data: JSON.stringify(activity, null, 1) });
  const add = (file, name) => {
    try {
      const { mtime } = fs.statSync(file);
      entries.push({ name, data: fs.readFileSync(file), mtime });
    } catch { /* removed or locked meanwhile: the rest is still useful */ }
  };
  const walk = (dir, under) => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (item.isDirectory()) walk(path.join(dir, item.name), `${under}${item.name}/`);
      else if (item.isFile()) add(path.join(dir, item.name), `${under}${item.name}`);
    }
  };
  walk(runDir, 'run/');
  for (const rel of documents) add(path.join(folder, rel), `documents/${rel}`);
  return entries;
}

module.exports = { zip, archiveEntries, runDocuments };
