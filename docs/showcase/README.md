# Vulkan showcase

The dashboard, lesson, and mobile screenshots show sample courses in the static web preview. The isolated interaction PNGs have transparent backgrounds for reuse.

- [Dashboard](dashboard.png)
- [Teaching screen with a system-design canvas](lesson.png)
- [Mobile lesson in a phone mockup](mobile.png)

| Interaction | What you can do in the app |
| --- | --- |
| [Guitar notation](isolated/guitar-score.png) | Follow a phrase through the score, TAB and playback. |
| [Painting palette](isolated/painting-palette.png) | Sample colors in Vincent van Gogh’s *The Bedroom*. [Reproduction and rights](https://commons.wikimedia.org/wiki/File:Vincent_van_Gogh_-_The_Bedroom_-_1926.417_-_Art_Institute_of_Chicago.jpg) |
| [Color contrast](isolated/color-audit.png) | Compare measured contrast for body text and action labels. |
| [System design](isolated/request-flow.png) | Drag service blocks, add a queue, and follow data through the connections. |
| [Mean and median](isolated/mean-and-median.png) | Move an outlier on a dot plot and watch both summaries update. |
| [Triangle geometry](isolated/triangle-geometry.png) | Move each vertex freely and watch the area update. |
| [Orbital period](isolated/orbital-period.png) | Change the radius and see how long a year would last. |
| [Refraction](isolated/refraction.png) | Turn a ray at the glass–air boundary and find the critical angle. |
| [UX alignment canvas](isolated/layout-canvas.png) | Move content and action blocks and measure their alignment. |
| [Language and audience](isolated/audience-and-tone.png) | Write the same request for two audiences and compare your draft with examples. |

With Chromium installed, run `npm run build:preview` and `npm run showcase:capture` to capture the gallery in `.demo-state/showcase/`. Add `-- --docs-assets` when you intend to refresh the published screenshots. Add `--readme` after that flag to render only the three interaction previews used in the project README.
