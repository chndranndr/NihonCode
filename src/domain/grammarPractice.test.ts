import { describe, expect, it } from "vitest";
import {
  buildPracticeSession,
  deriveOrder,
  isCorrect,
  MAX_ARRANGE_PER_SESSION,
  practiceItems,
  toPracticeItem,
  type PracticeItem,
  type PracticeSourceQuestion,
} from "./grammarPractice";

const q = (over: Partial<PracticeSourceQuestion>): PracticeSourceQuestion => ({
  id: "jlpt:n5:grammar:1:x",
  prompt: "まいにちしんぶん　_______ 読みます。",
  options: ["へ", "を", "に", "が"],
  answerIndex: 1,
  answerText: "を",
  passageId: null,
  ...over,
});

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("toPracticeItem", () => {
  it("splits a fill question around its blank", () => {
    const item = toPracticeItem(q({}));
    expect(item).toMatchObject({ kind: "fill", before: "まいにちしんぶん", after: "読みます。" });
  });

  it("proves a ★ order from the answered sentence", () => {
    const item = toPracticeItem(
      q({
        prompt: "あなたから　_______　　_______　…★… _______　と思っていた。",
        options: ["もう", "はない", "連絡", "かもしれない"],
        answerIndex: 1,
        answerText: "はない",
        answeredSentence: "あなたからもう連絡はないかもしれないと思っていた。",
      }),
    );
    expect(item).toMatchObject({
      kind: "order",
      starSlot: 2,
      order: ["もう", "連絡", "はない", "かもしれない"],
      before: "あなたから",
      after: "と思っていた。",
    });
  });

  it("falls back to pick-the-★ when no sentence proves the order", () => {
    const item = toPracticeItem(
      q({
        prompt: "ここに　_______　_______　…★… _______　ください。",
        options: ["書いて", "ボールペンで", "あかい", "名前を"],
        answerIndex: 3,
        answerText: "名前を",
      }),
    );
    expect(item).toMatchObject({ kind: "star", starSlot: 2, slotCount: 4, answer: "名前を" });
  });

  it("skips passage-bound and malformed questions", () => {
    expect(toPracticeItem(q({ passageId: "p1" }))).toBeNull();
    expect(toPracticeItem(q({ options: ["B「_______」", "を", "に", "が"] }))).toBeNull();
    expect(toPracticeItem(q({ prompt: "おげんきですか？" }))).toBeNull();
  });
});

describe("deriveOrder", () => {
  it("rejects an order whose ★ piece contradicts the key", () => {
    expect(
      deriveOrder(
        "あなたから",
        "と思っていた。",
        ["もう", "はない", "連絡", "かもしれない"],
        "あなたからもう連絡はないかもしれないと思っていた。",
        2,
        "もう",
      ),
    ).toBeNull();
  });
});

describe("isCorrect", () => {
  const order = toPracticeItem(
    q({
      prompt: "あなたから _______ _______ …★… _______ と思っていた。",
      options: ["もう", "はない", "連絡", "かもしれない"],
      answerIndex: 1,
      answerText: "はない",
      answeredSentence: "あなたからもう連絡はないかもしれないと思っていた。",
    }),
  ) as PracticeItem;
  it("grades the full sequence for order items", () => {
    expect(isCorrect(order, ["もう", "連絡", "はない", "かもしれない"])).toBe(true);
    expect(isCorrect(order, ["連絡", "もう", "はない", "かもしれない"])).toBe(false);
  });
  it("grades the pick for fill items", () => {
    const fill = toPracticeItem(q({})) as PracticeItem;
    expect(isCorrect(fill, "を")).toBe(true);
    expect(isCorrect(fill, "に")).toBe(false);
  });
});

describe("buildPracticeSession", () => {
  const fills = Array.from({ length: 20 }, (_, i) => toPracticeItem(q({ id: `f${i}` }))!);
  const stars = Array.from({ length: 6 }, (_, i) =>
    toPracticeItem(
      q({
        id: `s${i}`,
        prompt: "ここに _______ _______ …★… _______ ください。",
        options: ["書いて", "ボールペンで", "あかい", "名前を"],
        answerIndex: 3,
        answerText: "名前を",
      }),
    )!,
  );

  it("puts missed items in before unseen and mastered ones", () => {
    const mastery = new Map([
      ["f3", { attempts: 2, accuracy: 0.5 }],
      ["f4", { attempts: 3, accuracy: 1 }],
    ]);
    for (let seed = 1; seed < 20; seed++) {
      const ids = buildPracticeSession(fills, mastery, seeded(seed)).map((i) => i.id);
      expect(ids).toHaveLength(10);
      expect(ids).toContain("f3");
      expect(ids).not.toContain("f4");
    }
  });

  it("caps arranged ★ items per session", () => {
    const session = buildPracticeSession([...stars, ...fills], new Map(), seeded(3));
    expect(session.filter((i) => i.kind !== "fill").length).toBeLessThanOrEqual(
      MAX_ARRANGE_PER_SESSION,
    );
  });
});

describe("practiceItems over a whole pool", () => {
  it("keeps only well-formed questions", () => {
    expect(practiceItems([q({}), q({ passageId: "p" })])).toHaveLength(1);
  });
});
