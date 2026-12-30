# Architecture

```mermaid
flowchart LR
    UI["Courses, Study, Saved"] --> API["HTTP routes and SSE"]
    API --> Commands["Build, answer, practice, save"]
    Commands --> SQLite["SQLite repositories"]
    Commands --> Models["Model registry and work lanes"]
    Commands --> Browser["Offline Chromium validation"]
    Models --> Adapters["Codex, OpenClaw, AI SDK, test fixture"]
    SQLite --> API
```

The server is a Node process on loopback. The frontend is React and Vite. Shared Zod contracts describe build inputs, plans, saved items, attempts and generation events. There is one local SQLite database per environment.

## Live tutoring

The live module uses the same model registry and course worker as a normal lesson. The scheduler gives live calls priority. A single-slot local model may suspend a restartable background call. A hosted model has a separate live lane. The planner stores a roadmap, and a deliberate advance from the latest lesson releases one more step. A reload or a heartbeat cannot generate a paid step.

The session API in `server/modules/live` accepts validated turns and emits ordered NDJSON phrases followed by a committed snapshot. A turn ID scopes retries to one session. An optimistic revision protects each checkpoint. The SQLite repository stores learner edits separately from generated instructions, retains a bounded return stack, and commits each turn and its evidence together. Generated boards are data validated against `shared/contracts/liveBoard.ts`. Only a learner action can run editable code.

See [live sessions](live-sessions.md) for device storage, voice service boundaries and rollback.

## Engine builds

Run the four build commands independently. The three Node builds write importable modules to `node_modules/.cache/vulkan-engines/` by default. `npm run build` builds the browser activity libraries and the connected UI. The running server uses the same source entry points as the Node builds.

| Build command | Entry point | Responsibilities |
| --- | --- | --- |
| `npm run build:course-engine` | [Course engine](../server/modules/generation/engine.mjs) | Read and validate plans, apply course policy, and run the course worker. The worker takes the model registry, persistence, and an activity preparation function. |
| `npm run build:interaction-engine` | [Interaction engine](../server/modules/practice/engine.mjs) | Prepare, compile, validate through an injected browser adapter, and repair activities. Image resolution is supplied by the app. |
| `npm run build:adapters` | [Adapters](../server/adapters/index.mjs) | Model providers, SQLite persistence, and Chromium verification. |
| `npm run build:ui` | [React entry point](../src/main.tsx) | Lessons, tutor, local activity host, and course management. |

| Boundary | Code |
| --- | --- |
| Bootstrap, route selection, transport | [src/main.tsx](../src/main.tsx), [src/app](../src/app) |
| Course policy, structured plan and chapter ranges | [Course engine](../server/modules/generation/engine.mjs), [shared/course](../shared/course) |
| Course and lesson presentation, tutor conversation | [src/features/study](../src/features/study), [src/features/courses](../src/features/courses) |
| Interaction compilation and specialist renderers | [Practice engine](../server/modules/practice/engine.mjs), [Specialist modules](../server/modules/practice/interactions) |
| Practice canvas, bridge, tools and loading | [src/features/practice](../src/features/practice), [shared/practice](../shared/practice) |
| Courses, options and notes | [src/features](../src/features) |
| HTTP and streaming | [server/api.mjs](../server/api.mjs), [server/http](../server/http) |
| Application operations | [server/modules](../server/modules) |
| Model, browser and SQLite adapters | [server/adapters](../server/adapters) |
| Wire contracts | [shared/contracts](../shared/contracts) |

## Offline web preview

Vite builds the same React entry point with the offline transport in [previews/offline](../previews/offline). The scene compiler prepares the English train-journey activities and the shared array reference chapter at build time. The preview serves static files from `dist-preview/`. Its in-memory transport supplies lessons, English activity drafts, session progress, and a sample tutor reply. The array course uses the normal workshop and runs JavaScript in the browser worker. Refreshing starts a new session. The connected app uses the HTTP transport and `dist/`.

The public Storybook galleries and their fixtures live in [previews/storybook](../previews/storybook). Local preview data and outputs live in the ignored `.demo-state/` directory. See [the workspace rules](../AGENTS.md) for data and storage boundaries.

## Course generation

