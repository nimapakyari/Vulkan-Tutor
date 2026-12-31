# Vulkan — Interactive AI Tutor

**Turn something you want to understand into a course you can work through.**

[Try the web demo](#offline-web-preview) · [Download a release](https://github.com/nimapakyari/Vulkan-Tutor/releases) · [Changelog](CHANGELOG.md)

Vulkan turns a learning goal into an editable course plan. Work through examples, run code, move a model, or write a response and ask a tutor for feedback. Lessons, progress, and saved notes live in a local SQLite database.

![The Vulkan dashboard in dark mode with six sample courses](docs/showcase/dashboard.png)

## Live lessons in 1.0

Start with a question or a course goal. In a course, Vulkan shows one worked move at a time. Answer a prediction, ask why, or ask for a different example at the same point. **Start practice** opens a full-width task. **Lesson** keeps your unfinished work. The teacher records independent work, work with help and skipped exercises separately. [Live lesson guide](docs/live-sessions.md)

New connected courses default to **One step at a time**. After practice feedback, **Complete lesson** records completion. **Next lesson** advances when you choose it. **Course map** opens the route, references, saved exercises and formal quiz setup. Chapter endings also offer a quiz for that chapter. Saved and new connected courses open directly in the live teacher. Returning to the explanation keeps the practice draft. In a free session, **Make this a course** carries the conversation into planning. The offline preview uses six prepared courses. [1.0 evaluation and upgrade results](docs/v1-learning-evaluation.md)

## Install on macOS

Download the disk image from [GitHub Releases](https://github.com/nimapakyari/Vulkan-Tutor/releases/latest). Open it, drag **Vulkan Tutor** into **Applications**, then launch it. Choose the build matching your Mac. The app includes its Node.js runtime and opens in a standalone window. See the [desktop guide](docs/desktop.md) for system requirements, the first-launch steps for the community build, and how to open an existing workspace.

Open **Settings** to choose your AI provider and voice services. Vulkan can reuse a signed-in Codex CLI or the CLI included with ChatGPT for macOS. Select **File → Choose Data Folder** to open an existing Vulkan workspace with its courses and voice settings.

## Run Vulkan from source

Install **Node.js 24+** and npm, then run these commands in a terminal.

```sh
git clone https://github.com/nimapakyari/Vulkan-Tutor.git
cd Vulkan-Tutor
npm ci
npx playwright install chromium
```

On supported Linux distributions that need Chromium system libraries, replace the browser install command above with `npx playwright install --with-deps chromium`.

1. Sign in to the Codex CLI, or configure another provider below.
2. Run `npm run build` and `npm start`, then open [Vulkan](http://127.0.0.1:4391). Open **Settings** beside **New course** to pick the provider and model.
3. Enter what you want to learn. Two optional tools appear below your prompt. **Enhance prompt** suggests a rewrite you can undo. **Tailor my course** asks five questions and lets you review the answers before applying them.
4. Choose the course length and explanation depth. Open **Advanced** to override the automatic course mode, change the teaching language or exercise difficulty, or switch web search on or off.
5. Choose **Build course** to start with the prompt as written, or **Preview plan** to edit the outline first.

For full background generation, turn on **Settings → New courses → Build all lessons**. The server continues requested work when you close the browser.

Vulkan recognizes general English, IELTS Academic and IELTS General Training requests. Describe what you want to do and include a starting level or target when relevant. English courses share a vocabulary notebook. Depending on the goal, you can recall a phrase in a new context, repair a sentence, compare chart evidence or build and revise a paragraph from your own sentences. You can practise from a lesson or chapter and use timed section practice for Academic IELTS.

| Provider | Setup |
| --- | --- |
| Codex | Install the CLI and sign in with your own account. |
| OpenAI | Set `OPENAI_API_KEY`. Optionally set `ANY_OPENAI_MODEL`. |
| Anthropic | Set `ANTHROPIC_API_KEY`. Optionally set `ANY_ANTHROPIC_MODEL`. |
| OpenAI-compatible / Ollama | Set `ANY_COMPATIBLE_BASE_URL`, including `/v1`, and `ANY_COMPATIBLE_MODEL`. Add `ANY_COMPATIBLE_API_KEY` for endpoints that require it. |
| OpenClaw | Install and configure its CLI. Optionally set `ANY_OPENCLAW_MODEL`. |

Set environment variables in the shell before starting the app. For example, Ollama can use `http://127.0.0.1:11434/v1` and the name of a model you’ve already pulled. See the [provider guide](docs/model-adapters.md) for additional settings.

The connected app uses `.any-state/` by default and binds to loopback. Your chosen provider receives your prompt and the relevant learning context. The app is designed for one person on their own machine.

With **Search the web** on, Vulkan sends short topic queries to public services including [Purili](https://puri.li/developer), [GitHub](https://docs.github.com/en/rest/search/search#search-repositories), [Hacker News search](https://hn.algolia.com/api), Wikimedia and MIT OpenCourseWare. It reads selected public pages and project READMEs to compare practical examples with reference material. In **Preview plan → Course references**, you can check the selected links and any available dates, stars or votes. These counts reflect interest and can change. Turn search off to skip automatic lookups. Public HTTPS links in your request are still read separately.

### Voice services

Narration starts off on a new installation. Open **Settings → Voice services** to choose the teacher’s voice. Vulkan handles pacing and tone. Under **Advanced voice services**, choose text-to-speech and speech recognition independently. Automatic speech uses the local macOS voice for English when available, with browser voices available on other platforms and for other languages. Choose **Custom HTTP service** to use an installed engine, a local adapter you run alongside Vulkan, or an online service. Voice settings are stored in the workspace state directory. Set an optional environment variable such as `ANY_VOICE_TOKEN_MY_SERVICE` on the Vulkan server and enter its name in Settings to use a bearer token. Use an HTTP endpoint on loopback or an HTTPS endpoint.

- **Speech JSON** posts `input`, plus `model` and `voice` when supplied. **Plain text** posts UTF-8 text. Both send `Accept-Language` and expect playable audio with an audio content type.
- **Multilingual JSON** is for speech services that can return a single audio clip for a mixed-language sentence. It uses Speech JSON and adds an ordered `segments` array of `{text, language}` pairs when a phrase changes language. The service should trim silence at joins and preserve natural punctuation. For providers that accept only one language per request, keep **Speech JSON**.
- **Teacher voice** switches between **Female** and **Male** where supported. Supertonic 3 uses F5 and M5 at normal speed. Other services can keep their own identifiers. For an English-only engine, enable **Use this service for English only** so other languages use browser voices. If the custom speech service is unavailable, Vulkan reports the connection error. The reading controls stay hidden while narration is off.
- **Multipart transcription** posts `file`, `language`, and an optional `model`. **Raw audio** posts the browser's recording with its audio content type and optional `X-Voice-Model` header. Both send `Accept-Language` and accept JSON with a `text` property or a plain-text transcript. Your adapter can convert the recording to your engine's preferred format.
- With ASR configured, use the microphone in **New course**, a revision, a written exercise or a note. Finish to insert text at the cursor. Escape discards the recording. Only the hands-free conversation sends a finished turn automatically.
- In a speaking exercise, select **Transcribe recording** after recording. In **Ask Vulkan**, the microphone inserts a transcript into the editable question. Vulkan sends the audio or text only when you use the corresponding voice action.

### Optional Rust and Go execution

With a local Linux Docker engine running, pull either official compiler image to enable the matching language. Vulkan uses the pinned images from the local cache.

```sh
docker pull docker.io/library/rust:1.100.1-alpine3.24@sha256:18f976945a72e7862f00f6aa3b3c96e4abb0db4316dbb098498b0eb1b936c915
docker pull docker.io/library/golang:1.27.4-alpine3.24@sha256:70bd7ddea8b6cbe5d6943cde279d6b67feb10cc924fb9100d1d8757c1575b280
```

Compile and run single-file Rust or Go programs using the standard library. Each run uses a temporary non-root container with no network or access to host files, a read-only root filesystem, and a private in-memory scratch directory. The runner caps processor time, memory, processes and output. Use `ANY_CONTAINER_CODE=0` to disable Rust and Go execution. Python, JavaScript and SQLite run in the browser. SQL practice starts with an empty in-memory database on each run. You can inspect query results in a table and run checks on different inputs. The static preview shows the Rust and Go editor and source. [Docker run options](https://docs.docker.com/reference/cli/docker/container/run/) · [Rust image](https://hub.docker.com/_/rust/) · [Go image](https://hub.docker.com/_/golang)

Providers can stream plain text. Vulkan parses the plan and scene descriptions, renders built-in interactions locally and checks them in Chromium. A local model can use the same path. Its ability to follow the format, reason through examples and give accurate feedback determines how much of a lesson succeeds. If a practice scene fails its checks, the learner can continue reading and retry. Code exercises include an editor and tutor feedback.

## Inside a lesson

Select text and choose **Read selection** to listen. When local speech is available, the teacher can read English lessons automatically. Use **Audio** to mute the teacher separately from music. Newly authored lessons can include hidden spoken alternatives for formulas and technical terms. Existing lessons use their visible text. The voice comes from **Settings → Voice services**.

Vulkan plays a quiet ambient score that fades in gradually. Use the speaker button in the lesson toolbar to mute all app audio. The connected app remembers your choice. In **Settings → Sound**, choose Mira, Deep focus, Night air, or **By page**. Browsers that require a gesture start the score after your first interaction.

| Learn on your phone | Play a guitar phrase |
| --- | --- |
| <a href="docs/showcase/mobile.png"><img src="docs/showcase/mobile.png" width="228" alt="An English ticket-window exercise on a phone"></a> | <a href="docs/showcase/guitar.png"><img src="docs/showcase/guitar.png" width="530" alt="Guitar lesson with notation, tablature, tempo and a highlighted note"></a> |

**Unfold a model in 3D**

![Interactive 3D box with its faces halfway unfolded](docs/showcase/physics-3d.png)

| Build a reply and get an answer | Connect services in a system diagram |
| --- | --- |
| [![English conversation about a cancelled train showing a correct reply and the replacement bus](docs/showcase/english-conversation.png)](docs/showcase/english-conversation.png) | [![System design lesson with a completed, editable route from a booking API to a receipt queue and worker](docs/showcase/lesson.png)](docs/showcase/lesson.png) |

[See the full gallery and reusable interaction images](docs/showcase/README.md).

Ask about the current exercise in **Ask Vulkan**. Use **Review my answer** for feedback next to a submitted draft. Select **Saved → This lesson** to revisit earlier questions. Open **Course map** for progress, milestones and practice branches.

The default course opens on the first ready lesson. **Continue** prepares the next step when needed. With chapter delivery, use **Build chapter** when you reach a later chapter. **Add instructions** accepts requests for the current chapter or changes to the remaining course.

Open **Course map** to create a quiz. Use **Add lesson** next to a chapter to add one lesson to that chapter. Quizzes start with all ready lessons selected. Toggle individual numbers to choose any combination. At the end of a chapter you can also open an optional **Chapter practice** quiz. Chapter and course endings keep the next action and return buttons together. Optional chapter practice or follow-up topics appear immediately below the main actions.

Choose **Revise interactive** in **Course map** and describe what should change. If a lesson has several activities, choose the one to revise. Vulkan checks the replacement before showing it in the original activity slot.

Use **Saved** to open your course notebook. Notes and excerpts are grouped by chapter and lesson. Use **Ask Vulkan** on an entry to discuss it in the original lesson.

## Offline web preview

Open the [Vulkan web demo](https://vulkan-tutor.vercel.app/) to try it in your browser.

The preview opens in dark mode with six sample courses. Use the sun or moon button in the toolbar to switch themes on the dashboard or during a lesson. The full app remembers your choice. The demo resets to dark when you refresh.

- **English for a Train Journey** covers buying tickets, reading platform changes, asking for an alternative, and writing a delay update.
- **English When Plans Change** lets you build a reply to a cancellation, match booking phrases, and listen for a change in the journey.
- **Practical Programming** includes an editable system diagram, JavaScript tests, a request queue, decision trees, a neural network, and binary search.
- **How We Observe the Sky** explores orbital motion, refraction, outliers, and the phases of the Moon.
- **Explore Solids in 3D** lets you slice a sphere, orbit a model, and unfold a box into a net.
- **First Steps on Guitar** lets you play notes from a score and tablature, find the same pitch on two strings, and hear how rests change a phrase.

The preview runs without an AI account, API key, or database. Turn on **Browser narration** in Settings to try a voice installed on your device. Progress, drafts, the voice setting, and tutor messages last until you refresh. Ask Vulkan shows a sample reply. Connecting a provider unlocks course creation, live tutoring, saved items, and chapter assessments in the full app.

To run the preview locally, install the project dependencies with `npm ci`, then run:

```sh
npm run build:preview
npm run preview:offline
```

Open the local address printed in the terminal. To host the preview on Vercel, import the repository and use **Node.js 24.x**. The project configuration builds the preview and serves `dist-preview/`. Leave environment variables empty.

## Develop

Run `npm run dev` for the development server. The course engine, interaction engine, adapters and UI have independent build commands. The architecture guide lists their entry points. To reproduce CI from a fresh checkout, follow the commands in the contributing guide.

[Scene engine development and connected preview](docs/scene-engine.md) · [Interface system](DESIGN.md)

<img src="public/vulkan-mark.png" width="40" height="40" alt="The liquid-glass Vulkan mark">

Maintained by Nima.

[Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
