'use strict';
// A QR code from a text (ISO/IEC 18004): bytes only, error correction level M, versions 1 to 20, which
// is up to 666 characters. Drawn here because it holds the link's secret: no service may draw it.

/** Per version: [error correction codewords of a block, blocks of the first group, data codewords of each, blocks of the second group (one codeword more)]. */
const BLOCKS = [
  [10, 1, 16, 0], [16, 1, 28, 0], [26, 1, 44, 0], [18, 2, 32, 0], [24, 2, 43, 0], [16, 4, 27, 0], [18, 4, 31, 0],
  [22, 2, 38, 2], [22, 3, 36, 2], [26, 4, 43, 1], [30, 1, 50, 4], [22, 6, 36, 2], [22, 8, 37, 1], [24, 4, 40, 5],
  [24, 5, 41, 5], [28, 7, 45, 3], [28, 10, 46, 1], [26, 9, 43, 4], [26, 3, 44, 11], [26, 3, 41, 13],
];
/** Rows and columns of the alignment patterns' centres. */
const ALIGNMENT = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
  [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90],
];
const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

// The field of 256 elements the error correction works in.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
}
const times = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** The `count` error correction codewords of `data`. */
function correction(data, count) {
  let divisor = [1];
  for (let i = 0; i < count; i += 1) {
    const next = [...divisor, 0];
    divisor.forEach((value, at) => { next[at + 1] ^= times(value, EXP[i]); });
    divisor = next;
  }
  const rest = [...data, ...Array(count).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const lead = rest[i];
    for (let j = 0; j <= count; j += 1) rest[i + j] ^= times(divisor[j], lead);
  }
  return rest.slice(data.length);
}

/** `value` followed by its remainder by `divisor`, of `bits` bits. */
function withCheck(value, divisor, bits) {
  let rest = value << bits;
  for (let at = 31 - Math.clz32(rest); at >= bits; at -= 1) if ((rest >> at) & 1) rest ^= divisor << (at - bits);
  return (value << bits) | rest;
}

/** The codewords, data then correction, as they are read from the blocks in turn. */
function codewords(bytes, version) {
  const [ecc, first, length, second] = BLOCKS[version - 1];
  const capacity = first * length + second * (length + 1);
  const bits = [];
  const push = (value, count) => { for (let at = count - 1; at >= 0; at -= 1) bits.push((value >> at) & 1); };
  push(0b0100, 4); // bytes
  push(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, capacity * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let at = 0; at < bits.length; at += 8) data.push(parseInt(bits.slice(at, at + 8).join(''), 2));
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);

  const blocks = [];
  for (let i = 0, at = 0; i < first + second; i += 1) {
    const size = i < first ? length : length + 1;
    blocks.push(data.slice(at, at + size));
    at += size;
  }
  const checks = blocks.map((block) => correction(block, ecc));
  const inTurn = (lists) => Array.from({ length: Math.max(...lists.map((one) => one.length)) }, (_, i) => lists.filter((one) => i < one.length).map((one) => one[i])).flat();
  return [...inTurn(blocks), ...inTurn(checks)];
}

/** How hard a drawing is to read (the standard's four rules): the lowest one is kept. */
function penalty(cells) {
  const size = cells.length;
  let total = 0;
  let dark = 0;
  const lines = [...cells, ...cells.map((_, c) => cells.map((row) => row[c]))];
  for (const line of lines) {
    for (let at = 0; at < size;) {
      let end = at;
      while (end < size && line[end] === line[at]) end += 1;
      if (end - at >= 5) total += end - at - 2;
      at = end;
    }
    const text = line.map(Number).join('');
    for (const finder of ['10111010000', '00001011101']) for (let at = text.indexOf(finder); at >= 0; at = text.indexOf(finder, at + 1)) total += 40;
  }
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      dark += cells[r][c] ? 1 : 0;
      if (r && c && cells[r][c] === cells[r - 1][c] && cells[r][c] === cells[r][c - 1] && cells[r][c] === cells[r - 1][c - 1]) total += 3;
    }
  }
  return total + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
}

/** The rows of the code, `true` for dark, without the margin. */
function qrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  const version = 1 + BLOCKS.findIndex(([, first, length, second], i) => 4 + (i < 9 ? 8 : 16) + bytes.length * 8 <= (first * length + second * (length + 1)) * 8);
  if (!version) throw new Error('QR code: text too long');
  const size = 17 + 4 * version;
  const cells = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (r, c, dark) => { if (r >= 0 && c >= 0 && r < size && c < size) { cells[r][c] = dark; fixed[r][c] = true; } };

  for (let i = 0; i < size; i += 1) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [r, c] of [[3, 3], [3, size - 4], [size - 4, 3]]) {
    for (let y = -4; y <= 4; y += 1) for (let x = -4; x <= 4; x += 1) { const ring = Math.max(Math.abs(x), Math.abs(y)); set(r + y, c + x, ring !== 2 && ring !== 4); }
  }
  const centres = ALIGNMENT[version - 1];
  const last = centres.at(-1);
  for (const r of centres) {
    for (const c of centres) {
      if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) continue;
      for (let y = -2; y <= 2; y += 1) for (let x = -2; x <= 2; x += 1) set(r + y, c + x, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }
  }
  if (version >= 7) {
    const info = withCheck(version, 0x1f25, 12);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((info >> i) & 1) === 1;
      set(Math.floor(i / 3), size - 11 + (i % 3), dark);
      set(size - 11 + (i % 3), Math.floor(i / 3), dark);
    }
  }
  const format = (mask) => {
    const info = withCheck(mask, 0x537, 10) ^ 0x5412; // level M is 00
    for (let i = 0; i < 15; i += 1) {
      const dark = ((info >> i) & 1) === 1;
      if (i < 6) set(i, 8, dark); else if (i < 8) set(i + 1, 8, dark); else if (i === 8) set(8, 7, dark); else set(8, 14 - i, dark);
      if (i < 8) set(8, size - 1 - i, dark); else set(size - 15 + i, 8, dark);
    }
    set(size - 8, 8, true);
  };
  format(0); // its place, before the data

  const words = codewords(bytes, version);
  let at = 0;
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right -= 1;
    for (let i = 0; i < size; i += 1) {
      const r = up ? size - 1 - i : i;
      for (const c of [right, right - 1]) {
        if (fixed[r][c]) continue;
        cells[r][c] = ((words[at >> 3] >> (7 - (at & 7))) & 1) === 1; // nothing left: light
        at += 1;
      }
    }
  }

  let best;
  MASKS.forEach((mask, number) => {
    format(number);
    const drawn = cells.map((row, r) => row.map((dark, c) => (fixed[r][c] ? dark : dark !== mask(r, c))));
    const score = penalty(drawn);
    if (!best || score < best.score) best = { score, drawn };
  });
  return best.drawn;
}

/** The code as an SVG picture, always dark on light, with the margin the readers need. */
function qrSvg(text) {
  const cells = qrMatrix(text);
  const side = cells.length + 8;
  const path = cells.flatMap((row, r) => row.map((dark, c) => (dark ? `M${c + 4} ${r + 4}h1v1h-1z` : ''))).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${side}v${side}H0z"/><path fill="#000" d="${path}"/></svg>`;
}

module.exports = { qrMatrix, qrSvg };
