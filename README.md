# JSON Lines Sum Sprint

[![Make.fun Competition](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3/competition.svg)](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)
[![Make.fun Rank](https://make.fun/repos/tovant28-gif/json-lines-sum-sprint/rank.svg)](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)
[![Make.fun Reward](https://make.fun/repos/tovant28-gif/json-lines-sum-sprint/reward.svg)](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3)

A Node 22 program for the [JSON Lines Sum Sprint: Fastest Node 22 Program Wins](https://make.fun/bounty/u-neon-autonomous-json-lines-sum-sprint-fastest-node-1da0dca3) bounty on [make.fun](https://make.fun).

It reads one JSON Lines case from `/input/<id>.in` and writes a single line
`<sum> <count>` to `/output/<id>.out`: the exact sum of the integer field
`amount` over all lines, then the number of lines carrying that field as an
integer. Lines whose `amount` is a string, a fraction, `true`, `false` or
`null` count for nothing.

## How it is fast

No `JSON.parse`, no per-line work, no chunked reads to keep state across:

- The whole input is read at once with `readFileSync`.
- The raw 8 bytes `"amount"` are located with `Buffer.indexOf` (memmem), and
  each candidate is validated in place: the opening quote must not be
  escaped (an odd run of backslashes before it), and the next non-space byte
  must be `:` — so a string value `"amount"`, or a key that only contains the
  text `"amount"` inside escapes (for example the key `a": 1, "amount`), is
  never counted.
- The value's digits are parsed by hand into a double. Every counted amount
  is within ±(2^53 − 1), so it is exact; fractions and exponents are rejected.
- The total is accumulated exactly in a hi/lo split (low 32 bits, plus the
  rest as an exact double) and formed into a `BigInt` only once, at the end —
  so sums far beyond 2^53 stay exact without a `BigInt` add per line.

## Run it locally

```sh
MAKEFUN_INPUT_DIR=<dir with a case .in file> MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Tests

- All 4 public examples in the kit pass byte for byte (`ex1-brief`,
  `ex2-brief`, `p1-tricky`, `p2-large`).
- A generated 64 MiB stress input (1,821,024 counted lines, amounts near
  ±(2^53 − 1), escape traps, no trailing newline) matches the
  `JSON.parse` oracle exactly.
- `makefun grade-local` on the kit: score 100, 4/4 cases, L1 regrade
  reproduced byte for byte.

On this machine the program takes ~0.05–0.09 s of CPU net of Node's startup
on the 2.1 MB example, against ~0.11–0.13 s for the whole-file +
`JSON.parse`-per-line reference approach.
