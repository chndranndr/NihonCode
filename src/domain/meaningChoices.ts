/**
 * Multiple-choice options for the vocabulary meaning drill (PRD 10.5).
 * Meanings are curated free text with mixed separators ("seven; 7",
 * "eight: 8", "how many?,how old?"), so typed English cannot be graded
 * fairly; the learner picks the meaning from a small set instead.
 *
 * Pure: no React, no storage. Randomness is injected for tests.
 */

export interface MeaningSource {
  kanji: string;
  kana: string;
  meaning: string;
}

export const MEANING_CHOICE_COUNT = 4;

/** Individual glosses of a meaning, normalized for overlap checks. */
export function glosses(meaning: string): string[] {
  return meaning
    .toLowerCase()
    .split(/[;,/:]/)
    .map((g) =>
      g
        .replace(/\([^)]*\)/g, " ")
        .replace(/[~～?!.]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((g) => g.length > 0);
}

/**
 * A distractor is fair only if it could not also be a correct answer: it must
 * not share the prompt's written form or reading (homographs such as N4 挨拶
 * carry their own meaning) and must not share any gloss with the target
 * ("seven; 7" for both 七 and 七つ).
 */
export function isFairDistractor(target: MeaningSource, candidate: MeaningSource): boolean {
  if (candidate.kanji === target.kanji || candidate.kana === target.kana) return false;
  const targetGlosses = new Set(glosses(target.meaning));
  const candidateGlosses = glosses(candidate.meaning);
  if (candidateGlosses.length === 0) return false;
  return !candidateGlosses.some((g) => targetGlosses.has(g));
}

/**
 * The target's meaning plus up to `count - 1` fair distractors from `pool`,
 * shuffled. Distractor meanings are also unique among themselves. Returns
 * fewer than `count` options only when the pool cannot supply enough.
 */
export function meaningChoices(
  target: MeaningSource,
  pool: readonly MeaningSource[],
  random: () => number = Math.random,
  count: number = MEANING_CHOICE_COUNT,
): string[] {
  const options: MeaningSource[] = [target];
  // Partial Fisher-Yates over indices: draws without replacement and stops
  // as soon as enough fair distractors are found, so large pools stay cheap.
  const order = pool.map((_, i) => i);
  for (let i = order.length - 1; i >= 0 && options.length < count; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
    const candidate = pool[order[i]];
    if (!options.every((o) => isFairDistractor(o, candidate))) continue;
    options.push(candidate);
  }
  const meanings = options.map((o) => o.meaning);
  for (let i = meanings.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [meanings[i], meanings[j]] = [meanings[j], meanings[i]];
  }
  return meanings;
}