**Build course** queues a server-owned job immediately. **Preview plan** uses a separate cancellable request for reviewing or revising an outline before queuing it. Both build paths use a client-generated request ID so a lost response can be retried safely. A background job finishes its whole outline. With chapter pacing enabled for a multi-chapter course, an explicit chapter action extends the build target to the end of that chapter. One instruction field can supply guidance for the chapter or revise the remaining plan. In a single-chapter course, opening a ready lesson requests the next one. Requested work continues after the browser closes. An explicit pause stops it at its last saved checkpoint.

Course setup records the requested lesson count and whether it is exact or approximate. The selected coverage group determines the scope. Exercise difficulty and explanation depth are separate choices. Chapter ends identify contiguous ranges in the ordered lesson plan. The preview and lesson picker use those ranges. The lesson picker counts progress from stored completion records.

A chapter addition generates one lesson and inserts it after that chapter’s last ready lesson. SQLite updates the lesson order and shifts saved quiz selections in the same transaction. New quiz attempts resolve their selections by lesson ID when saving, so an insertion during quiz generation preserves its coverage.

The worker commits each complete lesson and its checkpoint in one transaction and then prepares any planned interaction. A lesson without an interaction settles immediately. A background build can request two later lessons in the same chapter in one model turn. Each lesson still has its own checkpoint and interaction verification. If the second draft is incomplete, the next request starts from the first missing lesson. Process leases allow interrupted work to continue from the checkpoint. Older jobs and extensions retain their automatic generation behavior. A hosted connection has separate limits of two course turns, two practice turns and one interactive turn. A local connection has one slot and starts queued questions ahead of queued lessons.

SQLite events are replayable by SSE event ID. A connection refreshes the current view when it opens and after updates. Requests use backoff polling when the feed disconnects. UI drafts and the active study tab are scoped to the workspace. TanStack Query manages fetched course views and the saved, source and model catalogs.

## Interface theme

[Theme tokens](../src/theme.css) supply the workspace and every lesson frame with their color roles, glass materials, type, spacing, control sizes, corner radii and motion curves. Edit this stylesheet to change the control scale, spacing, radii, display type and motion across the workspace. Its motion roles group press feedback, disclosures, synchronized workspace panels and ambient effects. The dashboard and tutor launcher read the same brand palette. The browser verifier loads the same stylesheet as the reader. Scene data can still specify meaningful colors for artwork, instruments and measured values.

The desktop tutor uses the full height of its side of the workspace. The sound, saved items and creation controls fade out as the panel opens. The dashboard link and lesson picker remain accessible beside it. On compact screens the conversation opens as a near-full-height modal sheet. The lesson reader and frame host use the same [activity loading component](../src/features/practice/ActivityLoading.tsx) for startup, building and recovery. Its height belongs to the activity slot, and status is announced separately from the busy frame. [Interface rules](../DESIGN.md)

## Interactive practice

The approved outline records the learner action, observable consequence and optional scene kind. A general visual may use one scene or two individually planned scenes with a distinct action and observable consequence in each slot. A lesson can also count up to twenty built-in scenes for specialist sequences. For structured recipes the lesson writer returns `:::scene JSON`, or `:::scene N JSON` per numbered Markdown anchor. For a general visual the writer returns the text and anchors. The interaction engine builds and verifies the SceneSpec separately. The reading API sends the compiled activities and count. A lesson can omit practice when it adds no value.

`ANY_INTERACTION_MODULES` accepts a comma-separated allowlist of `language`, `music` and `computing`. An unset value enables all three. An empty value leaves the generic tools available. The catalog applies this selection when naming, planning, authoring or repairing activities. Specialist renderers live under `server/modules/practice/interactions/`.

### Subject modules

The [subject registry](../shared/subjectModules/registry.ts) declares versioned course profiles and resolves a module from the learning request. The [server subject adapters](../server/modules/subjects/index.mjs) provide references, stage-specific authoring guidance and applicable learner evidence. The course engine stays responsible for planning, chapter checkpoints and validation. The practice engine keeps responsibility for compiling and verifying activities. An approved course stores its profile as part of the course plan. Extensions and revisions reuse it. `GET /api/subject-modules` advertises the profiles enabled by the server.

