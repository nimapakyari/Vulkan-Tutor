# Changelog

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
