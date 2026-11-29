/**
 * Reading reference for the generated drills (numbers, dates): the building
 * blocks a learner combines, with irregular sound changes flagged. Every
 * reading comes from the same functions the drills grade against, so the
 * reference can never disagree with the answer key. Pure domain.
 */

import { dayReading, monthReading, WEEKDAYS, yearReading, type FullDate } from "./dates";
import { numberReading } from "./numbers";
import { kanaToRomaji } from "./romaji";

export interface ReferenceCell {
  id: string;
  /** What the cell shows: digits or the written form (三月, 月曜日). */
  label: string;
  reading: string;
  romaji: string;
  meaning?: string;
  /** The reading a learner would guess by rule; set only when it differs. */
  regular?: string;
}

export interface ReferenceGroup {
  title: string;
  cells: ReferenceCell[];
}

/** A worked example: one value split into the blocks it is read from. */
export interface ReferenceExample {
  label: string;
  reading: string;
  parts: { label: string; reading: string }[];
}

function cell(id: string, label: string, reading: string, regular?: string): ReferenceCell {
  return {
    id,
    label,
    reading,
    romaji: kanaToRomaji(reading) ?? "",
    ...(regular !== undefined && regular !== reading ? { regular } : {}),
  };
}

/** Place-value multiples: digit × unit, with the by-rule reading beside it. */
function placeRow(title: string, unit: number, unitKana: string): ReferenceGroup {
  return {
    title,
    cells: Array.from({ length: 9 }, (_, i) => {
      const d = i + 1;
      const value = d * unit;
      const regular = d === 1 ? unitKana : `${numberReading(d).jp}${unitKana}`;
      return cell(`num:${value}`, String(value), numberReading(value).jp, regular);
    }),
  };
}

/** Number blocks up to the configured range maximum. */
export function numberReference(max: number): ReferenceGroup[] {
  const groups: ReferenceGroup[] = [
    {
      title: "ONES",
      cells: Array.from({ length: 9 }, (_, i) =>
        cell(`num:${i + 1}`, String(i + 1), numberReading(i + 1).jp),
      ),
    },
  ];
  if (max >= 10) groups.push(placeRow("TENS", 10, "じゅう"));
  if (max >= 100) groups.push(placeRow("HUNDREDS", 100, "ひゃく"));
  if (max >= 1000) groups.push(placeRow("THOUSANDS", 1000, "せん"));
  if (max >= 10_000) {
    groups.push({
      title: "MAN (10,000)",
      cells: [10_000, 100_000].map((v) => cell(`num:${v}`, String(v), numberReading(v).jp)),
    });
  }
  return groups;
}

/** n split by place value; the parts concatenate to numberReading(n). */
export function numberExample(n: number): ReferenceExample {
  const values = [
    Math.floor(n / 10_000) * 10_000,
    Math.floor((n % 10_000) / 1000) * 1000,
    Math.floor((n % 1000) / 100) * 100,
    Math.floor((n % 100) / 10) * 10,
    n % 10,
  ].filter((v) => v > 0);
  return {
    label: n.toLocaleString("en-US"),
    reading: numberReading(n).jp,
    parts: values.map((v) => ({ label: v.toLocaleString("en-US"), reading: numberReading(v).jp })),
  };
}

export function dateReference(mode: "weekdays" | "full"): ReferenceGroup[] {
  if (mode === "weekdays") {
    return [
      {
        title: "WEEKDAYS",
        cells: WEEKDAYS.map((w) => ({
          ...cell(`date:weekday:${w.jp}`, w.jp, w.kana),
          romaji: w.romaji,
          meaning: w.en,
        })),
      },
    ];
  }
  return [
    {
      title: "MONTHS",
      cells: Array.from({ length: 12 }, (_, i) =>
        cell(
          `date:month:${i + 1}`,
          `${i + 1}月`,
          monthReading(i + 1),
          `${numberReading(i + 1).jp}がつ`,
        ),
      ),
    },
    {
      title: "DAYS",
      cells: Array.from({ length: 31 }, (_, i) =>
        cell(
          `date:day:${i + 1}`,
          `${i + 1}日`,
          dayReading(i + 1),
          `${numberReading(i + 1).jp}にち`,
        ),
      ),
    },
  ];
}

export function dateExample(d: FullDate): ReferenceExample {
  return {
    label: `${d.year}年${d.month}月${d.day}日`,
    reading: d.japanese,
    parts: [
      { label: `${d.year}年`, reading: yearReading(d.year) },
      { label: `${d.month}月`, reading: monthReading(d.month) },
      { label: `${d.day}日`, reading: dayReading(d.day) },
    ],
  };
}
