# Contributing to Vulkan

Fork the repository, create a branch, and run `npm ci` with Node.js 24 or later. Use `npm run demo` to try the app with synthetic courses. Use `npm run dev` for a hot-reloading client connected to the provider available on your machine.

From a fresh checkout with dependencies installed, run the checks in this order. The build prepares the offline activity libraries used by the scene tests. Browser tests create a temporary database.

```sh
npm run build
npx playwright install chromium
npm test
npm run test:e2e
npm run storybook:build
```

CI also tests WebKit. Install it with `npx playwright install webkit` and set `ANY_TEST_WEBKIT=1` when running the browser suite. On a minimal Linux system, use `npx playwright install --with-deps chromium webkit`.

Use a small, synthetic example when you report a bug or add a fixture. Keep API keys and personal course databases on your machine. The screenshot generator always uses a separate temporary demo database.

For a pull request, describe the learner-visible change and how you checked it. Include a screenshot for a visual change or an example input and expected output for a change to generation. When adding an asset, record its source, license and any required attribution.

Reusable React controls live in `src/components/ui`. The shadcn CLI resolves `@/components/ui` to this folder through `components.json`. Component utilities use Tailwind v4 and the shared colors in `src/theme.css`; the app shell and lesson layouts use the existing global styles.

Scene recipes live in `shared/contracts/scene.ts`. Their renderers live in `server/modules/practice/`. Keep the learning action keyboard-accessible and use the runtime’s built-in checks so a new scene can be exercised at both desktop and mobile sizes. See the [architecture guide](docs/architecture.md) for the rendering and provider boundaries.

Vulkan is licensed under MIT. Installed dependencies retain their own licenses. The included reproduction of Vincent van Gogh’s *The Bedroom* is public domain. The [asset notes](docs/architecture.md) link to its source and rights.

## Versioning

The package manifest is the release version, and the dashboard reads it directly. Run `npm version <patch|minor|major> --no-git-tag-version` and include both package files in the release commit. For releases before 1.0, use a minor version for a substantial update.

Update [CHANGELOG.md](CHANGELOG.md) and the version in the README's release link and clone command. Run the build, test suites and Storybook build from a clean checkout. After the release commit passes the checks on `main`, tag that commit with the manifest version prefixed by `v` and publish a GitHub Release from that tag. GitHub provides source archives for the release.
