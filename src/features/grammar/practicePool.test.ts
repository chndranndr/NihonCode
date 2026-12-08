import { describe, expect, it } from "vitest";
import { loadJlptLevel } from "../../content/loaders";
import { isCorrect, practiceItems } from "../../domain/grammarPractice";

// The practice screen draws from the gated JLPT grammar pool; every derived
// item must grade its own key correct, and every level must offer sessions.
describe("grammar practice over the shipped JLPT grammar pool", () => {
  it.each(["n5", "n4", "n3", "n2", "n1"] as const)("%s", async (level) => {
    const pool = await loadJlptLevel(level);
    const items = practiceItems(pool.grammar.items.flatMap((s) => s.questions));
    const kinds = { fill: 0, order: 0, star: 0 };
    for (const item of items) {
      kinds[item.kind] += 1;
      const key = item.kind === "order" ? item.order : item.answer;
      expect(isCorrect(item, key), item.id).toBe(true);
    }
    expect(items.length).toBeGreaterThanOrEqual(150);
    expect(kinds.fill).toBeGreaterThan(kinds.order + kinds.star);
  });
});
