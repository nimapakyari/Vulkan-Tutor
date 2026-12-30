# Changelog

## 1.0.1 (development branch)

- Live courses with room for more than 20 lessons now save a compact chapter roadmap before planning and writing individual lessons. Retry reuses the last saved stage. Short courses retain the single-request opening.

## 1.0.0 (development branch)

- Connected courses open a worked example one step at a time. Predictions pause the teacher. Replacement examples and side questions keep the same lesson position.
- Independent practice opens in its own view. Code cases run in the configured runtime, structured exercises use their checks, and writing can be submitted against the actual task. The notebook distinguishes skips, assisted work and independent work.
- The course map exposes learning targets, prerequisites, reviewed sources and quiz scope. Chapter endings offer an optional chapter assessment.
- Existing lesson material, saved activities, notes and free sessions remain accessible. New live state and course preferences use additive SQLite storage.

## 0.9.5 (local preview)

- Read follow-up answers directly after the lesson. Resize the desktop reading column by dragging the divider or using the arrow keys. Double-click or press Enter to reset.
- Keep the exercise and Continue in their own column while reading long explanations.
- Simplify course navigation and the map. Find highlights by color in Key notes and search from the notebook header.
- Keep dictation inside answer fields and collapse guides without leaving empty space. Select text to read it aloud.

## 0.9.4 (local preview)

- Archive sessions on the dashboard or delete them from history. Restore Supertonic F5 at normal playback speed.

## 0.9.3 (local preview)

- The live teacher now uses the lesson’s own reading and practice columns. Ask a question while keeping your current exercise, or try a new task and return to your original draft.
- Cancel recording without submitting audio. The live controls show a smaller meter and a brief explanation for each teaching tool.
- Simplify the code toolbar. Keyboard search is still available.

## 0.9.2 (local preview)

- Continue a live lesson in place. The same page holds the original task, tutor replies, recent boards and one completion action.
- Navigate with the arrows beside the title or open the full-screen course map for milestones, sources, side exercises and progress.
- Choose Practice, Quiz or New example from the composer. Lessons can use the registered interactive recipes as well as native live boards.
- Bring relevant evidence from earlier lessons and retrieved passages into a live turn. Inspect the excerpts supplied to the tutor.
- Read connected English lessons automatically with local speech. Control teacher and music independently. Allow longer microphone pauses by default.

## 0.9.1 (local preview)

- Start a live question or practice goal from one field. Follow the first words while the teacher finishes speaking and prepares the board.
- Ask, speak and practise inside the lesson. Reopen earlier discussions in the session notebook and return to unfinished work without a new model call.
- Open **Course map** for milestones, progress, sources and side exercises. The reading view keeps the plan and counters out of the way.
- Ask about the last practice action, such as a test run or a diagram change. The activity sends a short description with your question. Editing alone makes no tutor request.
- Begin with a worked example. Answer direct tasks by selecting text, arranging items, editing data or recording a simulation.
- See microphone and speaker levels. Teacher playback starts muted, defaults to a slower male voice and leaves room for natural pauses. Music fades under speech.
- Let Codex answer on low reasoning while it plans courses on high where supported. Reuse the local process across isolated turns.

## 0.9.0 (local preview)

- Start a live tutoring session on the dashboard or from a lesson. Ask in English, interrupt speech and resume a saved board.
- Practise on eight board types with editable code, marked reading, writing, linked data, sequences, directed diagrams, simulations and spatial models.
- Open the course map to inspect projects and sources. Generate the next lesson on request, using recent attempts and corrections.
- Save selections and revised sentences. Session notebooks distinguish retries, supported work, independent attempts and delayed review.
- Speak or type a request to change examples or return to an earlier exercise. Switch the teacher’s voice in Settings. The app manages tone and pace.
- Dictate a prompt, revision, answer, search or note into the active field. Review the text before sending it. Embedded activities never have microphone access.
- Existing workspaces get a local SQLite snapshot before the first live migration. See [live sessions](docs/live-sessions.md) for limits, privacy and setup.

## 0.6.3

- Open the lesson tutor from the two-line **Ask Vulkan** button.
- On wide screens, the first activity starts alongside the lesson title. On narrow screens, activities follow the lesson text.
- The offline demo includes six courses, with playable guitar notation, interactive 3D geometry, new English conversation exercises, and more programming labs.
- The README gallery shows the actual demo, including an editable system diagram, conversation feedback, and a guitar score.

## 0.6.2

- The liquid-glass Vulkan mark appears on the dashboard, in the browser tab, and on the macOS app icon.
- Chapter and course endings share the same layout, animated background, and return actions in every module. Chapter practice, assessments, and follow-up topics remain available beneath the main actions.
- The final programming chapter can lead to the course completion page, and partially finished chapters report the actual lesson count.
- Hints and examples expand in Safari. Canvas label edits save when you click away and restore on reload.

## 0.6.1

