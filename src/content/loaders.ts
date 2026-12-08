/**
 * Bundler-side loaders for the clean pool (Phase 3 loader swap + per-level
 * lazy loading). Each level's datasets load through dynamic imports, so the
 * initial bundle carries no inactive-level chunks (docs/architecture.md
 * "Lazy loading"); the active level is fetched once and cached. data/clean/ is the
 * app's single source of truth; scripts/audit-clean.mjs proves it
 * defect-free. The e2e journey runs gate.ts's validators over fs-read clean
 * files instead, because bundler imports do not load under bare Node.
 */

import type { JlptLevel } from "./ids";
import type {
  GateResult,
  GrammarLesson,
  JlptCategory,
  JlptSet,
  KanaItem,
  KanjiItem,
  PracticeCoreIndex,
  VocabItem,
} from "./models";

// The gate (and zod) load lazily, alongside the data chunks, so the entry
// bundle carries no validation code (docs/quality.md "Entry chunk optimize").
const loadGate = () => import("./gate");

/** Levels whose pools are curated and served (docs/decisions.md). */
export const ENABLED_LEVELS: readonly JlptLevel[] = ["n5", "n4", "n3", "n2", "n1"];

export interface LevelData {
  level: JlptLevel;
  kana: GateResult<KanaItem>;
  kanji: GateResult<KanjiItem>;
  vocab: GateResult<VocabItem>;
  grammar: GateResult<GrammarLesson>;
}

export class LevelUnavailableError extends Error {
  constructor(level: JlptLevel) {
    super(`level ${level} is not enabled yet (docs/decisions.md)`);
    this.name = "LevelUnavailableError";
  }
}

// kana is shared across levels; one cached load serves every level.
let kanaCache: GateResult<KanaItem> | null = null;

async function loadKana(): Promise<GateResult<KanaItem>> {
  if (!kanaCache) {
    // Dynamic import: the active level is selected at runtime from prefs and
    // only that level's chunks may load (Phase 3 DoD); static imports would
    // bundle every level up front.
    const [gate, mod] = await Promise.all([loadGate(), import("../../data/clean/kana.json")]);
    kanaCache = gate.validateKana(mod.default);
  }
  return kanaCache;
}

/**
 * Load one level's datasets. The gate rejects levels outside the enabled
 * set, so a stored preference can never surface uncurated content.
 */
export async function loadLevelData(level: JlptLevel): Promise<LevelData> {
  if (!ENABLED_LEVELS.includes(level)) throw new LevelUnavailableError(level);
  // Per-level chunk selection; see loadKana for why dynamic imports here.
  const [gate, kana, kanjiMod, vocabMod, grammarMod] = await Promise.all([
    loadGate(),
    loadKana(),
    import(`../../data/clean/kanji_${level}.json`),
    import(`../../data/clean/vocabulary_${level}.json`),
    import(`../../data/clean/grammar_${level}.json`),
  ]);
  return {
    level,
    kana,
    kanji: gate.validateKanji(kanjiMod.default, level),
    vocab: gate.validateVocab(vocabMod.default, level),
    grammar: gate.validateGrammar(grammarMod.default, level),
  };
}

/** All five categories ship (data-recon 2026-09-23): reading passages and
 * listening questions restored from the source; docs/decisions.md records the
 * owner's unlock and the superseded locked-panel decisions. */
export const LIVE_JLPT_CATEGORIES = [
  "grammar",
  "kanji",
  "vocabulary",
  "reading",
  "listening",
] as const;

export type JlptPool = Record<JlptCategory, GateResult<JlptSet>>;

const jlptCache = new Map<JlptLevel, JlptPool>();

