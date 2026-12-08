/**
 * Shared drill session engine (docs/decisions.md): one item at a
 * time, typed input (or numbered choices for meaning items: keys 1..n pick),
 * Enter submits, Enter advances, Esc aborts with confirm,
 * reveal flip teaches every script/meaning/speaker and, on a miss, every
 * accepted reading plus group/category. Consumed by features/drills and
 * features/review (features must not import across each other, so the engine
 * lives in components/).
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { grade } from "../domain/grading";
import { CORRECT_RATINGS, type AppRating } from "../domain/scheduling";
import { SpeakerButton } from "./SpeakerButton";

export interface SessionItem {
  id: string;
  /** The prompt shown on the plate. */
  prompt: string;
  /** Accepted answers (normalized comparison in domain/grading). */
  accepted: string[];
  /**
   * What to type, shown beside the Answer label for the whole session
   * ("reading in kana or romaji"). Must describe exactly what `accepted`
   * holds: the grader does not transliterate.
   */
  ask: string;
  /** A format sample for answers whose shape is not obvious (full dates). */
  example?: string;
  /** What the reveal teaches. */
  reveal: {
    scripts: string[];
    meaning: string;
    group: string;
    /** Romaji rendering shown in the result view (PRD 10.9). */
    romaji?: string;
  };
  speakText: string;
  /** Context line under the prompt (e.g. the conjugation target form). */
  subprompt?: string;
  /** Hint the learner can reveal on demand (PRD 10.9 word-type hint). */
  hint?: string;
  /**
   * Multiple choice instead of typing (PRD 10.5 meaning drill). Exactly one
   * choice grades against `accepted`; keys 1..n pick a choice.
   */
  choices?: string[];
}

export interface SessionResult {
  total: number;
  correct: number;
  misses: SessionItem[];
  /** rating is set only when the session asks the learner to rate correct answers. */
  records: Array<{ id: string; correct: boolean; rating?: AppRating }>;
  /** Per-item outcomes in question order, for the results review table. */
  answers: Array<{
    id: string;
    prompt: string;
    submitted: string;
    correct: boolean;
    accepted: string[];
  }>;
}

interface Props {
  title: string;
  items: SessionItem[];
  onFinish(result: SessionResult): void;
  onAbort(): void;
  /** SRS review: a correct answer is followed by a Hard / Good / Easy choice. */
  rateCorrect?: boolean;
}

interface Answered {
  item: SessionItem;
  submitted: string;
  correct: boolean;
  rating?: AppRating;
}

const RATING_KEYS: Record<string, AppRating> = { "1": "hard", "2": "good", "3": "easy" };

