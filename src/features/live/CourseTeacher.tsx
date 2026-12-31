import { ActivityLoading, GuidedLoadingLabel } from "../practice/ActivityLoading";
import { lazy, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Mic, Pause, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import type { Lesson } from "../../types";
import type { CourseOptions } from "../../../shared/contracts/course";
import type { LessonAction, TeachingStep } from "../../../shared/contracts/lessonFlow";
import type { LiveRequest } from "../../../shared/contracts/live";
import { parseLiveCommand } from "../../../shared/contracts/liveCommands";
import { ConversationAudio } from "../../ui/WorkspaceSound";
import { useLiveSession } from "./useLiveSession";
import { useLiveVoice } from "./useLiveVoice";
import { LiveBoard } from "./LiveBoard";
import { LiveNotebook } from "./LiveNotebook";
import { LivePresence, TeacherWords } from "./LivePresence";
import { LessonMarkdown } from "../study/Markdown";
import { Sandbox } from "../practice/Sandbox";
import { LiveSources } from "./LiveSources";
import "./live.css";
import "./lessonStudio.css";
import "./courseTeacher.css";

const Editor = lazy(() => import("../study/CodeEditor"));
const ignoreEdit = () => {};
export type CourseTeacherRequest =
  | { lessonId:string; section:"practice"|"read" }
  | { lessonId:string; excerpt:string }
  | { lessonId: string; text: string }
  | { lessonId: string; boardId: string }
  | { lessonId: string; savedItemId: string; heading: string };
type Props = {
  lesson: Lesson;
  options: CourseOptions;
  target: HTMLElement | null;
  notes: HTMLElement | null;
  language: "en" | "fa";
  audio: boolean;
  covered: boolean;
  speakerReady: (value: boolean) => void;
  onVoice: () => void;
  advanceLabel: string;
  preparingNext: boolean;
  onComplete: () => Promise<void>;
  onAdvance: (skipped: boolean) => Promise<void>;
  onMap: () => void;
  request?: CourseTeacherRequest;
  consumed: () => void;
  history?: ReactNode;
  interactions?: ReactNode[];
};

function Mark({ text, focus }: { text: string; focus?: string }) {
  const at = focus ? text.indexOf(focus) : -1;
  return at < 0 || !focus ? (
    <>{text}</>
  ) : (
    <>
      {text.slice(0, at)}
      <mark>{focus}</mark>
      {text.slice(at + focus.length)}
    </>
  );
}
function Show({ block, lesson }: { block: TeachingStep; lesson: Lesson }) {
  const item = block.show;
  if (!item) return null;
  if (item.kind === "drawing")
    return (
      <figure className="guided-drawing">
        <svg viewBox="0 0 320 200" role="img" aria-label={item.description}>
          {item.lines.map((line, i) => (
            <line
              key={i}
              x1={line.from[0] * 3.2}
              y1={line.from[1] * 2}
              x2={line.to[0] * 3.2}
              y2={line.to[1] * 2}
              stroke={line.focus ? "var(--primary)" : "currentColor"}
              strokeWidth={line.focus ? 3 : 1.5}
            />
          ))}
          {item.points?.map(({ at, label }, i) => (
            <g key={i}>
              <circle cx={at[0] * 3.2} cy={at[1] * 2} r="3" fill="var(--primary)" />
              <text
                x={at[0] * 3.2}
                y={at[1] > 10 ? at[1] * 2 - 6 : at[1] * 2 + 15}
                textAnchor={at[0] < 20 ? "start" : at[0] > 80 ? "end" : "middle"}
              >
                {label}
              </text>
            </g>
          ))}
        </svg>
        <figcaption>{item.description}</figcaption>
      </figure>
    );
  if (item.kind === "formula") return <LessonMarkdown body={"$$\n" + item.tex + "\n$$"} direction="ltr" />;
  if (item.kind === "figure") {
    const figure = lesson.activities[item.index];
    if (
      !figure ||
      (item.activityId && item.activityId !== figure.id) ||
      (item.version && block.lessonVersion && block.lessonVersion !== lesson.version)
    )
      return <p>Saved figure has been revised.</p>;
    return (
      <Sandbox
        activity={figure}
        activityId={lesson.id + "/demo/" + block.id + "/" + (figure.id ?? item.index)}
        embedded
        onAnswer={() => {}}
        onSpeak={() => {}}
        onCoach={async () => {
          throw new Error("Ask the lesson teacher about this example.");
        }}
      />
    );
  }
  if (item.kind === "code")
    return (
      <div dir="ltr">
        <Suspense fallback={<pre>{item.code}</pre>}>
          <Editor
            readOnly
            label="Worked example"
            toolbar={null}
            value={item.code}
            starter={item.code}
            language={item.language}
            focusText={item.focus}
            onChange={ignoreEdit}
          />
        </Suspense>
      </div>
    );
  if (item.kind === "table")
    return (
      <div className="guided-table">
        <table>
          <thead>
            <tr>
              {item.columns.map((c, i) => (
                <th key={i} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {item.rows.map((row, i) => (
              <tr key={i}>
                {row.map((c, j) => (
                  <td key={j}>
                    <Mark text={c} focus={item.focus} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return (
    <blockquote dir="auto">
      <Mark text={item.text} focus={item.focus} />
    </blockquote>
  );
}

export default function CourseTeacher({
  lesson,
  options,
  target,
  notes,
  language,
  audio,
  covered,
  speakerReady,
  advanceLabel, preparingNext, onComplete, onAdvance,
  onMap,
  onVoice,
  request,
  consumed,
  history, interactions,
}: Props) {
  const t = (en: string, fa: string) => (language === "fa" ? fa : en);
  const talk = useRef<(text: string | null) => void>(() => {});
  const studio = useLiveSession(
    {
      courseId: lesson.courseId,
      lessonId: lesson.id,
      goal: (lesson.objective || lesson.title).slice(0, 3500),
      resumeLesson: true,
    },
    options,
    (text) => talk.current(text),
  );
  const { session: s, status, edit, reply, error } = studio;
  const flow = s?.flow;
  const practice = flow?.phase === "practice";
  const current = flow?.steps.at(-1);
  const pending = !!current?.question && !current.response;
  const busy = status === "thinking";
  const disconnected = status === "offline" || status === "conflict";
  const [advancing, setAdvancing] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [active, setActive] = useState<LessonAction>();
  const [attached, setAttached] = useState<{ id: string; heading: string }>();
  const started = useRef(false);
  const leaving = useRef(false);
  const valid = useRef(true);
  useEffect(() => {
    valid.current = true;
    return () => {
      valid.current = false;
    };
  }, []);
  const locked = busy || disconnected || advancing;
  const outcome = flow?.outcome;
  const solved = outcome === "independent" || outcome === "assisted";
  const voice = useLiveVoice({
    active: !covered && !disconnected && !dictating && language === "en",
    languagePractice: true,
    onSpeechStart: () => {
      onVoice();
      if (busy) studio.interrupt();
    },
    onTranscript: (text) => void respond(text, true),
  });
  const setConversation = useContext(ConversationAudio);
  useEffect(() => {
    speakerReady(voice.canSpeak);
  }, [speakerReady, voice.canSpeak]);
  useEffect(() => {
    setConversation(voice.listening || voice.speaking || voice.waitingForSpeech);
    return () => setConversation(false);
  }, [setConversation, voice.listening, voice.speaking, voice.waitingForSpeech]);
  useLayoutEffect(() => {
    talk.current = (text) => {
      if (!text) voice.interrupt();
      else if (audio) voice.speak(text);
    };
  });
  useEffect(() => {
    if (!audio) voice.interrupt();
  }, [audio, voice.interrupt]);

  async function act(
    action: LessonAction,
    message: string,
    spoken = false,
    context: Pick<LiveRequest, "savedItemId"> = {},
  ) {
    if (disconnected || leaving.current) return;
    if (action === "read" && !current) started.current = false;
    setActive(action);
    return studio.send(
      message,
      action === "check" || action === "predict"
        ? "answer"
        : action === "replace" || action === "practice"
          ? "practice"
          : "ask",
      spoken,
      undefined,
      { lessonAction: action, ...context },
    );
  }
  const [previewIndex,setPreviewIndex] = useState<number | null>(null);
  const availableInteractions = lesson.activities.flatMap((activity,index) =>
    activity.validation?.state === "verified" ? [{index,title:activity.title}] : []);
  const [sourceExcerpt, setSourceExcerpt] = useState("");
  const replayed = useRef<CourseTeacherRequest>(undefined);
  useEffect(() => {
    if (!s || disconnected || !request || request.lessonId !== lesson.id || replayed.current === request) return;
    replayed.current = request;
    consumed();
    if ("section" in request) {
      if (request.section === "practice" || practice) {
        started.current = true;
        void act(request.section, request.section === "practice" ? "Start practice" : "Read this lesson");
      }
      return;
    }
    if ("excerpt" in request) { setSourceExcerpt(request.excerpt); return; }
    if ("boardId" in request) {
      started.current = true;
      void studio.back(1, request.boardId, true);
      return;
    }
    if ("savedItemId" in request) {
      setAttached({ id: request.savedItemId, heading: request.heading });
      return;
    }
    started.current = true;
    void act("aside", request.text);
  }, [s?.id, request, disconnected]);
  useEffect(() => {
    if (!s || current || started.current || disconnected || request || busy || attached || flow?.aside || practice)
      return;
    started.current = true;
    void act("start", "Teach me the first step.");
  }, [s?.id, current, disconnected, request, busy, attached, flow?.aside, practice]);
  const openingPractice = busy && (active === "practice" || active === "replace");
  useLayoutEffect(() => {
    const pane = target?.closest<HTMLElement>("#lesson-pane");
    if (!pane || !s) return;
    if (openingPractice) { pane.scrollTop = 0; return; }
    const top = studio.getCurrent()?.scroll ?? 0;
    pane.scrollTop = top;
    let restoring = pane.scrollTop + 1 < top;
    const observer = new ResizeObserver(() => {
      if (restoring) {
        pane.scrollTop = top;
        restoring = pane.scrollTop + 1 < top;
      }
    });
    observer.observe(target!);
    const manual = () => {
      restoring = false;
    };
    const moved = () => {
      if (!restoring && pane.scrollTop !== studio.getCurrent()?.scroll) edit({ scroll: pane.scrollTop });
    };
    pane.addEventListener("wheel", manual, { passive: true });
    pane.addEventListener("touchstart", manual, { passive: true });
    pane.addEventListener("keydown", manual);
    pane.addEventListener("scroll", moved, { passive: true });
    return () => {
      observer.disconnect();
      pane.removeEventListener("scroll", moved);
      pane.removeEventListener("wheel", manual);
      pane.removeEventListener("touchstart", manual);
      pane.removeEventListener("keydown", manual);
    };
  }, [target, s?.id, practice, s?.boardId, openingPractice]);
  async function advance(skip: boolean) {
    if (leaving.current || busy || disconnected) return;
    if (skip && outcome !== "skipped") {
      await act("skip", "Skip this exercise.");
      return;
    }
    leaving.current = true;
    setAdvancing(true);
    try {
      await studio.flush();
      const savedOutcome = studio.getCurrent()?.flow?.outcome;
      if (valid.current && (skip ? savedOutcome === "skipped" : savedOutcome === "independent" || savedOutcome === "assisted")) {
        if (!skip && !lesson.completed) await onComplete();
        else await onAdvance(skip);
      }
    } catch (reason) {
      if (valid.current) studio.setError((reason as Error).message);
    } finally {
      leaving.current = false;
      if (valid.current) setAdvancing(false);
    }
  }
  async function respond(raw: string, spoken = false) {
    const text = raw.trim();
    if (!text || !s || disconnected) return;
    const cmd = parseLiveCommand(text)?.kind;
    if (attached) {
      const id = attached.id;
      setAttached(undefined);
      return act("aside", text, spoken, { savedItemId: id });
    }
    if (cmd === "pause") return studio.interrupt();
    if (cmd === "resume") return studio.resume();
    if (cmd === "replay") {
      if (audio) voice.speak(flow?.aside || flow?.feedback || current?.text || s.prompt);
      return;
    }
    if (cmd === "plan") return onMap();
    if (cmd === "back" || cmd === "return-root" || cmd === "return-course")
      return act(flow?.aside ? "return" : practice ? "read" : "return", text, spoken);
    if (cmd === "advance" && (!pending || practice)) {
      if (practice && solved) return advance(false);
      if (!practice) return act(current?.ready ? "practice" : "next", text, spoken);
    }
    if (/^(?:please )?skip(?: this| the)? (?:exercise|practice|task)[.!]?$/i.test(text) && practice)
      return advance(true);
    if (/\b(?:full (?:answer|solution)|show me the (?:answer|solution))\b|(?:جواب|پاسخ|راه[‌ ]حل) کامل/i.test(text))
      return act("solution", text, spoken);
    if (/مثال.*(?:بد|عوض|دیگه|دیگر)|مثالت.*(?:بد|خوب نبود)/.test(text))
      return act(practice ? "replace" : "example", text, spoken);
    if (
      /تمرین.*(?:تازه|دیگه|دیگر|جدید)|(?:another|one more|a fresh|a different) (?:practice )?(?:exercise|task|problem)/i.test(
        text,
      )
    )
      return act(practice ? "replace" : "practice", text, spoken);
    if (/^(?:برگردیم|برگرد|برگشت)$/.test(text)) return act("return", text, spoken);
    if (cmd === "hint" || /کمک(?:م کن)?|راهنمایی/.test(text) || /^(?:please )?help(?: me)?[.!]?$/i.test(text))
      return act("help", text, spoken);
    if (cmd === "example" || /\b(?:bad|confusing|poor) example\b|example (?:was|is) (?:bad|confusing)/i.test(text))
      return act(practice ? "replace" : "example", text, spoken);
    if (cmd === "practice" && !/quiz|question|test me/i.test(text))
      return act(practice ? "replace" : "practice", text, spoken);
    if (/[?؟]$|^(why|how|what does|could you explain|چرا|چطور|توضیح)/iu.test(text)) return act("aside", text, spoken);
    if (!practice && pending && !flow?.aside && (!cmd || cmd === "answer")) return act("predict", text, spoken);
    if (practice && (cmd === "answer" || (spoken && !cmd))) return act("check", text, spoken);
    return act("aside", text, spoken);
  }
  const sentActivity = useRef<string>("");
  const activity = s?.board?.kind === "published" || s?.board?.kind === "activity" ? s.board : undefined;
  useEffect(() => {
    if (
      !practice ||
      !activity ||
      !activity.completed ||
      activity.verdict !== "correct" ||
      locked ||
      solved ||
      outcome === "skipped"
    )
      return;
    const key = s?.boardId + "/" + JSON.stringify(activity.attempt);
    if (sentActivity.current === key) return;
    sentActivity.current = key;
    void act("check", "Check my completed exercise.");
  }, [activity?.completed, activity?.verdict, practice, locked, solved, s?.boardId]);
  const publishedActivity = activity?.kind === "published"
    ? lesson.activities.find((a, i) => (a.id ?? String(i)) === activity.activityId) : undefined;
  const writingActivity =
    activity?.kind === "activity"
      ? activity.recipe.kind === "writing"
      : publishedActivity?.recipe?.kind === "writing";
  const notice = (error || voice.error) && (
    <div className="lv-notice" role="alert">
      {error || voice.error}
      {error && <button onClick={() => void studio.reconnect()}>{t("Retry", "تلاش دوباره")}</button>}
    </div>
  );
  const button = (action: LessonAction, label: string, primary = false) => (
    <button
      type="button"
      disabled={locked}
      className={primary ? "primary-button" : "subtle-button"}
      onClick={() => void act(action, label)}
    >
      {label}
    </button>
  );
  const streaming = busy && reply && (
    <div aria-live="off" className="guided-reply" dir="auto">
      <TeacherWords text={reply} />
    </div>
  );
  const lastReply = s?.turns.findLast(turn => turn.action === "aside" && turn.answer === flow?.aside);
  const stepList = flow?.steps.map((block) => (
    <section key={block.id} className="guided-step">
      <p dir="auto">
        <TeacherWords text={block.text} />
      </p>
      <Show block={block} lesson={lesson} />
      {block.question && (
        <div className="guided-prediction">
          <strong dir="auto">{block.question}</strong>
          {block.response ? (
            <p>{block.response}</p>
          ) : (
            block === current &&
            (
              <div className="guided-actions">
                {block.choices?.map((c) => (
                  <button key={c} className="secondary-button" disabled={locked} onClick={() => void act("predict", c)}>
                    {c}
                  </button>
                ))}
                {button("pass", t("Pass", "عبور"))}
              </div>
            )
          )}
          {block.feedback && (
            <p role="status" dir="auto">
              {block.feedback}
            </p>
          )}
        </div>
      )}
    </section>
  ));
  const continueButton = (
    <button type="button" className="primary-button" disabled={locked || preparingNext} onClick={() => void advance(!solved)}>
      {preparingNext ? t("Preparing next lesson…", "در حال آماده‌کردن درس بعد…") : solved && !lesson.completed ? t("Complete lesson", "تکمیل درس") : advanceLabel}
    </button>
  );
  const surface = (
    <article
      className={"guided-lesson" + (practice ? " guided-practice" : "")}
      dir={language === "fa" ? "rtl" : undefined}
    >
      <header>
        {lesson.chapter && <button type="button" className="subtle-button" onClick={onMap}>{lesson.chapter.title} · {t("Lesson","درس")} {lesson.chapter.position}/{lesson.chapter.count}</button>}
        <h1>{lesson.title}</h1>
      </header>
      {s && <nav className="guided-sections" aria-label={t("Lesson sections","بخش‌های درس")}>
        <button type="button" aria-current={!practice ? "page":undefined} disabled={locked || !practice}
          onClick={() => void act("read","Read this lesson")}>{t("Lesson","درسنامه")}</button>
        <button type="button" aria-current={practice ? "page":undefined} disabled={locked || practice}
          onClick={() => void act("practice","Start practice")}>{t("Practice","تمرین")}</button>
      </nav>}
      {!practice && !openingPractice && availableInteractions.length > 0 && <div className="guided-exploration">
        <select aria-label={t("Preview interaction","پیش‌نمایش تعامل")} value={previewIndex ?? ""}
          onChange={event => setPreviewIndex(event.target.value ? Number(event.target.value) : null)}>
          <option value="">{t("Preview interaction…","پیش‌نمایش تعامل…")}</option>
          {availableInteractions.map(item => <option key={item.index} value={item.index}>{item.title}</option>)}
        </select>
        {previewIndex !== null && interactions?.[previewIndex]}
      </div>}
      {sourceExcerpt && <aside className="guided-aside"><blockquote dir="auto">{sourceExcerpt}</blockquote>
        <button className="subtle-button" onClick={()=>setSourceExcerpt("")}>{t("Close excerpt", "بستن گزیده")}</button>
      </aside>}
      {!s && !error && <ActivityLoading label={t("Opening lesson…","در حال باز کردن درس…")} />}
      {openingPractice ? (
        <ActivityLoading label={t("Preparing your exercise…", "در حال آماده‌کردن تمرین…")}/>
      ) : practice ? (
        <>
          {s?.board && (
            <div className="guided-board" inert={locked || undefined}>
              <LiveBoard
                guided
                publishedActivity={publishedActivity}
                courseAction={solved ? continueButton : undefined}
                key={s.boardId}
                sessionId={s.id}
                boardId={s.boardId}
                model={options}
                board={s.board}
                onChange={(board) => edit({ board })}
                onDictation={setDictating}
                disabled={locked || solved}
                paused={covered || status === "paused"}
                fresh={false}
                onAction={(message) => void act("check", message)}
              />
            </div>
          )}
          {flow.feedback && (
            <p role="status" dir="auto">
              {flow.feedback}
            </p>
          )}
        </>
      ) : (
        stepList
      )}
      {busy && !reply && !openingPractice && (
        <p role="status">
          {t("Preparing the next step…", "در حال آماده‌کردن قدم بعد…")}
        </p>
      )}
      {flow?.aside && (
        <aside className="guided-aside">
          {lastReply && lastReply.message !== "Voice question" && <strong dir="auto">{lastReply.message}</strong>}
          <p dir="auto">
            <TeacherWords text={flow.aside} />
          </p>
          <button type="button" className="subtle-button" disabled={locked} aria-label={t("Dismiss reply","بستن پاسخ")} onClick={() => void act("return", "Dismiss reply")}><X size={16}/></button>
        </aside>
      )}
      {!openingPractice && streaming}
      {s && !openingPractice && (
        <div className="guided-actions">
          {practice ? (
            <>
              {solved || outcome === "skipped" ? (
                (activity && !writingActivity) || !solved ? (
                  continueButton
                ) : null
              ) : (
                <>
                  {button("help", t("Help me", "کمکم کن"))}
                  <button className="subtle-button" disabled={locked} onClick={() => void advance(true)}>
                    {t("Skip exercise", "عبور از تمرین")}
                  </button>
                </>
              )}
            </>
          ) : (
            !pending &&
            (!busy || current) && (
              <>
                {current && (current.ready || flow?.practiceId)
                  ? button(
                      "practice",
                      t(flow?.practiceId ? "Return to practice" : "Start practice", "ورود به تمرین"),
                      true,
                    )
                  : button(
                      current ? "next" : "start",
                      current ? t("Next step", "قدم بعد") : t("Begin lesson", "شروع درس"),
                      true,
                    )}
                {current &&
                  !current.ready &&
                  !flow?.practiceId &&
                  button("practice", t("Start practice", "شروع تمرین"))}
              </>
            )
          )}
        </div>
      )}
      {!busy && s && <LiveSources items={s.sources} courseId={s.courseId} />}
    </article>
  );
  return (
    <>
      {target && createPortal(<GuidedLoadingLabel.Provider value={t("Preparing your exercise…", "در حال آماده‌کردن تمرین…")}>{surface}</GuidedLoadingLabel.Provider>, target)}
      {notes &&
        s &&
        createPortal(
          <LiveNotebook
            studio={{
              ...studio,
              send: (message, mode) => (mode === "review" ? act("replace", message) : studio.send(message, mode)),
            }}
            session={s}
            history={history}
            onClose={() => {}}
            problem={notice}
          />,
          notes,
        )}
      <section className="live-class lv-inline" aria-label="Live teacher">
        <div className="lv-dock">
          {notice}
          {attached && (
            <span>
              {attached.heading}
              <button aria-label="Remove saved context" onClick={() => setAttached(undefined)}>
                <X size={14} />
              </button>
            </span>
          )}
          <form
            className="lv-compose guided-compose"
            onSubmit={(e) => {
              e.preventDefault();
              if (!locked && s) void respond(s.draft);
            }}
          >
            <TextareaAutosize
              minRows={1}
              maxRows={4}
              maxLength={8000}
              aria-label="Ask Vulkan"
              dir="auto"
              placeholder={
                pending && !practice && !flow?.aside
                  ? t("Your prediction…", "پیش‌بینی تو…")
                  : t("Ask Vulkan…", "از ولکان بپرس…")
              }
              disabled={!s || advancing}
              value={s?.draft || ""}
              onChange={(e) => edit({ draft: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <div className="lv-row">
              {voice.listening && <LivePresence voice={voice} busy={busy} audible={audio} />}
              {voice.canListen && (
                <button
                  type="button"
                  className="lv-tool"
                  aria-label={voice.listening ? "Cancel microphone" : "Use English microphone"}
                  onClick={() => {
                    onVoice();
                    voice.toggleMic();
                  }}
                >
                  {voice.listening ? <X /> : <Mic />}
                </button>
              )}
              {voice.capturing && (
                <button type="button" className="lv-main" onClick={voice.finishTurn}>
                  Done
                </button>
              )}
              {busy || voice.speaking ? (
                <button type="button" className="lv-tool" aria-label="Pause reply" onClick={() => studio.interrupt()}>
                  <Pause />
                </button>
              ) : status === "paused" && !s?.draft ? (
                <button type="button" className="lv-main" onClick={studio.resume}>
                  {t("Resume", "ادامه")}
                </button>
              ) : (
                <button className="lv-main" disabled={locked || !s?.draft.trim()} aria-label="Send question">
                  <ArrowUp />
                </button>
              )}
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