The language module supports general courses by target language and IELTS Academic and General Training for English. Automatic length follows the goal. A single tense normally targets 8–12 lessons, unless the learner requests a shorter session or a particular size. A long outline can reserve up to 25 chapters of 20 lessons, with each chapter expanded when needed. The common course form detects the target language, track, and stated levels or skills from the request. The course keeps one teaching progression while lesson format varies. In the IELTS track, guided drills and timed section practice use original materials shaped by official specifications. Writing feedback and typed speaking practice describe evidence from the submitted text.

For productive practice, `recall-lab` asks for each phrase twice, in different sentences without a word bank. `edit-lab` asks the learner to find and replace a faulty span. Both accept explicit alternatives. Use open writing for answers that cannot be enumerated. With `format: "paragraph"` and `joinDrills: true`, a writer can assemble their own linked sentence attempts into an editable paragraph. An existing draft is never overwritten. `trend-lab` derives chart answers from the data and rejects ties. Chapter planning can bring forward earlier phrase targets from several distances. Exposure and assisted practice do not establish independent use.

For programming, `task-sql` uses the same code exercise contract as Python and JavaScript. A lazily loaded SQLite WebAssembly worker starts an empty in-memory database for every run and every test case. Include schema and seed rows in the starter, and give checks a stable result order. This is independent of the application database. Dialect-specific exercises for other databases should use a different runtime or a conceptual activity.

The notebook is shared by courses in the same target language. General English and IELTS use the English notebook. Learner saves, encountered material and independent writing evidence are stored separately. Generation receives a relevant sample for the active target language. Saved course notes and activities use the ordinary course repositories.

Focused language study opens inside the existing course route when the language module advertises `focusedStudy`. The UI lives in [the language feature](../src/features/english/). Set `ANY_ENGLISH_FOCUSED_STUDY=0` to use the standard lesson view and generation pipeline for language courses. The language toolkit and notebook remain available under the ordinary module configuration.

The [English subject implementation](../server/modules/subjects/english/) drafts a chapter as an ordered batch and checkpoints its lesson payloads. The worker publishes validated lessons in order through the ordinary course store and build events. A rejected slot can be repaired separately. Connected model Reading sets also receive an independent answer check before publication. Renderer checks verify browser behavior separately.

The [study repository](../server/adapters/sqlite/englishStudy.mjs) stores version-specific activity drafts, completion outcomes, chapter milestones and quiz sessions in module-owned tables. Practice and assessment use separate saved scopes. Trusted language recipes report completion after a learner attempt, finish, or submitted review. Learning evidence uses canonical grading where a recipe provides an answer key. Review suggestions and course totals are scoped to the target language. The course progress dialog lets learners edit notes on learning evidence and remove entries from memory.

The [recipe registry](../server/modules/practice/recipeRegistry.mjs) owns each recipe’s contract, authoring guidance, renderer and module association. The [recipe input parser](../server/modules/practice/recipeInput.mjs) checks the active registry before accepting a new recipe or patch. Course authoring and repair use the same parser. The shared [scene affordances](../shared/contracts/sceneAffordances.ts) describe the behavior a general exhibit must provide. Course planning may use either kind of interaction through its documented contract.

The [activity design contract](../shared/practice/activityDesign.ts) defines the renderer regions and shared authoring guidance. Registered renderers supply a content region and optional actions and feedback. The compiler builds the shell, rejects nested activity shells, and checks dependencies against the [shared activity libraries](../shared/practice/libraries.ts). Specialist modules can use the same registered libraries and the shared card without installing their own copy. Generation and repair use the contract’s guidance. The host applies theme and sizing tokens to saved activities as well as newly compiled ones.

The illustration recipe accepts bounded vector layers and one learning action. The renderer can mix measured ingredients, change a single contour width, edit and replay poses, or inspect evidence on individual parts. It draws SVG locally from silhouettes, paths, materials and installed Lucide symbols. Each action supplies its own browser checks. Playable shapes accept MIDI note numbers. The renderer derives equal-tempered frequencies, note names and signed intervals and uses the same audio playback and mute handling as the instrument scenes. Specialist scenes such as the guitar and circuits retain their own models.

