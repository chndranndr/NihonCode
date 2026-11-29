/**
 * Practice-setup pool matrix (PRD 10.6): the eligible items of the session
 * builder's pool as a character grid with an inspector, from the SAME items
 * array the builder slices. Search filters this view only. No on/kun'yomi
 * is invented for vocabulary: kanji split the recorded reading by script
 * (katakana = on'yomi), vocab shows the word reading. Numbers and dates have
 * no fixed pool, so they show a reading reference instead.
 */

import { useRef, useState, type KeyboardEvent } from "react";
import type { SessionItem } from "./DrillSession";
import { GRID_KEYS, gridStep } from "./gridStep";
import { scriptSplit } from "../domain/kanjiReadings";
import type { ReferenceExample, ReferenceGroup } from "../domain/readingReference";

/** Numbers/dates have no fixed pool: they show the blocks questions use. */
export interface PoolReference {
  groups: ReferenceGroup[];
  example?: ReferenceExample;
}

/**
 * Kana pool as a character grid (same cell grammar as the progress kanji
 * map), one block per script, in the order the items arrive (gojūon).
 */
function KanaMatrix({ items }: { items: SessionItem[] }) {
  const groups = ["hiragana", "katakana"]
    .map((table) => ({ table, cells: items.filter((i) => i.reveal.group === table) }))
    .filter((g) => g.cells.length > 0);
  return (
    <div className="pool-matrix" data-testid="pool-matrix">
      <div className="table-head">
        <div>
          <h2>Available items</h2>
          <p className="sample-note">{items.length} eligible items</p>
        </div>
      </div>
      {groups.map((g) => (
        <section key={g.table} className="kana-group" aria-label={g.table}>
          {groups.length > 1 && <p className="micro-label">{g.table.toUpperCase()}</p>}
          <ul className="kanji-map kana-map">
            {g.cells.map((i) => (
              <li key={i.id} className="kanji-cell kana-cell">
                <span lang="ja">{i.prompt}</span>
                <span className="cell-sub">{i.accepted[0]}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

interface Field {
  label: string;
  value: string;
  ja?: boolean;
}

interface InspectSpec {
  /** Word-width cells for multi-character prompts. */
  wide: boolean;
  /** What the cell and inspector headline show; defaults to the prompt. */
  label?: (i: SessionItem) => string;
  /** Small second line under the prompt (conjugation target form). */
  sub?: (i: SessionItem) => string;
  fields: (i: SessionItem) => Field[];
  empty: string;
}

const INSPECT: Record<string, InspectSpec> = {
  kanji: {
    wide: false,
    fields: (i) => {
      const { on, kun } = scriptSplit(i.reveal.scripts[1] ?? "");
      return [
        { label: "ON'YOMI", value: on || "None", ja: true },
        { label: "KUN'YOMI", value: kun || "None", ja: true },
        { label: "MEANING", value: i.reveal.meaning },
      ];
    },
    empty: "Select a kanji to see its readings and meaning.",
  },
  vocab: {
    wide: true,
    // No on/kun'yomi for words: those belong to individual kanji.
    fields: (i) => [
      { label: "READING", value: i.reveal.scripts[1] ?? "", ja: true },
      { label: "ROMAJI", value: i.accepted[0] ?? "" },
      { label: "MEANING", value: i.reveal.meaning },
    ],
    empty: "Select a word to see its reading and meaning.",
  },
  conjugation: {
    wide: true,
    // Cells show the conjugated result; the base word moves to the inspector.
    label: (i) => i.reveal.scripts[0] ?? i.prompt,
    sub: (i) => formOf(i),
    fields: (i) => [
      { label: "BASE WORD", value: i.prompt, ja: true },
      { label: "TARGET FORM", value: formOf(i) },
      { label: "ROMAJI", value: i.reveal.romaji ?? i.accepted[0] ?? "" },
      { label: "MEANING", value: i.reveal.meaning },
    ],
    empty: "Select a word to see its conjugated form.",
  },
};

function formOf(i: SessionItem): string {
  return i.subprompt?.split("·")[0]?.trim() ?? "";
}

function countOf(n: number, one = "item", many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Pool as a cell grid (the progress kanji-map grammar) behind a disclosure:
 * setup leads with START, and the pool opens on demand. The grid is one tab
 * stop; arrow keys move between cells and the inspector follows.
 */
function InspectMatrix({ spec, items }: { spec: InspectSpec; items: SessionItem[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);
  const selected = items.find((i) => i.id === selectedId) ?? null;
  // A sub line that is the same on every cell says nothing; show it only
  // when it tells cells apart (several conjugation forms selected).
  const labelOf = spec.label ?? ((i: SessionItem) => i.prompt);
  const sub = spec.sub && new Set(items.map(spec.sub)).size > 1 ? spec.sub : undefined;
  const q = query.trim().toLowerCase();
  const visible = q
    ? items.filter((i) =>
        [labelOf(i), ...spec.fields(i).map((f) => f.value)].join(" ").toLowerCase().includes(q),
      )
    : items;
  // The one tabbable cell: the selection when it is in view, else the first.
  const tabId = visible.some((i) => i.id === selectedId) ? selectedId : visible[0]?.id;

  function onGridKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (!GRID_KEYS.has(e.key) || !gridRef.current) return;
    const cells = Array.from(gridRef.current.querySelectorAll<HTMLButtonElement>(".kanji-cell"));
    const index = cells.indexOf(e.target as HTMLButtonElement);
    if (index < 0) return;
    e.preventDefault();
    const top = cells[0]?.offsetTop;
    const firstWrap = cells.findIndex((c) => c.offsetTop !== top);
    const next = gridStep(e.key, index, cells.length, firstWrap < 0 ? cells.length : firstWrap);
    const item = visible[next];
    if (!item) return;
    setSelectedId(item.id);
    cells[next]?.focus();
  }

  return (
    <details className="pool-matrix" data-testid="pool-matrix">
      <summary>Browse {countOf(items.length)}</summary>
      <div className="pool-tools">
        <input
          type="search"
          aria-label="Search items"
          placeholder="Search items, readings or meanings…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className="sample-note" role="status">
          {q ? countOf(visible.length, "match", "matches") : ""}
        </p>
      </div>
      <div className="pool-inspect">
        <div
          ref={gridRef}
          role="group"
          aria-label="items, arrow keys to move"
          className={`kanji-map pool-inspect-map${spec.wide ? " wide" : ""}`}
          onKeyDown={onGridKey}
        >
          {visible.map((i) => (
            <button
              key={i.id}
              type="button"
              className="kanji-cell"
              aria-pressed={i.id === selectedId}
              tabIndex={i.id === tabId ? 0 : -1}
              onClick={() => setSelectedId(i.id)}
            >
              <span lang="ja">{labelOf(i)}</span>
              {sub && <span className="cell-sub">{sub(i)}</span>}
            </button>
          ))}
          {visible.length === 0 && (
            <p className="empty-teach">No matching items. Try another reading or meaning.</p>
          )}
        </div>
        <div className="inspector panel" aria-live="polite" data-testid="inspector">
          {selected ? (
            <>
              <p className="inspector-char" lang="ja">
                {labelOf(selected)}
              </p>
              {spec.fields(selected).map((f) =>
                f.label === "MEANING" ? (
                  <p key={f.label}>{f.value}</p>
                ) : (
                  <p key={f.label} className="micro-label">
                    {f.label} {f.ja ? <span lang="ja">{f.value}</span> : f.value}
                  </p>
                ),
              )}
            </>
          ) : (
            <p className="empty-teach">{spec.empty}</p>
          )}
        </div>
      </div>
    </details>
  );
}

/**
 * Fixed columns so a group fills whole rows: digits 1-9 in one row, months
 * as 2x6, weekdays and days as calendar weeks where the width allows.
 */
function columnsFor(count: number): string {
  if (count === 12) return "6";
  if (count === 31) return "days";
  if (count === 7) return "7";
  return "9";
}

/**
 * Reading reference for generated drills: grouped building blocks with the
 * reading under each, irregular readings marked, and one worked example.
 */
function ReferenceMatrix({ reference }: { reference: PoolReference }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { groups, example } = reference;
  const cells = groups.flatMap((g) => g.cells);
  const selected = cells.find((c) => c.id === selectedId) ?? null;
  return (
    <div className="pool-matrix" data-testid="pool-matrix">
      <div className="table-head">
        <h2>Reading reference</h2>
      </div>
      <div className="pool-inspect stacked">
        <div className="reference-groups">
          {groups.map((g) => (
            <section key={g.title} className="kana-group" aria-label={g.title.toLowerCase()}>
              {groups.length > 1 && <p className="micro-label">{g.title}</p>}
              <div className={`kanji-map reference-map cols-${columnsFor(g.cells.length)}`}>
                {g.cells.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`kanji-cell${c.regular ? " irregular" : ""}`}
                    aria-pressed={c.id === selectedId}
                    onClick={() => setSelectedId(c.id)}
                  >
                    <span lang="ja">{c.label}</span>
                    <span className="cell-sub" lang="ja">
                      {c.reading}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="inspector panel" aria-live="polite" data-testid="inspector">
          {selected ? (
            <>
              <p className="inspector-char" lang="ja">
                {selected.label}
              </p>
              <p className="micro-label">
                READING <span lang="ja">{selected.reading}</span>
              </p>
              <p className="micro-label">ROMAJI {selected.romaji}</p>
              {selected.regular && (
                <p className="micro-label irregular-note">
                  IRREGULAR · NOT <span lang="ja">{selected.regular}</span>
                </p>
              )}
              {selected.meaning && <p>{selected.meaning}</p>}
            </>
          ) : (
            <p className="empty-teach">Select a cell to see its reading.</p>
          )}
        </div>
      </div>
      {cells.some((c) => c.regular) && (
        <p className="map-legend">
          <span className="irregular">IRREGULAR READING</span>
        </p>
      )}
      {example && (
        <section className="reference-example" aria-label="example" data-testid="reference-example">
          <p className="micro-label">EXAMPLE</p>
          <p className="reference-example-head">
            <span lang="ja">{example.label}</span>
            <span lang="ja">{example.reading}</span>
          </p>
          <ol className="reference-parts">
            {example.parts.map((p) => (
              <li key={p.label} className="kanji-cell">
                <span lang="ja">{p.label}</span>
                <span className="cell-sub" lang="ja">
                  {p.reading}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

export function PoolMatrix({
  mode,
  items,
  reference,
}: {
  mode: string;
  items: SessionItem[];
  reference?: PoolReference;
}) {
  if (reference) return <ReferenceMatrix reference={reference} />;
  if (mode === "kana") return <KanaMatrix items={items} />;
  const spec = INSPECT[mode];
  return spec ? <InspectMatrix spec={spec} items={items} /> : null;
}
