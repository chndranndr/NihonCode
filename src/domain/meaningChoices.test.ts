import { describe, expect, it } from "vitest";
import { glosses, isFairDistractor, meaningChoices, type MeaningSource } from "./meaningChoices";

const w = (kanji: string, kana: string, meaning: string): MeaningSource => ({
  kanji,
  kana,
  meaning,
});

/** Deterministic LCG so draws are reproducible. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("glosses", () => {
  it("splits on every separator the data uses", () => {
    expect(glosses("eight: 8")).toEqual(["eight", "8"]);
    expect(glosses("how many?,how old?")).toEqual(["how many", "how old"]);
    expect(glosses("seventh day of the month / 7 days")).toEqual([
      "seventh day of the month",
      "7 days",
    ]);
  });
  it("drops parentheticals", () => {
    expect(glosses("a little (bit); few")).toEqual(["a little", "few"]);
  });
});

describe("isFairDistractor", () => {
  it("rejects a shared gloss", () => {
    expect(isFairDistractor(w("七", "しち", "seven; 7"), w("七つ", "ななつ", "seven; 7"))).toBe(
      false,
    );
    expect(isFairDistractor(w("半分", "はんぶん", "half"), w("半", "はん", "half; semi-"))).toBe(
      false,
    );
  });
  it("rejects homographs and same readings", () => {
    expect(
      isFairDistractor(w("挨拶", "あいさつ", "a greeting"), w("挨拶", "あいさつする", "to greet")),
    ).toBe(false);
    expect(isFairDistractor(w("橋", "はし", "bridge"), w("箸", "はし", "chopsticks"))).toBe(false);
  });
  it("accepts an unrelated word", () => {
    expect(isFairDistractor(w("七", "しち", "seven; 7"), w("犬", "いぬ", "dog"))).toBe(true);
  });
});

describe("meaningChoices", () => {
  const pool = [
    w("七", "しち", "seven; 7"),
    w("七つ", "ななつ", "seven; 7"),
    w("犬", "いぬ", "dog"),
    w("猫", "ねこ", "cat"),
    w("本", "ほん", "book"),
    w("水", "みず", "water"),
    w("山", "やま", "mountain"),
  ];

  it("returns the target plus three fair, distinct distractors", () => {
    for (let seed = 1; seed < 50; seed++) {
      const choices = meaningChoices(pool[0], pool, seeded(seed));
      expect(choices).toHaveLength(4);
      expect(choices.filter((c) => c === "seven; 7")).toHaveLength(1);
      expect(new Set(choices).size).toBe(4);
    }
  });

  it("returns fewer options only when the pool runs out", () => {
    expect(meaningChoices(pool[0], pool.slice(0, 3), seeded(7))).toHaveLength(2);
  });
});
