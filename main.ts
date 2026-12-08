// JSON Lines Sum Sprint — fastest Node 22 program.
//
// Reads the single case file from /input/<id>.in (or $MAKEFUN_INPUT_DIR) and
// writes "<sum> <count>\n" to /output/<id>.out (or $MAKEFUN_OUTPUT_DIR).
// The sum is the exact sum of the integer field `amount` over all lines, and
// the count is the number of lines carrying that field as an integer.
//
// Speed design (written from scratch for this bounty):
//  - Read the whole input at once (no per-line or per-chunk state to carry).
//  - View the bytes as a latin1 string and split it once on the raw 8 bytes
//    `"amount"` with String.split. That is a single native scan: the old
//    version called Buffer.indexOf once per candidate (~23k native calls on
//    the 2.1 MB example, ~250 ns of call overhead each), while split finds
//    every candidate in one pass and hands each boundary to cheap JS.
//    latin1 maps bytes 1:1, and every byte this scanner inspects (the
//    pattern, backslash, colon, space, '-', digits) is ASCII; a UTF-8
//    continuation byte is >= 0x80 and can never equal one of them, so
//    scanning in latin1 space is exactly equivalent to scanning bytes.
//  - Each split boundary is one candidate: validate it in place — the
//    opening quote must not be escaped (odd run of backslashes before it)
//    and the next non-space byte must be ':' (so a string value "amount",
//    or a key that merely contains the text `"amount"` inside escapes, is
//    never counted).
//  - Parse the value's digits by hand into a double (every counted amount is
//    within +/- (2^53 - 1), so it is exact), reject fractions/exponents, and
//    accumulate exactly in a hi/lo split (lo = low 32 bits, hi = the rest as
//    an exact double; both halves stay far inside 2^53). Only at the end is
//    the total formed as a BigInt. No JSON.parse, no per-line allocation.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const BS = 92; // backslash
const COLON = 58; // :
const SPACE = 32; // space
const MINUS = 45; // -
const DOT = 46; // .
const ZERO = 48; // 0
const NINE = 57; // 9
const E_LO = 101; // e
const E_HI = 69; // E
const TWO32 = 4294967296;

const names = readdirSync(INPUT_DIR);
const inFiles = names.filter((f) => f.endsWith('.in'));
const targets = inFiles.length > 0 ? inFiles : names.length === 1 ? names : [];

for (const inName of targets) {
  const buf = readFileSync(join(INPUT_DIR, inName));
  const outName = inName.endsWith('.in') ? `${inName.slice(0, -3)}.out` : `${inName}.out`;

  let sumLo = 0; // low 32 bits of the total, 0 .. 2^32 - 1
  let sumHi = 0; // the rest, in units of 2^32, an exact integer double
  let count = 0;

  // One native split on `"amount"`: boundary k (between parts[k] and
  // parts[k + 1]) is the k-th occurrence of the key text.
  const parts = buf.toString('latin1').split('"amount"');
  for (let k = 0; k < parts.length - 1; k++) {
    const prev = parts[k];
    const next = parts[k + 1];

    // The opening quote is escaped (an odd run of backslashes before it),
    // so this `"amount"` sits inside a string, not as a key: skip it.
    let b = 0;
    for (let e = prev.length - 1; e >= 0 && prev.charCodeAt(e) === BS; e--) b++;
    if (b % 2 === 1) continue;

    // A key is followed by ':', after spaces. Anything else (a string value
    // "amount", or a stray occurrence) is not the field.
    let j = 0;
    let c = next.charCodeAt(0);
    while (c === SPACE) {
      j++;
      c = next.charCodeAt(j);
    }
    if (c !== COLON) continue;
    j++;
    c = next.charCodeAt(j);
    while (c === SPACE) {
      j++;
      c = next.charCodeAt(j);
    }

    // The value: only a bare integer (optional '-', digits only) counts.
    // Note: charCodeAt past the end of `next` is NaN (the value itself is
    // the string "amount", i.e. the next split point), so the digit test
    // must be NaN-safe: NaN fails `>= ZERO` and is rejected here.
    let neg = false;
    if (c === MINUS) {
      neg = true;
      j++;
      c = next.charCodeAt(j);
    }
    if (!(c >= ZERO && c <= NINE)) continue; // string, true, false, null
    let v = 0;
    while (c >= ZERO && c <= NINE) {
      v = v * 10 + (c - ZERO);
      j++;
      c = next.charCodeAt(j);
    }
    if (c === DOT || c === E_LO || c === E_HI) continue; // fraction / exponent
    // Digits ran to the end of this piece (c is NaN): the next byte is the
    // opening quote of the next `"amount"`, so no valid terminator follows
    // the number — cannot happen in a valid line, reject it anyway.
    if (c !== c) continue;
    if (neg) v = -v;

    // Exact split: v is an integer within +/- (2^53 - 1), so both halves
    // below are exact, and sumHi stays far inside 2^53.
    let lo = v % TWO32;
    if (lo < 0) lo += TWO32;
    const hi = (v - lo) / TWO32;
    sumLo += lo;
    if (sumLo >= TWO32) {
      sumLo -= TWO32;
      sumHi += 1;
    }
    sumHi += hi;
    count++;
  }

  const total = BigInt(sumHi) * 4294967296n + BigInt(sumLo);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, outName), `${total} ${count}\n`);
}
