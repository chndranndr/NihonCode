/**
 * Grammar practice (PRD 10.10, owner decision 2026-12-08): short sessions over
 * the gated JLPT grammar pool for the active level. One question at a time,
 * instant verdict with the source explanation, missed questions come back once
 * at the end. Three shapes come from src/domain/grammarPractice.ts: fill the
 * blank, arrange the ★ pieces, or pick the ★ piece. Only first-pass answers
 * are scored and recorded (attempt kind "grammar", itemId = question id).
 */

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SpeakerButton } from "../../components/SpeakerButton";
import { useLevel } from "../../components/level";
import { loadJlptGrammar } from "../../content/loaders";
import {
  buildPracticeSession,
  isCorrect,
  isMastered,
  practiceItems,
  type OrderItem,
  type PracticeItem,
} from "../../domain/grammarPractice";
import { isStrongScore, perfectDrillBonus, XP } from "../../domain/progress";
import {
  awardXp,
  masteryByItems,
  newSessionId,
  recordAttempt,
  recordSession,
  type ItemMastery,
} from "../../storage/progressRepo";

interface Turn {
  item: PracticeItem;
  /** Second pass over a missed question: shown, never scored. */
  retry: boolean;
}

interface Outcome {
  id: string;
  correct: boolean;
}

function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function masteredCount(items: PracticeItem[], mastery: Map<string, ItemMastery>): number {
  return items.filter((i) => isMastered(mastery.get(i.id))).length;
}