- Choose **English learning**, **Programming** or **General** in Course mode. Teaching language is independent and defaults to English.
- Vulkan builds the first chapter before a new course opens. Later chapters can still be started as you reach them.
- Course creation and Settings share a slate dialog palette and field styles. The dashboard artwork keeps its ambient motion without following the pointer.
- Install Vulkan Tutor on macOS from a disk image. The desktop app bundles Node.js, opens an existing data folder from the File menu, and uses the same provider and voice settings as the browser app.
- In two-column lessons, completion controls follow the interaction column. The lesson picker makes chapter nesting clearer, and the tutor leaves the toolbar controls available. Chapter endings use the animated dashboard background and dedicated return actions.
- Explore three offline courses with six English, nine programming, and three general lessons. The programming sample starts with an editable, checkable Canvas.
- Activities use shared headers, footer actions, and playback and reset icons. A correct answer can advance to the next activity, and the reset beside it reopens the current exercise.
- Required language exercises guide the learner to the next action. Demonstrations can be passed directly, and skipping a required exercise uses a two-button choice.
- Answer checks and course transitions play short cues with workspace sound enabled. Reduced motion keeps the same actions available with static feedback.
- Narration starts off on new installs. The offline demo can use an installed browser voice, and course generation adds spoken alternatives for technical text when narration is enabled.

## 0.6.0

- Try two offline courses. **English for a Train Journey** uses the focused language workspace over four lessons. **Arrays and operation costs** has 16 lessons, 32 interactive exercises, and a JavaScript challenge with browser-run tests.
- Read lessons, individual sections, paragraphs, and tutor replies aloud. Select a paragraph to reveal its speaker. Voice settings include playback speed and Natural or Soft tone, with advanced options for custom text-to-speech and speech recognition services.
- Build programming lessons with array traces, editable canvases, animated charts, and reusable experiments for RAG, grounding and evaluation, decision thresholds, training, and MCP.
- Study one operation at a time in newly generated programming lessons. Exercises and code can sit beside the explanation on wide screens and stack below it on smaller screens.
- Find and replace in the lesson editor. The search button toggles the panel, the close control has a larger hit area, and long code scrolls inside the editor. A compact line-number gutter leaves more room for code, with syntax feedback marked inline.
- On phones, the focused language lesson centers Continue in the space beside the tutor launcher.
- Queue bars, table rows, hints, and check feedback animate between states. An empty feedback area stays collapsed. Icon controls have tooltips, and exercise sections respect reduced motion.

## 0.5.1

- The dashboard moves its title, controls and animated background between the welcome layout and the course library when you create the first course or delete the last. The welcome wordmark is centered independently of the version badge. Press Enter to build from the course prompt and Shift+Enter for a new line.
- Revising selected planned lessons preserves their original prerequisite positions. Scene authors receive clearer diagram contracts and more specific feedback when an interaction test fails.

## 0.5.0

- Models can compose scenes from shapes, curves, drawing pads and adjustable rigs. SVG is the default and supports multiple viewpoints. Three.js is available when depth matters. Short numeric expressions connect learner input, scene geometry and feedback. Three.js scenes include named camera views and an SVG fallback.

- Build lessons with sampled plots, evidence timelines, annotated images, pose sequences, measured models, and branching decisions. Drag the Moon to see phase geometry, replay requests to inspect duplicate writes, connect language pairs, and fill gaps from a sentence or audio cue.
- Lesson activities use shared controls, focus styling, and feedback. Motion sequences pause in place, resume, replay, and step through poses with reduced motion enabled.
- With research enabled, examples can cite official teaching references and show a verified visual when it supports an observation. Lessons can continue when a source or image is unavailable.
- Plans identify prerequisite connections and a useful depth for each lesson. Lesson prompts focus on consequential worked examples and independent application.
- Work through longer courses one chapter at a time. Add a single instruction before building a chapter to refine its exercises or change the remaining path. Single-chapter courses open directly to the first lesson.
- Create optional chapter quizzes with a chosen question count, difficulty and format. The lesson reader includes a course completion page with follow-up topics.
- Browse saved excerpts, formulas and tables in a course notebook. Reopen the original lesson or ask the tutor about the saved entry.
- Background builds write the first lesson independently and can draft later lessons in pairs within a chapter. The worker verifies and publishes each lesson separately.

## 0.4.0

- Try the static web demo with six courses and 18 hands-on lessons. It shares the connected app’s reader and interaction components and runs without a server or API key.
- Use a compact lesson toolbar on phones with the lesson number and title, a next arrow, and one menu for additional actions. Exercise submissions and tutor replies appear together in **Ask Vulcan**.
- Read lessons with text, tables, and activities aligned to the same left edge. Interactive scenes have more room, wide tables scroll within the lesson, and controls use softer corners.
- Hear a quieter ambient score with a gentler fade-in and softer, lower chords across the dashboard and lessons.

Run `npm ci` and `npm run build` before restarting a local installation. See the [README](README.md#offline-web-preview) for the browser preview and hosting instructions.

## 0.3.0

- Start a course immediately or preview and revise its plan. Course builds run in the background and can continue after the browser tab closes. Optional web research informs the outline.
- Work through editable diagrams, measured mixtures, pose studies and playable note sequences. Vulkan verifies learning actions in the browser and lets learners continue if an interaction cannot be built.
- Ask questions and review exercise submissions in the same persistent lesson tutor. The tutor panel stays open while you read or work through an exercise.
- Build a quiz for any combination of ready lessons. Saved contiguous quiz selections migrate automatically to the new format.
- Browse equal-height course cards, open linked follow-up courses and use the updated toolbar and course setup. The dashboard shows the app version. Browser audio starts when playback is allowed, and mute is remembered.

For an existing checkout, run `npm ci` and `npm run build` before restarting Vulkan. The local database migrates on startup. See the [README](README.md) for a fresh installation.
