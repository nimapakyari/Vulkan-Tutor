# Vulkan — Interactive AI Tutor

**Turn something you want to understand into a course you can work through.**

[Download Vulkan 0.3.0 source](https://github.com/nimapakyari/Vulkan-Tutor/releases/tag/v0.3.0) · [Release history](CHANGELOG.md)

Vulkan turns a learning goal into an editable English lesson plan. Work through examples, run code, move a model, or write a response and ask a tutor for feedback. Lessons, progress, and saved notes live in a local SQLite database.

![Vulkan dashboard with a fresh set of sample courses](docs/showcase/dashboard.png)

## Try it locally

Install **Node.js 24+** and npm, then run these commands in a terminal.

```sh
git clone --branch v0.3.0 https://github.com/nimapakyari/Vulkan-Tutor.git
cd Vulkan-Tutor
npm ci
npx playwright install chromium
npm run demo
```

Open [the demo](http://127.0.0.1:4391) to explore 12 sample courses. The demo runs without an account or API key and stores its database in `.demo-state/` by default.

On supported Linux distributions that need Chromium system libraries, replace the browser install command above with `npx playwright install --with-deps chromium`.

## Make it your tutor

1. Sign in to the Codex CLI, or configure another provider below.
2. Run `npm run build` and `npm start`. Open **Settings** beside **New course** to pick the provider and model.
3. Enter what you want to learn. Choose **Build course** to start immediately, or **Preview plan** to edit the outline first. By default the local server finishes every lesson, even with the browser closed. Turn off **Settings → New courses → Build all lessons** to prepare lessons as you study.

| Provider | Setup |
| --- | --- |
| Codex | Install the CLI and sign in with your own account. |
| OpenAI | Set `OPENAI_API_KEY`. Optionally set `ANY_OPENAI_MODEL`. |
| Anthropic | Set `ANTHROPIC_API_KEY`. Optionally set `ANY_ANTHROPIC_MODEL`. |
| OpenAI-compatible / Ollama | Set `ANY_COMPATIBLE_BASE_URL`, including `/v1`, and `ANY_COMPATIBLE_MODEL`. Add `ANY_COMPATIBLE_API_KEY` for endpoints that require it. |
| OpenClaw | Install and configure its CLI. Optionally set `ANY_OPENCLAW_MODEL`. |

Set environment variables in the shell before starting the app. For example, Ollama can use `http://127.0.0.1:11434/v1` and the name of a model you’ve already pulled. See the [provider guide](docs/model-adapters.md) for additional settings.

The connected app uses `.any-state/` by default and binds to loopback. Your chosen provider receives your prompt and the relevant learning context. When web research is on, Vulkan sends a bounded topic query to public reference services. The app is designed for one person on their own machine.

Providers can stream plain text. Vulkan parses the plan and scene descriptions, renders built-in interactions locally and checks them in Chromium. A local model can use the same path. Its ability to follow the format, reason through examples and give accurate feedback determines how much of a lesson succeeds. If a practice scene fails its checks, the learner can continue reading and retry. Python and JavaScript exercises support local execution inside the lesson. Other programming languages have an editor and tutor feedback.

## Inside a lesson

The speaker button on the dashboard and in lessons controls all app audio. In **Settings → Sound**, select Mira, Deep focus, Night air, or the preset that follows the page. Vulkan enables its browser-generated score by default and remembers when you mute it. Browsers that require a gesture for audio start the score after your first interaction.

<p>
  <img src="docs/showcase/lesson.png" width="560" alt="A system-design lesson with movable blocks and data routes">
  <img src="docs/showcase/mobile.png" width="268" alt="An interactive gravity lesson framed in a phone mockup">
</p>

<p>
  <img src="docs/showcase/previews/orbital-period.png" width="412" alt="An orbit with a radius of two astronomical units and a period of 2.83 years">
  <img src="docs/showcase/previews/request-flow.png" width="412" alt="A booking request traveling from the web app to the API, reservations database and job queue">
</p>

<img src="docs/showcase/previews/guitar-score.png" width="828" alt="A playable guitar phrase in standard notation and tablature">

[See the full gallery and transparent interaction assets](docs/showcase/README.md).

Select the animated orb to open the lesson tutor. **Review my answer** opens the same conversation with your submitted draft and its feedback. You can ask a follow-up there or return after closing the lesson. The header shows the lesson number and title. Close the tutor with its close button or Escape.

Use **+** in the lesson toolbar to create a quiz or add lessons. Quizzes start with all ready lessons selected. Toggle individual numbers to choose any combination of lessons. At the end of a lesson, **Complete and continue** opens the next ready lesson. If it is still building, you can mark the current lesson complete and continue when it is ready.

## Develop

Run `npm run dev` for the development server. To reproduce CI from a fresh checkout, follow the commands in the contributing guide.

Maintained by Nima.

[Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
