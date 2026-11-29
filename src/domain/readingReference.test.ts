import { describe, expect, it } from "vitest";
import { makeFullDate } from "./dates";
import { numberReading } from "./numbers";
import { dateExample, dateReference, numberExample, numberReference } from "./readingReference";

const irregularLabels = (groups: ReturnType<typeof numberReference>) =>
  groups.flatMap((g) => g.cells.filter((c) => c.regular).map((c) => c.label));

describe("number reference", () => {
  it("grows with the configured range", () => {
    expect(numberReference(99).map((g) => g.title)).toEqual(["ONES", "TENS"]);
    expect(numberReference(999_999).map((g) => g.title)).toEqual([
      "ONES",
      "TENS",
      "HUNDREDS",
      "THOUSANDS",
      "MAN (10,000)",
    ]);
  });

  it("flags exactly the sound-changed hundreds and thousands", () => {
    expect(irregularLabels(numberReference(999_999))).toEqual([
      "300",
      "600",
      "800",
      "3000",
      "8000",
    ]);
    const sanbyaku = numberReference(999)
      .flatMap((g) => g.cells)
      .find((c) => c.label === "300");
    expect(sanbyaku).toMatchObject({
      reading: "さんびゃく",
      regular: "さんひゃく",
      romaji: "sanbyaku",
    });
  });

  it("example parts concatenate to the graded reading", () => {
    for (const n of [1, 10, 11, 300, 8008, 10_000, 165_389, 999_999]) {
      const ex = numberExample(n);
      expect(ex.parts.map((p) => p.reading).join(""), String(n)).toBe(numberReading(n).jp);
    }
    expect(numberExample(165_389).parts.map((p) => p.label)).toEqual([
      "160,000",
      "5,000",
      "300",
      "80",
      "9",
    ]);
  });
});

describe("date reference", () => {
  it("weekday mode lists the seven days with kana readings", () => {
    const [weekdays] = dateReference("weekdays");
    expect(weekdays.cells).toHaveLength(7);
    expect(weekdays.cells[0]).toMatchObject({ label: "月曜日", reading: "げつようび" });
  });

  it("full mode flags the irregular months and day counters", () => {
    const [months, days] = dateReference("full");
    expect(months.cells.filter((c) => c.regular).map((c) => c.label)).toEqual([
      "4月",
      "7月",
      "9月",
    ]);
    expect(days.cells).toHaveLength(31);
    expect(days.cells.filter((c) => c.regular).map((c) => c.label)).toEqual([
      "1日",
      "2日",
      "3日",
      "4日",
      "5日",
      "6日",
      "7日",
      "8日",
      "9日",
      "10日",
      "14日",
      "20日",
      "24日",
    ]);
  });

  it("date example parts concatenate to the graded reading", () => {
    const d = makeFullDate(2020, 2030);
    expect(
      dateExample(d)
        .parts.map((p) => p.reading)
        .join(""),
    ).toBe(d.japanese);
  });
});