export function DrillSession({ title, items, onFinish, onAbort, rateCorrect = false }: Props) {
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState("");
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [confirmAbort, setConfirmAbort] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [results, setResults] = useState<Answered[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const firstChoiceRef = useRef<HTMLButtonElement>(null);
  const advanceRef = useRef<HTMLButtonElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);

  const item = items[index];

  useEffect(() => {
    if (confirmAbort) return;
    if (answered) advanceRef.current?.focus();
    else (inputRef.current ?? firstChoiceRef.current)?.focus();
  }, [index, answered, confirmAbort]);

  useEffect(() => {
    if (confirmAbort) resumeRef.current?.focus();
  }, [confirmAbort]);

  const progress = useMemo(
    () => ({ position: index + 1, total: items.length }),
    [index, items.length],
  );

  if (items.length === 0) {
    return (
      <div className="session" data-testid="session-empty">
        <p className="micro-label">NO ITEMS IN THIS POOL</p>
        <button type="button" onClick={onAbort}>
          BACK
        </button>
      </div>
    );
  }

  function submit(submitted: string = input) {
    if (answered) return;
    const correct = grade({ submitted, accepted: item.accepted });
    const record: Answered = { item, submitted, correct };
    setAnswered(record);
    setResults((prev) => [...prev, record]);
  }

  function advance(final: Answered[] = results) {
    if (index + 1 >= items.length) {
      const misses = final.filter((r) => !r.correct).map((r) => r.item);
      const correct = final.filter((r) => r.correct).length;
      const records = final.map((r) => ({ id: r.item.id, correct: r.correct, rating: r.rating }));
      const answers = final.map((r) => ({
        id: r.item.id,
        prompt: r.item.prompt,
        submitted: r.submitted,
        correct: r.correct,
        accepted: r.item.accepted,
      }));
      onFinish({ total: final.length, correct, misses, records, answers });
      return;
    }
    setIndex(index + 1);
    setInput("");
    setAnswered(null);
    setHintShown(false);
  }

  const needsRating = rateCorrect && answered?.correct === true;

  function rate(rating: AppRating) {
    const updated = results.map((r, i) => (i === results.length - 1 ? { ...r, rating } : r));
    setResults(updated);
    advance(updated);
  }

  function onKey(event: ReactKeyboardEvent) {
    if (needsRating && RATING_KEYS[event.key]) {
      event.preventDefault();
      rate(RATING_KEYS[event.key]);
      return;
    }
    const choiceIndex = Number(event.key) - 1;
    if (!answered && item.choices && Number.isInteger(choiceIndex) && item.choices[choiceIndex]) {
      event.preventDefault();
      submit(item.choices[choiceIndex]);
      return;
    }
    if (event.key === "Enter") {
      if (event.target instanceof Element && event.target.closest("button")) return;
      event.preventDefault();
      if (answered) advance();
      else if (!item.choices) submit();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setConfirmAbort((open) => !open);
    }
  }

  return (
    <div className="session" data-testid="session" onKeyDown={onKey}>
      <div className="session-rail">
        <div className="session-rail-status" role="status">
          <span className="micro-label">{title}</span>
          <span className="micro-label">
            {progress.position}/{progress.total}
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.position}
          aria-label={`question ${progress.position} of ${progress.total}`}
        >
          <div
            className="progress-fill"
            ref={(el) => {
              el?.style.setProperty("--fill", `${(progress.position / progress.total) * 100}%`);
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

      <div className="prompt-plate panel">
        <p className="prompt-text" lang="ja">
          {item.prompt}
        </p>
        {item.subprompt && <p className="prompt-sub">{item.subprompt}</p>}
        <SpeakerButton text={item.speakText} label="prompt" />
      </div>

      {answered ? (
        <div className={`reveal panel ${answered.correct ? "ok" : "miss"}`} data-testid="reveal">
          <p className={`reveal-verdict ${answered.correct ? "ok" : "miss"}`}>
            {answered.correct ? "CORRECT" : "WRONG"}
          </p>
          <ul className="reveal-scripts">
            {item.reveal.scripts.map((s) => (
              <li key={s} lang="ja">
                {s}
              </li>
            ))}
          </ul>
          {item.reveal.romaji && <p className="reveal-romaji">{item.reveal.romaji}</p>}
          <p className="reveal-meaning">{item.reveal.meaning}</p>
          <p className="micro-label">{item.reveal.group}</p>
          {!answered.correct && (
            <>
              <p className="reveal-accepted" data-testid="reveal-typed">
                {answered.submitted.trim() ? (
                  <>
                    {item.choices ? "you chose" : "you typed"}:{" "}
                    <span lang={item.choices ? undefined : "ja"}>{answered.submitted.trim()}</span>
                  </>
                ) : (
                  "no answer typed"
                )}
              </p>
              {!item.choices && (
                <p className="reveal-accepted">accepted: {item.accepted.join(" / ")}</p>
              )}
            </>
          )}
          {needsRating ? (
            <div className="rating-row" role="group" aria-label="rate recall">
              {CORRECT_RATINGS.map((r, i) => (
                <button
                  key={r}
                  ref={r === "good" ? advanceRef : undefined}
                  type="button"
                  className={r === "good" ? "primary" : undefined}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => rate(r)}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
          ) : (
            <button ref={advanceRef} type="button" className="primary" onClick={() => advance()}>
              {index + 1 >= items.length ? "FINISH" : "NEXT"}
            </button>
          )}
        </div>
      ) : item.choices ? (
        <div className="choice-dock">
          <p className="answer-label">
            <span>Answer</span>
            <span id="drill-answer-ask" className="answer-ask" data-testid="answer-ask">
              {item.ask}
            </span>
          </p>
          <div
            className="drill-choices"
            role="group"
            aria-label="answer choices"
            aria-describedby="drill-answer-ask"
          >
            {item.choices.map((choice, i) => (
              <button
                key={choice}
                ref={i === 0 ? firstChoiceRef : undefined}
                type="button"
                className="drill-choice"
                aria-keyshortcuts={String(i + 1)}
                onClick={() => submit(choice)}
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
        <div className="input-dock">
          <p className="answer-label">
            <label htmlFor="drill-answer">Answer</label>
            <span id="drill-answer-ask" className="answer-ask" data-testid="answer-ask">
              {item.ask}
            </span>
          </p>
          <input
            id="drill-answer"
            aria-describedby="drill-answer-ask"
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={item.example ? `e.g. ${item.example}` : "Enter to submit"}
            autoComplete="off"
          />
          <button type="button" className="primary" onClick={() => submit()}>
            SUBMIT
          </button>
          {item.hint && (
            <button type="button" className="hint-toggle" onClick={() => setHintShown(true)}>
              HINT
            </button>
          )}
          {item.hint && hintShown && <p className="hint-line">{item.hint}</p>}
        </div>
      )}

      {confirmAbort && (
        <div className="abort-confirm panel" role="alertdialog" aria-label="abort session">
          <p>Abort this session? No XP is awarded for an aborted run.</p>
          <button type="button" onClick={onAbort}>
            ABORT
          </button>
          <button ref={resumeRef} type="button" onClick={() => setConfirmAbort(false)}>
            RESUME
          </button>
        </div>
      )}
    </div>
  );
}
