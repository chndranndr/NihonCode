/**
 * Grammar practice from the JLPT grammar pool (PRD 10.10, owner decision
 * 2026-12-08). Pure: no React, no storage. Turns gated JLPT grammar questions
 * into three practice shapes and builds a short, weakness-first session.
 *
 * - fill:  a sentence with one blank, four options (JLPT 文法形式の判断).
 * - order: a ★ question whose full chunk order is proven by the curated
 *          answered sentence; the learner arranges all four pieces.
 * - star:  a ★ question without a provable order; the learner picks the piece
 *          that goes in ★, exactly as the exam asks.
 *
 * Passage-bound and dialogue-split questions stay out: they need context
 * this screen does not show.
 */

export interface PracticeSourceQuestion {
  id: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  answerText: string;
  explanation?: string;
  answeredSentence?: string;
  passageId: string | null;
}

interface BaseItem {
  id: string;
  explanation?: string;
  answeredSentence?: string;
}

export interface FillItem extends BaseItem {
  kind: "fill";
  /** Prompt text before and after the blank. */
  before: string;
  after: string;
  options: string[];
  answer: string;
}

export interface OrderItem extends BaseItem {
  kind: "order";
  before: string;
  after: string;
  /** Slot index (0-based) that carries ★. */
  starSlot: number;
  /** The pieces in source option order (shown shuffled by the UI). */
  pieces: string[];
  /** The proven correct sequence of pieces. */
  order: string[];
}

export interface StarItem extends BaseItem {
  kind: "star";
  before: string;
  after: string;
  starSlot: number;
  slotCount: number;
  options: string[];
  answer: string;
}

export type PracticeItem = FillItem | OrderItem | StarItem;

const BLANK = /_{3,}/;
const STAR_TOKEN = /…?★…?/;
const SLOT_TOKENS = /_{3,}|…?★…?/g;

/** Comparison form: no spacing, punctuation, quotes or inline readings. */
export function compact(text: string): string {
  return text.replace(/\([^)]*\)|（[^）]*）/g, "").replace(/[\s、。！？!?「」]/g, "");
}

function tidy(text: string): string {
  return text.replace(/[\s]+/g, " ").trim();
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((p) => [x, ...p]),
  );
}

function wellFormedOptions(q: PracticeSourceQuestion): boolean {
  return (
    q.options.length === 4 &&
    q.options.every((o) => o.trim().length > 0 && !o.includes("_") && !o.includes("★")) &&
    new Set(q.options).size === 4 &&
    q.options[q.answerIndex] === q.answerText
  );
}

/**
 * The single order of `pieces` that rebuilds `answeredSentence` between
 * `before` and `after`, or null when none or several do. The ★ piece of a
 * proven order must equal the exam key, so a derived order never contradicts
 * the curated answer.
 */
export function deriveOrder(
  before: string,
  after: string,
  pieces: string[],
  answeredSentence: string,
  starSlot: number,
  answer: string,
): string[] | null {
  const full = compact(answeredSentence);
  const matches = permutations(pieces).filter((p) =>
    full.includes(compact(before) + p.map(compact).join("") + compact(after)),
  );
  if (matches.length !== 1) return null;
  const [order] = matches;
  return order[starSlot] === answer ? order : null;
}

/** One gated JLPT grammar question as a practice item, or null to skip it. */
export function toPracticeItem(q: PracticeSourceQuestion): PracticeItem | null {
  if (q.passageId !== null || !wellFormedOptions(q)) return null;
  const shared = {
    id: q.id,
    ...(q.explanation ? { explanation: q.explanation } : {}),
    ...(q.answeredSentence ? { answeredSentence: q.answeredSentence } : {}),
  };

  if (STAR_TOKEN.test(q.prompt)) {
    const tokens = q.prompt.match(SLOT_TOKENS) ?? [];
    const starSlot = tokens.findIndex((t) => t.includes("★"));
    const first = q.prompt.search(SLOT_TOKENS);
    const lastToken = tokens[tokens.length - 1] ?? "";
    const last = q.prompt.lastIndexOf(lastToken) + lastToken.length;
    // Text between slots would sit inside the arranged sequence; skip those.
    const between = q.prompt.slice(first, last).replace(SLOT_TOKENS, "");
    if (tokens.length !== 4 || starSlot < 0 || compact(between) !== "") return null;
    const before = tidy(q.prompt.slice(0, first));
    const after = tidy(q.prompt.slice(last));
    const order = q.answeredSentence
      ? deriveOrder(before, after, q.options, q.answeredSentence, starSlot, q.answerText)
      : null;
    if (order)
      return { ...shared, kind: "order", before, after, starSlot, pieces: q.options, order };
    return {
      ...shared,
      kind: "star",
      before,
      after,
      starSlot,
      slotCount: tokens.length,
      options: q.options,
      answer: q.answerText,
    };
  }

  const blanks = q.prompt.match(new RegExp(BLANK.source, "g")) ?? [];
  if (blanks.length !== 1) return null;
  const [before, after] = q.prompt.split(BLANK).map(tidy);
  return { ...shared, kind: "fill", before, after, options: q.options, answer: q.answerText };
}

export function practiceItems(questions: readonly PracticeSourceQuestion[]): PracticeItem[] {
  return questions.map(toPracticeItem).filter((i): i is PracticeItem => i !== null);
}

export function isCorrect(item: PracticeItem, response: string | string[]): boolean {
  if (item.kind === "order") {
    return (
      Array.isArray(response) &&
      response.length === item.order.length &&
      response.every((r, i) => r === item.order[i])
    );
  }
  return response === item.answer;
}

export interface PracticeMastery {
  attempts: number;
  accuracy: number;
}

/** Same bar the dashboard uses for drilled items. */
export const MASTERED_ACCURACY = 0.8;

export function isMastered(m: PracticeMastery | undefined): boolean {
  return m !== undefined && m.attempts > 0 && m.accuracy >= MASTERED_ACCURACY;
}

export const PRACTICE_SESSION_SIZE = 10;
/** Arranging tiles takes longer; cap them so a session stays short. */
export const MAX_ARRANGE_PER_SESSION = 3;

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Weakness first: missed items, then unseen, then mastered ones for review.
 * At most MAX_ARRANGE_PER_SESSION ★ items (order or star) per session.
 */
export function buildPracticeSession(
  items: readonly PracticeItem[],
  mastery: ReadonlyMap<string, PracticeMastery>,
  random: () => number = Math.random,
  size: number = PRACTICE_SESSION_SIZE,
): PracticeItem[] {
  const missed: PracticeItem[] = [];
  const unseen: PracticeItem[] = [];
  const known: PracticeItem[] = [];
  for (const item of items) {
    const m = mastery.get(item.id);
    if (!m || m.attempts === 0) unseen.push(item);
    else if (isMastered(m)) known.push(item);
    else missed.push(item);
  }
  const picked: PracticeItem[] = [];
  let arrange = 0;
  for (const bucket of [missed, unseen, known]) {
    for (const item of shuffled(bucket, random)) {
      if (picked.length >= size) break;
      if (item.kind !== "fill") {
        if (arrange >= MAX_ARRANGE_PER_SESSION) continue;
        arrange += 1;
      }
      picked.push(item);
    }
  }
  return shuffled(picked, random);
}