export function GrammarPracticePage() {
  const navigate = useNavigate();
  const { level } = useLevel();
  const [loaded, setLoaded] = useState<{ level: string; items: PracticeItem[] } | null>(null);
  // A level switch reads as loading until that level's pool lands.
  const items = loaded?.level === level ? loaded.items : null;
  const [mastery, setMastery] = useState<Map<string, ItemMastery>>(new Map());
  const [queue, setQueue] = useState<Turn[] | null>(null);
  const [summary, setSummary] = useState<{
    correct: number;
    total: number;
    xp: number;
    masteredBefore: number;
    masteredAfter: number;
  } | null>(null);
  const sessionIdRef = useRef("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const pool = await loadJlptGrammar(level);
      const pooled = practiceItems(pool.items.flatMap((s) => s.questions));
      const m = await masteryByItems(pooled.map((i) => i.id));
      if (cancelled) return;
      setLoaded({ level, items: pooled });
      setMastery(m);
    })();
    return () => {
      cancelled = true;
    };
  }, [level]);

  function start(): void {
    if (!items) return;
    sessionIdRef.current = newSessionId("grammar-practice");
    setQueue(buildPracticeSession(items, mastery).map((item) => ({ item, retry: false })));
    setSummary(null);
  }

  async function finish(outcomes: Outcome[]): Promise<void> {
    if (!items) return;
    const correct = outcomes.filter((o) => o.correct).length;
    const total = outcomes.length;
    const inserted = await recordSession(sessionIdRef.current, "grammar", correct, total);
    let xp = 0;
    if (inserted) {
      for (const o of outcomes) await recordAttempt(o.id, "grammar", o.correct);
      xp = correct * XP.drillCorrect + perfectDrillBonus(correct, total);
      awardXp(xp);
    }
    const before = masteredCount(items, mastery);
    const updated = await masteryByItems(items.map((i) => i.id));
    setMastery(updated);
    setSummary({
      correct,
      total,
      xp,
      masteredBefore: before,
      masteredAfter: masteredCount(items, updated),
    });
    setQueue(null);
  }

  const label = level.toUpperCase();

  if (summary) {
    const pct = summary.total === 0 ? 0 : Math.round((summary.correct / summary.total) * 100);
    return (
      <div className="results" data-testid="summary">
        <div className="page-head">
          <div>
            <h1>Practice complete.</h1>
            <p className="description">{`Grammar ${label}`}</p>
          </div>
        </div>
        <div className="result-head">
          <div className={`result-score${isStrongScore(pct) ? " strong" : ""}`}>
            <span data-testid="summary-score">{pct}%</span>
            <small>first-try accuracy</small>
          </div>
          <div className="result-metrics">
            <div>
              <strong>
                {summary.correct} / {summary.total}
              </strong>
              <span>correct first try</span>
            </div>
            <div>
              <strong data-testid="summary-mastered">
                {summary.masteredAfter} / {items?.length ?? 0}
              </strong>
              <span>
                {summary.masteredAfter > summary.masteredBefore
                  ? `mastered (+${summary.masteredAfter - summary.masteredBefore})`
                  : "mastered"}
              </span>
            </div>
            <div>
              <strong data-testid="summary-xp">+{summary.xp}</strong>
              <span>XP earned</span>
            </div>
          </div>
        </div>
        <div className="summary-actions">
          <button type="button" className="primary" onClick={start}>
            NEXT SESSION
          </button>
          <button type="button" onClick={() => navigate("/learn")}>
            BACK TO LEARN
          </button>
        </div>
      </div>
    );
  }

  if (queue) {
    return (
      <PracticeSession
        title={`Grammar ${label}`}
        initial={queue}
        onFinish={(o) => void finish(o)}
        onAbort={() => setQueue(null)}
      />
    );
  }

  const mastered = items ? masteredCount(items, mastery) : 0;
  const seen = items ? items.filter((i) => (mastery.get(i.id)?.attempts ?? 0) > 0).length : 0;

  return (
    <div className="setup" data-testid="grammar-practice-setup">
      <Link className="back" to="/learn">
        ← Choose a practice
      </Link>
      <div className="page-head">
        <div>
          <h1>{`Grammar ${label} practice`}</h1>
          <p className="description">
            Ten JLPT-style questions: fill the blank and build sentences. Questions you miss come
            back first next time.
          </p>
        </div>
      </div>
      {items === null ? (
        <p className="micro-label" role="status">
          LOADING QUESTIONS…
        </p>
      ) : (
        <div className="toolbar">
          <div
            className="progress-track gp-mastery"
            role="progressbar"
            aria-label="questions mastered"
            aria-valuemin={0}
            aria-valuemax={items.length}
            aria-valuenow={mastered}
          >
            <div
              className="progress-fill"
              ref={(el) => {
                el?.style.setProperty(
                  "--fill",
                  `${items.length === 0 ? 0 : (mastered / items.length) * 100}%`,
                );
              }}
            />
          </div>
          <span className="muted" data-testid="practice-progress">
            {`${mastered} of ${items.length} mastered · ${seen} seen`}
          </span>
          <button type="button" className="primary" onClick={start} disabled={items.length === 0}>
            START
          </button>
        </div>
      )}
    </div>
  );
}

