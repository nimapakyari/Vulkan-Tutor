# Vulkan workspace

## Where files belong

| Path | Contents |
| --- | --- |
| `src/`, `shared/`, `server/` | Application UI, contracts and renderers used by real courses. |
| `previews/storybook/` | Public component galleries and hand-authored sample interaction data. |
| `previews/offline/` | Public offline demo and its synthetic courses. |
| `.demo-state/` | Ignored local work, including trial interactions, one-off tests, seed scripts, screenshots, traces, and demo databases. Use a named subfolder per task. |
| `.any-state/` | Ignored learner data for the connected app. Treat this directory as user data. |

## Previews and verification

- Put experiments and one-off verification scripts in `.demo-state/`. Add a tracked example only when it belongs in a public gallery or the offline demo, and use synthetic, reviewable data. Use the existing compiler and UI components to preview a real interaction.
- Use a separate `ANY_STATE_DIR` under `.demo-state/` for each disposable server. With `ANY_DEMO=1`, the default is `.demo-state/connected/`. Existing browser tests create and clean up an isolated database under `.demo-state/e2e/`. Their reports and traces go to `.demo-state/e2e/results/`.
- Keep learner databases, generated personal courses, chats, notebooks, account data, keys, and any exports or screenshots containing them out of commits, public galleries and static build directories. Run `git diff --cached --name-status` before committing and check the staged files for private data and temporary output.
- Keep ad hoc tests and their outputs local. Update tracked regression tests only when the task calls for it. Run the existing suites where they apply.
- `npm run storybook:build` writes to `.demo-state/builds/storybook/`. `npm run showcase:capture` writes to `.demo-state/showcase/`. Use the capture command with `-- --docs-assets` only when intentionally refreshing the public documentation assets.
- Stop any local preview processes using `.demo-state/` before clearing it. Preserve any demo courses the user still needs. The default learner database is stored separately in `.any-state/`.