// Literal category segments per level: a template-literal category makes the
// bundler glob every file under jlpt/ and emit chunks for content the app
// should not serve. One literal thunk per level keeps the chunk set exact.
const JLPT_IMPORTS: Record<JlptLevel, () => Promise<JlptFileBundle>> = {
  n5: () =>
    Promise.all([
      import("../../data/clean/jlpt/n5/grammar.json"),
      import("../../data/clean/jlpt/n5/kanji.json"),
      import("../../data/clean/jlpt/n5/vocabulary.json"),
      import("../../data/clean/jlpt/n5/reading.json"),
      import("../../data/clean/jlpt/n5/listening.json"),
    ]) as Promise<JlptFileBundle>,
  n4: () =>
    Promise.all([
      import("../../data/clean/jlpt/n4/grammar.json"),
      import("../../data/clean/jlpt/n4/kanji.json"),
      import("../../data/clean/jlpt/n4/vocabulary.json"),
      import("../../data/clean/jlpt/n4/reading.json"),
      import("../../data/clean/jlpt/n4/listening.json"),
    ]) as Promise<JlptFileBundle>,
  n3: () =>
    Promise.all([
      import("../../data/clean/jlpt/n3/grammar.json"),
      import("../../data/clean/jlpt/n3/kanji.json"),
      import("../../data/clean/jlpt/n3/vocabulary.json"),
      import("../../data/clean/jlpt/n3/reading.json"),
      import("../../data/clean/jlpt/n3/listening.json"),
    ]) as Promise<JlptFileBundle>,
  n2: () =>
    Promise.all([
      import("../../data/clean/jlpt/n2/grammar.json"),
      import("../../data/clean/jlpt/n2/kanji.json"),
      import("../../data/clean/jlpt/n2/vocabulary.json"),
      import("../../data/clean/jlpt/n2/reading.json"),
      import("../../data/clean/jlpt/n2/listening.json"),
    ]) as Promise<JlptFileBundle>,
  n1: () =>
    Promise.all([
      import("../../data/clean/jlpt/n1/grammar.json"),
      import("../../data/clean/jlpt/n1/kanji.json"),
      import("../../data/clean/jlpt/n1/vocabulary.json"),
      import("../../data/clean/jlpt/n1/reading.json"),
      import("../../data/clean/jlpt/n1/listening.json"),
    ]) as Promise<JlptFileBundle>,
};

type JlptFileBundle = [
  { default: unknown },
  { default: unknown },
  { default: unknown },
  { default: unknown },
  { default: unknown },
];

/** Load one level's JLPT practice sets through the gate, cached per level. */
export async function loadJlptLevel(level: JlptLevel): Promise<JlptPool> {
  if (!ENABLED_LEVELS.includes(level)) throw new LevelUnavailableError(level);
  const cached = jlptCache.get(level);
  if (cached) return cached;
  const [gate, [grammarMod, kanjiMod, vocabMod, readingMod, listeningMod]] = await Promise.all([
    loadGate(),
    JLPT_IMPORTS[level](),
  ]);
  const { validateJlpt } = gate;
  const pool: JlptPool = {
    grammar: validateJlpt(grammarMod.default, level, "grammar"),
    kanji: validateJlpt(kanjiMod.default, level, "kanji"),
    vocabulary: validateJlpt(vocabMod.default, level, "vocabulary"),
    reading: validateJlpt(readingMod.default, level, "reading"),
    listening: validateJlpt(listeningMod.default, level, "listening"),
  };
  jlptCache.set(level, pool);
  return pool;
}

// Grammar practice needs only the grammar file; loading the whole JLPT bundle
// (reading and listening are the heavy files) on the Learn page would waste
// bandwidth. Literal imports per level, as above.
const JLPT_GRAMMAR_IMPORTS: Record<JlptLevel, () => Promise<{ default: unknown }>> = {
  n5: () => import("../../data/clean/jlpt/n5/grammar.json"),
  n4: () => import("../../data/clean/jlpt/n4/grammar.json"),
  n3: () => import("../../data/clean/jlpt/n3/grammar.json"),
  n2: () => import("../../data/clean/jlpt/n2/grammar.json"),
  n1: () => import("../../data/clean/jlpt/n1/grammar.json"),
};

const jlptGrammarCache = new Map<JlptLevel, GateResult<JlptSet>>();

/** One level's gated JLPT grammar sets only (grammar practice, PRD 10.10). */
export async function loadJlptGrammar(level: JlptLevel): Promise<GateResult<JlptSet>> {
  if (!ENABLED_LEVELS.includes(level)) throw new LevelUnavailableError(level);
  const cached = jlptCache.get(level)?.grammar ?? jlptGrammarCache.get(level);
  if (cached) return cached;
  const [gate, mod] = await Promise.all([loadGate(), JLPT_GRAMMAR_IMPORTS[level]()]);
  const result = gate.validateJlpt(mod.default, level, "grammar");
  jlptGrammarCache.set(level, result);
  return result;
}

let practiceCoreCache: PracticeCoreIndex | null = null;

/**
 * The practice_core reverse index (which JLPT questions touch a kanji/vocab
 * entry). Shared across levels; one cached load. Frozen and audit-clean —
 * referential integrity is guarded by scripts/audit-clean.mjs.
 */
export async function loadPracticeCore(): Promise<PracticeCoreIndex> {
  if (practiceCoreCache) return practiceCoreCache;
  const mod = await import("../../data/clean/practice_core.json");
  practiceCoreCache = mod.default as PracticeCoreIndex;
  return practiceCoreCache;
}