function PracticeSession({
  title,
  initial,
  onFinish,
  onAbort,
}: {
  title: string;
  initial: Turn[];
  onFinish(outcomes: Outcome[]): void;
  onAbort(): void;
}) {
  const [queue, setQueue] = useState(initial);
  const [index, setIndex] = useState(0);
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [placed, setPlaced] = useState<string[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [confirmAbort, setConfirmAbort] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  const bankRef = useRef<HTMLDivElement>(null);
  const checkRef = useRef<HTMLButtonElement>(null);

  const turn = queue[index];
  const item = turn.item;
  const bank = useBank(item, index);

  useEffect(() => {
    if (verdict !== null) nextRef.current?.focus();
    else firstRef.current?.focus();
  }, [index, verdict]);

  // A placed tile disables itself, which would drop focus to <body> and stop
  // the number keys; keep focus on the next free tile, then on CHECK.
  useEffect(() => {
    if (verdict !== null || placed.length === 0) return;
    const free = bankRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    (free ?? checkRef.current)?.focus();
  }, [placed, verdict]);

  function answer(response: string | string[]): void {
    if (verdict !== null) return;
    const correct = isCorrect(item, response);
    setVerdict(correct);
    if (typeof response === "string") setPicked(response);
    if (!turn.retry) {
      setOutcomes((prev) => [...prev, { id: item.id, correct }]);
      if (!correct) setQueue((prev) => [...prev, { item, retry: true }]);
    }
  }

  function next(): void {
    if (index + 1 >= queue.length) {
      onFinish(outcomes);
      return;
    }
    setIndex(index + 1);
    setVerdict(null);
    setPicked(null);
    setPlaced([]);
  }

  function place(piece: string): void {
    if (verdict !== null || placed.includes(piece)) return;
    setPlaced((prev) => [...prev, piece]);
  }

  function unplace(piece: string): void {
    if (verdict !== null) return;
    setPlaced((prev) => prev.filter((p) => p !== piece));
  }

  const choices = item.kind === "order" ? null : item.options;

  function onKey(event: ReactKeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      setConfirmAbort((open) => !open);
      return;
    }
    if (confirmAbort) return;
    if (event.key === "Enter") {
      if (event.target instanceof Element && event.target.closest("button")) return;
      event.preventDefault();
      if (verdict !== null) next();
      else if (item.kind === "order" && placed.length === item.pieces.length) answer(placed);
      return;
    }
    if (verdict !== null) return;
    const n = Number(event.key) - 1;
    if (Number.isInteger(n) && n >= 0) {
      if (choices && choices[n]) {
        event.preventDefault();
        answer(choices[n]);
      } else if (item.kind === "order" && bank[n]) {
        event.preventDefault();
        place(bank[n]);
      }
    }
    if (event.key === "Backspace" && item.kind === "order" && placed.length > 0) {
      event.preventDefault();
      setPlaced((prev) => prev.slice(0, -1));
    }
  }

  const position = Math.min(index + 1, queue.length);
  const retries = queue.length - initial.length;

  return (
    <div className="session" data-testid="grammar-session" onKeyDown={onKey}>
      <div className="session-rail">
        <div className="session-rail-status" role="status">
          <span className="micro-label">{title}</span>
          <span className="micro-label">
            {position}/{queue.length}
            {retries > 0 ? ` · ${retries} to retry` : ""}
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={queue.length}
          aria-valuenow={position}
          aria-label={`question ${position} of ${queue.length}`}
        >
          <div
            className="progress-fill"
            ref={(el) => {
              el?.style.setProperty("--fill", `${(position / queue.length) * 100}%`);
            }}
          />
        </div>
        <button
          type="button"
          className="session-exit"
          aria-keyshortcuts="Escape"
          onClick={() => setConfirmAbort(true)}
        >
          EXIT SESSION
        </button>
      </div>

      <div className="gp-question panel">
        <p className="micro-label">
          {turn.retry ? "TRY AGAIN · " : ""}
          {item.kind === "fill"
            ? "FILL THE BLANK"
            : item.kind === "order"
              ? "BUILD THE SENTENCE"
              : "WHICH PIECE GOES IN ★?"}
        </p>
        <Sentence item={item} placed={placed} verdict={verdict} onUnplace={unplace} />
      </div>

      {verdict === null ? (
        choices ? (
          <div className="choice-dock">
            <div className="drill-choices" role="group" aria-label="answer choices">
              {choices.map((choice, i) => (
                <button
                  key={choice}
                  ref={i === 0 ? firstRef : undefined}
                  type="button"
                  className="drill-choice"
                  lang="ja"
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => answer(choice)}
                >
                  <span className="choice-key" aria-hidden="true">
                    {i + 1}
                  </span>
                  {choice}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="choice-dock">
            <div ref={bankRef} className="gp-bank" role="group" aria-label="sentence pieces">
              {bank.map((piece, i) => (
                <button
                  key={piece}
                  ref={i === 0 ? firstRef : undefined}
                  type="button"
                  className="gp-tile"
                  lang="ja"
                  disabled={placed.includes(piece)}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => place(piece)}
                >
                  {piece}
                </button>
              ))}
            </div>
            <div className="gp-actions">
              <button type="button" onClick={() => setPlaced([])} disabled={placed.length === 0}>
                CLEAR
              </button>
              <button
                ref={checkRef}
                type="button"
                className="primary"
                disabled={item.kind !== "order" || placed.length !== item.pieces.length}
                onClick={() => answer(placed)}
              >
                CHECK
              </button>
            </div>
          </div>
        )
      ) : (
        <div className={`reveal panel ${verdict ? "ok" : "miss"}`} data-testid="reveal">
          <p className={`reveal-verdict ${verdict ? "ok" : "miss"}`}>
            {verdict ? "CORRECT" : "WRONG"}
          </p>
          {!verdict && picked !== null && (
            <p className="reveal-accepted" data-testid="reveal-picked">
              you chose: <span lang="ja">{picked}</span>
            </p>
          )}
          {!verdict && item.kind === "order" && (
            <p className="reveal-accepted" lang="ja">
              {item.order.join(" / ")}
            </p>
          )}
          {item.kind !== "order" && (
            <p className="reveal-meaning" lang="ja">
              answer: {item.answer}
            </p>
          )}
          {item.answeredSentence && (
            <div className="gp-answered">
              <p className="reveal-sentence" lang="ja">
                {item.answeredSentence}
              </p>
              <SpeakerButton text={item.answeredSentence} label="answered sentence" />
            </div>
          )}
          {item.explanation && (
            <p className="reveal-explanation" data-testid="explanation">
              {item.explanation}
            </p>
          )}
          <button ref={nextRef} type="button" className="primary" onClick={next}>
            {index + 1 >= queue.length ? "FINISH" : "NEXT"}
          </button>
        </div>
      )}

      {confirmAbort && (
        <div className="abort-confirm panel" role="alertdialog" aria-label="abort session">
          <p>Leave this practice? Nothing from this session is saved.</p>
          <button type="button" onClick={onAbort}>
            LEAVE
          </button>
          <button type="button" onClick={() => setConfirmAbort(false)}>
            RESUME
          </button>
        </div>
      )}
    </div>
  );
}

/** Pieces in a stable shuffled order per question (reshuffled per turn). */
function useBank(item: PracticeItem, turnIndex: number): string[] {
  const [bank, setBank] = useState<{ key: string; pieces: string[] }>({ key: "", pieces: [] });
  const key = `${turnIndex}:${item.id}`;
  if (item.kind !== "order") return [];
  if (bank.key !== key) {
    const pieces = shuffle((item as OrderItem).pieces);
    setBank({ key, pieces });
    return pieces;
  }
  return bank.pieces;
}

function Sentence({
  item,
  placed,
  verdict,
  onUnplace,
}: {
  item: PracticeItem;
  placed: string[];
  verdict: boolean | null;
  onUnplace(piece: string): void;
}) {
  if (item.kind === "fill") {
    const filled = verdict !== null;
    return (
      <p className="gp-sentence" lang="ja">
        {item.before}
        <span className={`gp-slot${filled ? (verdict ? " ok" : " miss") : ""}`}>
          {filled ? item.answer : "　　　"}
        </span>
        {item.after}
      </p>
    );
  }
  const slots = item.kind === "order" ? item.order.length : item.slotCount;
  const shown =
    item.kind === "order" ? (verdict === false ? item.order : placed) : ([] as string[]);
  return (
    <p className="gp-sentence" lang="ja">
      {item.before}
      {Array.from({ length: slots }, (_, i) => {
        const piece =
          item.kind === "star" && verdict !== null && i === item.starSlot ? item.answer : shown[i];
        const star = i === item.starSlot;
        const editable = item.kind === "order" && verdict === null && piece !== undefined;
        const cls = `gp-slot${star ? " star" : ""}${
          verdict === null ? "" : verdict ? " ok" : " miss"
        }`;
        return editable ? (
          <button
            key={i}
            type="button"
            className={`${cls} gp-slot-button`}
            aria-label={`remove ${piece}`}
            onClick={() => onUnplace(piece)}
          >
            {piece}
          </button>
        ) : (
          <span key={i} className={cls}>
            {piece ?? (star ? "★" : "　　")}
          </span>
        );
      })}
      {item.after}
    </p>
  );
}