The builder verifies the numbered slots independently and keeps their order. If slots fail, it can request the missing replacements together in one bounded repair turn. A single-scene revision updates its recipe and activity in the same SQLite transaction and preserves other activity IDs and state. The reading page initially mounts nearby scenes for longer sequences and opens later ones as the learner approaches them. Twenty compact vocabulary scenes use the same runtime and local artwork. Learners switch between two situations and reveal each meaning when ready.

Recorded chart points and named frames use visible choices. Longer sequences use a native select to jump to a step. Values such as time and radius use a slider with a shared light track and keyboard support. [The scene contract](../shared/contracts/scene.ts) bounds the payload. [The renderer](../server/modules/practice/recipe.mjs) turns the data into trusted templates with shared styles and derives their browser verification from the renderer's semantics. Refraction calculates paths from the media and angle. The diagram renderer composes shapes and arrows, the chart shows the values under inspection, dialogue changes both sides of a conversation, and writing lets learners compare their draft with an example. An editable example uses the local JavaScript interpreter. An inline quiz reports feedback through the shared grading bridge. Images and a separate model call are unnecessary for these built-ins. A missing or invalid scene gets at most one bounded repair request before falling back to the lesson.

The lesson owns the [activity header and recovery actions](../src/features/practice/InteractionCard.tsx). Recipe renderers supply a figure, footer controls, and feedback to the [shared activity shell](../shared/practice/activityDesign.ts). The iframe and native scene renderer use the same [activity icons](../shared/practice/activityIcons.ts); a reset uses a labeled icon at the end of its actions. Subject modules supply the task, content and available actions. They keep choices and controls for manipulating the model near the object they change. Optional observations omit a check action and can leave the footer empty.

When a SceneSpec fails its browser check, the repair request includes the failure and a bounded structured excerpt. Multi-step checks execute in sequence from the initial state. The browser exercises declared ruler and chart-range affordances and verifies their visible readouts.

The [canvas](../server/modules/practice/recipeCanvas.mjs) takes a compact list of blocks and links. The same renderer handles many subjects, from a packet route or an argument map to layout alignment, triangle measurements and an inverse-square field. Drag from a block’s edge or select two edges to connect. The learner’s edits stay local. The model selects icons and positions, while the browser draws and animates the connections and computes the measurements. Other reusable tools follow the same rule: a chart serves a measured comparison or trend in any subject.

The [audience exercise](../server/modules/practice/interactions/language/register.mjs) keeps the learner’s drafts for two audiences. It reveals examples after an attempt and sends the selected audience, intent and draft through the course tutor only when requested.

The [RC lab](../server/modules/practice/recipeRc.mjs) accepts a fixed initial voltage, source, source resistance and capacitance, plus three selectable parallel loads. The same ideal first-order model supplies the plotted trace, signed cursor voltage, final voltage and time constant. The frame draws the curves from the settings locally and keeps the time and voltage scales stable across runs. Playback is optional, with keyboard scrubbing and discrete stepping for reduced motion. The browser verifier independently checks the voltage divider and parallel resistance arithmetic using the configured values. No optional activity library is needed.

The [word placement scene](../server/modules/practice/interactions/language/focus.mjs) receives a sentence as short phrases and two or three permitted locations for an exclusive word. Each location has a contextual reading and one illustrated alternative that it rules out. The frame moves the same word by pointer, tap or keyboard while preserving the order of the surrounding words. The sentence and its illustrations follow the example language. Instructions and feedback use the course language. The original SVG illustrations and motion run locally. The browser verifier checks the same meaning change by drag and keyboard.

The [tense timeline](../server/modules/practice/interactions/language/tenseTimeline.mjs) gives a finished reporting window and a larger window that reaches the present. The recipe specifies how many events are earlier than the finished window. The renderer derives each event position, highlights the subset inside the selected window, and keeps both drafts separately. The schematic is local CSS and HTML. It respects reduced motion and requires no interaction library.

The [voice shift](../server/modules/practice/interactions/language/voiceShift.mjs) keeps the roles in a transitive event stable as the learner moves the affected thing to the front. The verb changes to `be` plus the participle, an optional time expression remains visible, and the learner can omit the by-phrase. Motion stops when the reader prefers reduced motion.

