# Contributing to Vulkan

Fork the repository, create a branch, and run `npm ci` with Node.js 24 or later. Use `npm run dev` for a hot-reloading client connected to the provider available on your machine.

From a fresh checkout with dependencies installed, run the checks in this order. The build prepares the offline activity libraries used by the scene tests. Browser tests create a temporary database.

```sh
npm run build
npx playwright install chromium
npm test
npm run test:e2e
npm run storybook:build
npm run build:preview
npm run test:offline
```

CI also tests WebKit. Install it with `npx playwright install webkit` and set `ANY_TEST_WEBKIT=1` when running the browser suite. On a minimal Linux system, use `npx playwright install --with-deps chromium webkit`.

The offline smoke tests run the static preview and block external requests. When changing a demo course, keep its fixtures synthetic and run the offline tests after rebuilding `dist-preview/`.

Use a small, synthetic example when you report a bug or add a public fixture. Keep local scripts, experiments, screenshots and demo databases under `.demo-state/`. See [the workspace rules](AGENTS.md) for directory ownership and what belongs in Git.

For a pull request, describe the learner-visible change and how you checked it. Include a screenshot for a visual change or an example input and expected output for a change to generation. When adding an asset, record its source, license and any required attribution.

Reusable React controls live in `src/components/ui`. The shadcn CLI resolves `@/components/ui` to this folder through `components.json`. Component utilities use Tailwind v4 and the shared colors in `src/theme.css`; the app shell and lesson layouts use the existing global styles.

Scene recipes live in `shared/contracts/scene.ts`. Their renderers live in `server/modules/practice/`. Keep the learning action keyboard-accessible and use the runtime’s built-in checks so a new scene can be exercised at both desktop and mobile sizes. See the [architecture guide](docs/architecture.md) for the rendering and provider boundaries.

Vulkan is licensed under MIT. Installed dependencies retain their own licenses. The included reproduction of Vincent van Gogh’s *The Bedroom* is public domain. The [asset notes](docs/architecture.md) link to its source and rights.

## Versioning

The package manifest is the release version, and the dashboard reads it directly. Run `npm version <patch|minor|major> --no-git-tag-version` and include both package files in the release commit. For releases before 1.0, use a minor version for a substantial update.

Update [CHANGELOG.md](CHANGELOG.md). Run both application builds, the test suites, and the Storybook build from a clean checkout. After the release commit passes the checks on `main`, tag that commit with the manifest version prefixed by `v` and publish a GitHub Release from that tag. GitHub provides source archives for the release.

For macOS release assets, build the disk image and checksum for each supported architecture with `npm run package:mac -- arm64` and `npm run package:mac -- x64`. See the [desktop guide](docs/desktop.md#build-a-disk-image) for signing and notarization.
