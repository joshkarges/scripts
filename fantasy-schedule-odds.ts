// Fantasy football "schedule luck" calculator.
//
// Fill in TEAMS, SCORES, and SCHEDULE below, then run:
//   npx tsx fantasy-schedule-odds.ts
//
// Output is tab-separated, so it pastes straight into Google Sheets.
// Row = team, column = number of wins (0..weeks), cell = fraction of schedule
// permutations in which that team finishes with exactly that many wins.

// ---------------------------------------------------------------------------
// CONFIG
// ---------------------------------------------------------------------------

const TEAMS: string[] = [
  "Oh For Twelve",
  "Noah and the Abracadabrahams",
  "Bandit Heeler",
  "GK Power",
  "Female Empowerment",
  "Bobby Boucher"
];

// SCORES[team][week], in the same order as TEAMS.
// The number of weeks played is the length of each row.
const SCORES: number[][] = [
  [
    94,
    172,
    112,
    159,
    179,
    111,
    150,
    131,
    137,
    116,
    133,
    144
  ],  // Oh For Twelve
  [
    154,
    132,
    149,
    118,
    185,
    89,
    146,
    174,
    135,
    132,
    145,
    117
  ],  // Noah and the Abracadabrahams
  [
    141,
    146,
    129,
    169,
    96,
    142,
    131,
    125,
    151,
    143,
    116,
    139
  ],  // Bandit Heeler
  [
    125,
    90,
    77,
    93,
    139,
    108,
    127,
    82,
    115,
    78,
    131,
    121
  ], // GK Power
  [
    117,
    143,
    151,
    121,
    115,
    113,
    84,
    140,
    144,
    123,
    125,
    117
  ], // Female Empowerment
  [
    143,
    110,
    140,
    97,
    124,
    95,
    139,
    114,
    86,
    161,
    124,
    135
  ] // Bobby Boucher
];

// Schedule using 1-based "slot" numbers (team 1 = first slot, etc.).
// Each inner array is one week. The schedule repeats if there are more
// weeks of scores than weeks listed here.
const SCHEDULE: [number, number][][] = [
  [[0, 1], [2, 5], [3, 4]],
  [[0, 4], [1, 5], [2, 3]],
  [[0, 3], [1, 2], [4, 5]],
  [[0, 2], [1, 4], [3, 5]],
  [[0, 5], [1, 2], [3, 4]],
  [[0, 4], [1, 3], [2, 5]],
  [[0, 3], [1, 5], [2, 4]],
  [[0, 1], [2, 3], [4, 5]],
  [[0, 2], [1, 4], [3, 5]],
  [[0, 5], [1, 3], [2, 4]],
  [[0, 1], [2, 5], [3, 4]],
  [[0, 4], [1, 5], [2, 3]],
  [[0, 3], [1, 2], [4, 5]],
  [[0, 2], [1, 4], [3, 5]]
];

// How a tie counts: 0 = loss, 1 = win for both. (Fractional values not supported.)
const TIE_COUNTS_AS_WIN = false;

// Exact enumeration is n! permutations. Above this many teams, fall back to
// random sampling (10 teams = 3.6M perms is fine; 12 teams = 479M is slow).
const MAX_TEAMS_FOR_EXACT = 10;
const SAMPLES_IF_RANDOM = 2_000_000;

// Decimal places in the output.
const PRECISION = 2;

// ---------------------------------------------------------------------------
// IMPLEMENTATION
// ---------------------------------------------------------------------------

const n = TEAMS.length;
const weeks = SCORES[0]?.length ?? 0;

function validate(): void {
  if (SCORES.length !== n) throw new Error(`SCORES has ${SCORES.length} rows, expected ${n}`);
  SCORES.forEach((row, i) => {
    if (row.length !== weeks) throw new Error(`${TEAMS[i]} has ${row.length} scores, expected ${weeks}`);
  });
  SCHEDULE.forEach((week, w) => {
    const seen = new Set<number>();
    for (const [a, b] of week) {
      for (const s of [a, b]) {
        if (s < 0 || s >= n) throw new Error(`Week ${w + 1}: slot ${s} out of range 0..${n - 1}`);
        if (seen.has(s)) throw new Error(`Week ${w + 1}: slot ${s} appears twice`);
        seen.add(s);
      }
    }
  });
}

// Flatten the schedule into [weekIndex, slotA, slotB] for every game played.
const games: [number, number, number][] = [];
for (let w = 0; w < weeks; w++) {
  for (const [a, b] of SCHEDULE[w % SCHEDULE.length]) games.push([w, a, b]);
}

// counts[team][wins] = number of permutations producing that result
const counts: number[][] = TEAMS.map(() => new Array(weeks + 1).fill(0));
const wins = new Array<number>(n).fill(0);

// perm[slot] = team index placed in that slot
function tally(perm: number[]): void {
  wins.fill(0);
  for (const [w, sa, sb] of games) {
    const ta = perm[sa];
    const tb = perm[sb];
    const a = SCORES[ta][w];
    const b = SCORES[tb][w];
    if (a > b) wins[ta]++;
    else if (b > a) wins[tb]++;
    else if (TIE_COUNTS_AS_WIN) {
      wins[ta]++;
      wins[tb]++;
    }
  }
  for (let t = 0; t < n; t++) counts[t][wins[t]]++;
}

function enumerateAll(): number {
  // Heap's algorithm (iterative)
  const perm = TEAMS.map((_, i) => i);
  const c = new Array<number>(n).fill(0);
  let total = 1;
  tally(perm);
  let i = 0;
  while (i < n) {
    if (c[i] < i) {
      const j = i % 2 === 0 ? 0 : c[i];
      [perm[j], perm[i]] = [perm[i], perm[j]];
      tally(perm);
      total++;
      c[i]++;
      i = 0;
    } else {
      c[i] = 0;
      i++;
    }
  }
  return total;
}

function sampleRandom(samples: number): number {
  const perm = TEAMS.map((_, i) => i);
  for (let s = 0; s < samples; s++) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    tally(perm);
  }
  return samples;
}

function main(): void {
  validate();
  const exact = n <= MAX_TEAMS_FOR_EXACT;
  const total = exact ? enumerateAll() : sampleRandom(SAMPLES_IF_RANDOM);

  console.error(
    exact
      ? `Exact: ${total.toLocaleString()} permutations, ${weeks} weeks`
      : `Sampled: ${total.toLocaleString()} random permutations, ${weeks} weeks`,
  );

  const header = ["Team", ...Array.from({ length: weeks + 1 }, (_, w) => `${w} Wins`)];
  const rows = TEAMS.map((name, t) => [
    name,
    ...counts[t].map((c) => (c / total * 100).toFixed(PRECISION)),
  ]);

  // stdout = only the table, so `... | pbcopy` gives clean clipboard contents
  console.log([header, ...rows].map((r) => r.join("\t")).join("\n"));
}

main();