The [reply scene](../server/modules/practice/interactions/language/compose.mjs) assembles a spoken turn from a small bank of phrases. Its recipe contains one or more acceptable replies and can describe one likely misunderstanding. The listener's response and a cue explain that interpretation. When exactly one piece distinguishes the replies, the draft highlights it. The sandbox grades the authored variants locally and retains the editable draft on reload. Phrase direction follows the language being practiced, and the feedback follows the teaching language.

The [language workshop](../server/modules/practice/interactions/language/languageLab.mjs) can reuse one scene for up to six related targets. The outline lists the groups, and the builder compares each authored target with the approved list in order. Each turn retains its own draft and can ask a learner to respond in writing, speak, or rewrite an utterance to change its meaning or register. The essay turn adds a word count. The speaking turn can time preparation and speech. Writing prompts, model replies and feedback use English. Timers, editing and authored samples run locally.

The [writing feedback control](../shared/practice/writingFeedback.ts) works with new and saved writing, language workshop and grammar scenes. The learner chooses when to send a draft. The bridge submits the task and its relevant evidence, including chart rows and units for a visual report. The server uses the course’s configured model. The response can return up to three edits whose original text appears in the submitted draft. Submitting a review opens the lesson tutor. The exercise keeps its editable draft, and the conversation displays the submitted version alongside its feedback. The formative review stays outside scored course attempts. Inline task reviews, scene coaching and direct questions share a persistent conversation keyed by lesson ID. A review keeps the draft as submitted, the exercise prompt, and the reply. Scored coaching writes its evidence and conversation turn together. Follow-up prompts receive bounded excerpts of recent turns.

The [course quiz](../server/modules/practice/recipeCourseQuiz.mjs) renders validated question data locally. Each request includes the selected lesson numbers, exact count from 1 to 24, difficulty, mixed or single format, and optional instructions. The saved scope preserves individual choices. Older contiguous selections migrate to the same format. The model supplies four-option items and short fill-ins. The shared grading bridge checks answers and saves attempts. Learners can resume saved quizzes, including those created with the older renderer.


The [reading workshop](../server/modules/practice/interactions/language/readingEvidence.mjs) keeps an original passage in view while the learner marks sentences and checks a claim. True and false answers have authored sentence references. Not Given uses a reason naming the missing information. The built-in retains each item's evidence selections and explains the result locally.

Chart recipes use `graph.type` to choose `bar` for categories or `line` for equally spaced observations. An omitted type defaults to line. Bar charts group adjacent bars around a shared zero, including negative values. The category buttons and the figure share one selection. Line charts use a native slider to read the series at the same moment. A two-series chart computes the second value minus the first and marks the selected gap. Writing activities can use the same graph data with a static figure and a data table.

### Lesson layout

The reading page renders standard Markdown, semantic highlights and optional TeX. KaTeX is loaded when a lesson uses math, and the same load is shared across its sections. A pair of parallel explanations can use `<!-- any:columns -->`, `<!-- any:column -->` and `<!-- /any:columns -->` on separate lines. The displayed columns retain their authored order when stacked. Highlights use `==blue|words==` and the companion mint, violet, amber and rose tones. Fenced examples keep their literal content. The renderer discards incomplete layout markers and keeps the surrounding text.

The [writing scene](../server/modules/practice/interactions/language/writing.mjs) keeps the chart or illustration with the editable sentence. The writer can supply short self-checks and a reason for the example. The sample and response use the target language, while the surrounding controls use the teaching language. The frame holds the first version when the learner opens the sample, and saves that version, the current draft and the checklist in browser storage.

The [guitar scene](../server/modules/practice/interactions/music/fretboard.mjs) maps open strings and five selected frets with [standard-tuning pitch calculations](../shared/practice/fretboard.ts). It takes a short learning task and an optional starting reference. That reference must have a second playable position in the displayed window. The frame uses a native table and one keyboard tab stop, with arrows to move and Enter or Space to pluck. Two locally synthesized plucks share the same frequency at a unison, with different harmonic envelopes for each string. Playback uses Web Audio where available and a generated PCM wave through the browser's media player elsewhere. Muted use keeps the position, pitch and comparison readable.

Adding `compact` to a practice marker reduces its presentation in the reading flow. Consecutive practice markers form one exercise, and each scene has its own controls and state. The embedded iframe uses the reading surface as its background. The figure can still supply a distinct surface where the subject requires one, such as the two media in a refraction lab.


Live visual authoring uses structured SceneSpec or a trusted recipe. The browser checks essential actions and visible outcomes at wide and narrow widths. The builder makes a bounded repair attempt and keeps existing verified scenes during an unsuccessful replacement. If an initial scene fails, its slot offers a local recovery or a reading exercise tied to the lesson goal. The raw fixture format remains for bundled demonstrations and showcase scripts.

To add a built-in, extend the scene contract, describe its learning use in the tool catalog, and supply a renderer with a keyboard action and a visible result to verify. Use local verification to exercise the same runtime used in lessons at both widths.

### Composed scenes

Use the composed scene recipe when learners need to combine visual objects and controls in a single task. It supports a hierarchy of primitive shapes, paths, an optional image backdrop, a movable or drawable pad, and an articulated rig. A rig can start with the human joint layout or supply its own joints and links. Pose frames can be interpolated and joint measurements can drive geometry, readings and feedback. Flat SVG is the default. The projection view uses the same scene data to show an object from multiple angles in SVG. Lessons that need depth and volume can opt in to an orthographic Three.js view. If WebGL or the Three.js bundle is unavailable, the SVG projection preserves the camera controls and readings. A model can describe a curve with a sampled expression as well as a list of points.

The model declares numeric state and may write short JavaScript-style expressions for transforms, visibility, measurements and feedback. A button can update several declared values atomically in response to a learner action. The compiler parses expressions into a limited instruction tree. The runtime interprets that tree with a closed set of math operations. The recipe does not grant expressions access to the page, network, imports or arbitrary JavaScript execution. See the [schema](../shared/contracts/composedScene.ts) and [authoring guidance](../server/modules/practice/recipePrompt.mjs).

The compiler checks references, pose links, controls, formula values and authored expected readings. At least one test must change a visible object, pose, selection or path. The browser verifier uses the same scene renderer at standard and narrow widths. A lesson can keep using the normal repair or reading fallback if a scene does not verify.


| Learning task | Local tools |
| --- | --- |
| Change a coefficient, compare data or explore a circuit | Start with native controls and SVG. Load D3 for axes, scales and meaningful dragging. Derive schematic labels and visual values from the same equation. [D3 scales](https://d3js.org/d3-scale/linear) · [D3 dragging](https://d3js.org/d3-drag) |
| Explore collisions, trajectories or orbital viewpoints | Use CSS or Motion when movement explains a change. Load Matter.js for 2D collisions and constraints. Use Three.js when the viewpoint matters and keep a 2D equivalent for browsers without WebGL 2. [Motion](https://motion.dev/docs/animate) · [Matter.js](https://brm.io/matter-js/docs/classes/Engine.html) · [Three.js](https://threejs.org/docs/pages/WebGLRenderer) |
| Study color, play a fretboard or practice typing | Use SVG or Canvas for diagrams and color samples. Declare `art` for the local painting and its sample function. Use Web Audio for notes triggered by the learner and keep a visible note label. Use native text input for typing and listen for completed input so composition works. [Canvas](https://html.spec.whatwg.org/multipage/canvas.html) · [Web Audio](https://www.w3.org/TR/webaudio-1.0/) · [Input Events](https://www.w3.org/TR/input-events-2/) |
| Edit and run a beginner code example | Declare `code` and call `AnyCode.run(source)`. It parses and interprets initialized `let` and `const`, simple literals, arithmetic, strict equality and `console.log` with bounded input, depth and output. It returns `{output, error}` for display as text. Richer programs can use labeled step-by-step traces. |

The ten course covers are original geometric illustrations. Their [renderer](../scripts/render-course-covers.mjs) draws them locally with Canvas and exports the bundled WebP files.

The optional `art` bundle includes a 330-pixel public-domain reproduction of Vincent van Gogh’s *The Bedroom* (1889), Art Institute of Chicago, Helen Birch Bartlett Memorial Collection. `AnyArt.bedroom` supplies the image, alt text and display credit. `await AnyArt.colorSampler(image)` returns a function that samples the displayed reproduction at normalized image coordinates. Samples describe the digitized image. Other paintings need their own vetted local asset. [Museum record](https://www.artic.edu/artworks/28560/the-bedroom) · [Reproduction and rights](https://commons.wikimedia.org/wiki/File:1926.417_-_The_Bedroom_Vincent_van_Gogh_1889.jpg)

The iframe uses a sandbox with an opaque origin and a content security policy that blocks external resources. Before authored code runs, the bridge transfers a private message port. The host checks the originating frame and token at setup and validates messages on that port. `window.any.check` reports fixed-answer work. `window.any.coach` grades open responses. `window.any.markHelp` records the level of assistance. Activity IDs identify snapshots and saved practice can open the stored snapshot.

The verifier runs at most two separate sandboxed Chromium processes and creates a fresh offline context for each activity. Separate processes keep simultaneous keyboard and pointer checks from competing for focus. The queue rotates between lessons, and stopping a request removes its queued checks and closes its active contexts. Batch repairs and saved activities preserve the lesson's authored order.

After authoring, the worker checks whether the lesson supports the planned action. A missing concrete control can be repaired from its scene contract. For ambiguous work, a bounded independent call to the course model compares the objective, description, available controls and expected observation. A valid replacement proceeds through the ordinary compiler and browser checks. A review timeout leaves the authored lesson available. Browser checks establish interactive behavior; subject accuracy still depends on the evidence and model.

Editable illustration paths use normalized move, line, quadratic and cubic segments. Only declared landmarks move. Single-axis handles preserve their other coordinate. Touch and mouse gestures are transformed into the shape’s coordinate space. Native range inputs expose the same edits to keyboard users. Each activity saves its edited points and supplies behavioral checks to the verifier.

## Tutor memory and sources

The tutor opens as a right-hand panel on desktop or a sheet on phones. The current question, lesson and actual submission take priority. Long lessons include excerpts matched to the current question. Up to two related conversations from other lessons in the same course provide supplementary context. The learner can answer a tutor’s optional question in the next message.

Preview and direct generation share the same research path. When discovery is enabled, a bounded topic query searches the web index alongside subject guides, public textbooks, Wikimedia and relevant syllabi. Computing topics can also search active public repositories. Hacker News search can surface articles with community interest. Search results nominate URLs. The server reads selected public pages through the same address-checked HTTPS transport as supplied links and uses page passages for teaching. It can read a project README as text without running project code.

Vulkan ranks candidates by topic fit, documentation and example relevance, dates and community interest. Article dates, repository pushes, stars and discussion points have separate meanings. Learner links take priority. A course keeps up to four references and each lesson receives excerpts selected for its focus. A syllabus can inform sequencing when useful. External content is untrusted. Discovery shares a 5.5-second network budget and a 20-minute cache keyed by topic, search intent and supplied URLs. A failed lookup yields fewer references and does not halt the course. Disabling search still allows the learner’s explicit links and built-in subject references.

Learner statements require a quote from the request. Practice records include skill, outcome, assistance, and a misconception when the activity identifies one. The tutor gets bounded context relevant to the current course. Proposals preview a review lesson based on observed difficulty and add it to the end only when applied. The operation uses the proposal ID as its job ID so repeated application cannot duplicate a lesson.

Saved items keep the lesson and content version, the original excerpt and section anchor, a category, and an optional note. Repeating the same save returns the current entry. The course goal can include reference excerpts. A read-only route resolves citations from previously stored sources, and their FTS5 index retains normalized text for search.

## Interface

The interface and display fonts are bundled locally. Styles and tokens define reading surfaces, keyboard focus, motion and the activity palette. Lessons use a single reading column with activities interleaved at their authored Markdown markers. The lesson toolbar contains the lesson picker, saved items, the creation menu and the desktop next-lesson control. A floating bookmark appears above selected text. The keyboard shortcut is Alt+Shift+S. Settings opens beside New course and owns provider and model choices. Course creation exposes web research. Dialogs and menus restore focus when they close.

## Local data

Numbered feature migrations run in SQLite transactions with foreign keys and WAL enabled. Validate upgrades against an idle copy or SQLite backup before moving real courses. Keep `any.sqlite` and its WAL checkpoint consistent when making a copy. Port 4391 is the default for this version. Point `ANY_STATE_DIR` to a distinct location when running alongside another version.
