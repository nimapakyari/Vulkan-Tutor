# Interactive scene engine

## Product goal

Vulkan builds complete courses across subjects. Each course brings together instruction, exercises, questions, and a tutor. An exhibit gives the learner something they can observe, change, compare, or solve where doing so helps meet the lesson objective.

| Learning action | Exhibit |
| --- | --- |
| Inspect details in a real object or place | A sourced image with selectable features, or a spatial model when depth and viewpoint matter |
| Compare measurements or explore a relationship | A chart with units, readable scales, and controls tied to the data or model |
| Follow change over time or a sequence of events | A timeline or demonstration with visible steps |
| Practise a procedure | A model with usable controls, connected outcomes, and a check the learner can reach |
| Write, recall, or discuss | An appropriate response, review, or vocabulary activity in the same lesson layout |

The course plan identifies the subject, visual medium, learner action and observable result. A domain-specific simulation, a trusted asset, and reusable chart or timeline components can supply an exhibit. Composition is reserved for shapes, behavior and presentation that those components cannot express. Record model calls and elapsed generation time separately from browser validation. Use any additional model work where it can change an observable learner outcome or repair a concrete failure.

Each general scene receives its lesson's objective, learning phase, depth and prerequisites, along with the requested course depth. The plan names the inputs and interaction affordances essential to the current lesson. The engine verifies that the authored scene provides them. The plan can point to an earlier lesson's verified exhibit in the same course. It can reuse a matching view and controls with a fresh activity instance. If the lesson needs a different action or challenge, the earlier scene can supply context for a new verified version. An unavailable source leaves the lesson free to build its own scene.

An acceptance review checks readability and stage use on phone and desktop, whether controls change the intended visual, whether feedback matches the scene state, and whether an exercise has a reachable solution. Representative live courses should include charts, timelines, vocabulary or writing, an image with direct inspection, and spatial or procedural models. Scientific and historical claims need appropriate evidence for the subject. Visual polish and teaching fit also require direct review of the rendered exhibit.

The course reader renders a scene in the same activity slot as existing exercises. The static preview shows the reader in two subject-specific courses. Run Storybook to browse individual interactions, or use connected generation to build a course with spatial and procedural exhibits.

## Choosing reusable interactions

Choose the operation the learner needs to practise. A complete worked explanation may stand alone. Add a second activity only for a different decision or skill. The planner sees a short menu. The lesson writer receives the relevant contracts, and the renderer checks and runs the declared data.

| Family | What a learner can do | Different uses |
| --- | --- | --- |
| `network-lab` | Follow visits and inspect a queue or stack, compare routes, connect or cut links, find bridges, match pairs, assign groups | Message propagation, transit costs, scheduling |
| `move-lab` | Swap, partition, merge, restore a heap, select a pair or find an increasing subsequence | Ordering instructions, combining sorted records, priorities |
| `field-lab` | Paint a transformation, combine masks, grow regions, apply a local rule, find a patch or navigate a grid | Textile patterns, image filters, robotics |
| `constraint-lab` | Budget, compare tradeoffs, isolate one variable or choose supporting evidence | Project planning, experiments, reading an argument |
| `rule-lab` | Assemble a sequence of operations and inspect its effects on two inputs | Converting units, reordering text, mapping labels |
| `cascade-lab` | Change an input and predict downstream values through linked stages | Nested calculations, sequential decisions, data processing |

Keep the task, visible controls and underlying data consistent. For a route where fewer hops should cost more, set `goal.contrast` to true. The compiler rejects ties that would erase the distinction. The cost shown on success comes from the chosen edges. Sequential boards support scrubbing after a correct attempt. Trying another traversal start during review leaves the graded response intact.

Use a composed scene when depth or moving a part exposes the relevant detail. Attach a drag handle to an actual part and provide a named control for keyboard use. A flat drawing is enough when depth adds no information. See [board examples](../previews/storybook/stories/boardExamples.mjs) and [composed examples](../previews/storybook/stories/composedExamples.mjs).

## Run locally

```sh
npm ci
npm run build:preview
npm run preview:offline -- --port 4419 --strictPort
```

Open the [sample course library](http://127.0.0.1:4419/). To browse standalone interactions, run `npm run storybook` and open the gallery from the Storybook sidebar.

For connected generation, build the connected app and use a separate state directory. Choose a configured provider in Settings and request an interactive diagram, mathematical model, staged demonstration, or 3D exhibit.

```sh
npm run build
mkdir -p .demo-state
vulkan_scene_state=$(mktemp -d .demo-state/scene-preview.XXXXXX)
ANY_SCENE_ENGINE=1 ANY_STATE_DIR="$vulkan_scene_state" PORT=4420 npm start
```

Open [the connected app](http://127.0.0.1:4420). The scene engine is the default path for general visual exhibits. The planner can also choose a specialist tool for activities such as language practice or music.

## Runtime and assets

[SceneSpec](../shared/contracts/sceneSpec.ts) describes geometry, assets, parameters, formulas, available connections and optional steps. [Scene state](../shared/practice/scene/state.ts) handles user input and timeline playback. Computed values and connection signals are shared across renderers, so the scripted connection and a manual connection produce the same result.

[The compiler](../server/modules/practice/scene/artifact.mjs) validates the spec and creates a bootstrap for the existing sandbox. [The renderer](../shared/practice/scene/renderer.ts) loads the local activity bundle and mounts SVG or WebGL. The normal generation job verifies the rendered activity before publishing a version to SQLite. With a projection fallback, the UI and the validator report which renderer actually ran. A scene that requires native 3D is verified against WebGL.

[The recipe registry](../server/modules/practice/recipeRegistry.mjs) connects each built-in recipe's data contract, model directions, renderer, and module ownership. Each renderer supplies its behavioral checks with the rendered activity. Planning, recipe parsing and repair use the same list of active tools. Visual recipes can occupy the side column in wider lessons. The [scene affordance catalog](../shared/contracts/sceneAffordances.ts) supplies the course contract and authoring directions for tools inside a general scene.

Browser verification exercises required adjustable inputs and checks that they change the drawn scene. It also checks each step in a generated demonstration for a visible change, and confirms that Back and Reset restore the corresponding state. If one scene in a new lesson fails, a verified sibling can still publish in its original slot. The learner can retry the failed slot independently. Draggable parameters without an input have a compact alternate adjustment panel. For a small collision between static labels, the engine can try a limited adjustment and rerun verification before spending another model call.

Native 3D scenes can use `view` presets for front, side, top, or three-quarter framing. The renderer fits visible geometry to the viewport and provides studio reflections and shadows. For demonstrations about light itself, `lighting: "scene"` uses the authored lights with a neutral visibility fill that casts no shadow. Set `lightType: "directional"` when the authored rays are parallel. The source position relative to the scene origin sets their direction. A `"point"` light shines from its position and its intensity falls with distance. A manual camera remains available for a particular shot. If the browser finds that the visible object is off-screen or too small, verification can retry by fitting the object while preserving the explicit viewing direction.

`revolve` takes ordered radius and height pairs. A bounded angular sweep can expose a section, and closed solid profiles get cut faces. `tube` takes a bounded centerline and radius. These support parameter-driven geometry in WebGL with no added asset package. A box can declare a small bevel while keeping its authored dimensions.

[The bundled asset catalog](../shared/contracts/sceneAssets.ts) contains The Bedroom, a schematic hinge and an original breadboard. [The board layout](../shared/contracts/breadboard.ts) defines the stable socket coordinates and five-hole conductor groups. The compiler derives the board’s connectivity from that definition. The demonstration uses fixed component leads and a selected set of wireable sockets. Its LED follows continuity, polarity and short-circuit conditions for that circuit. Formula editing accepts bounded numeric expressions, including named parameters. A draggable point can write back to a parameter through its authored coordinate mapping.

For photo inspection, the engine can load a licensed reference from its image lookup and supply the actual image to a vision-capable authoring provider. The renderer uses the same image, and its visible markers have to be directly selectable. For checks, the author provides an example of a successful path using scene controls. The compiler tests that path before publishing the exercise and removes it from the learner-facing scene.

A `data-chart` node accepts labeled series and numeric pairs. Its line, point and grouped bar views share axis scales and a responsive legend. A plotted value can also bind to a scene parameter for an explicitly modeled scenario. Formula graphs continue to use `graph`. A `timeline-lab` can display dates, evidence and consequences along with an optional licensed visual for a selected event. The lookup requires a specific subject and preserves attribution when it finds a matching file. An event keeps its written evidence when it has no matched image.

Use the `histogram` form of a bar data chart to group raw observations into numeric intervals. Each bin includes its lower bound. Only the final bin includes its upper bound. A range parameter can change the width for every group on the same axis. Readers can select a bin and inspect its count and contributing observations. With summary enabled, the engine computes the mean, median, range and interquartile range from the full sample. Quartiles use the medians of the lower and upper halves, excluding the middle observation when the sample size is odd. On a regular numeric chart, a series can override the default mark to put observed points and a fitted line on shared axes.

The planner requests a behavior through the scene intent's `affordances`. Within one scene, the author can combine the corresponding tools as long as each action contributes to the lesson.

| Behavior | Scene contract |
| --- | --- |
| Compare aligned views, toggle layers, or magnify a detail | `interactions.compare`, `interactions.layers`, `interactions.magnifier` |
| Measure between two chosen points and calibrate a scale | `interactions.ruler` with an optional known `calibration` length and its unit |
| Draw a prediction and reveal the reference | `interactions.prediction` with coordinates normalized to the drawing |
| Inspect a range of data | `data-chart` with a `brush` and live statistics |
| Run trials, mark a moment, or divide a total | `interactions.trials`, `interactions.moments`, `interactions.allocation` |
| Compare two decisions under shared conditions | `interactions.branches` with one adjustable decision and readings computed by the same model for both paths |
| Expose an interior or open a box into its net | `interactions.crossSection` or an `unfold-box` node in native WebGL |
| Find a counterexample or diagnose a fault | A visible starting state with an authored condition and a verified solution path |

Required behaviors are checked during generation before the normal activity can publish. For example, the browser checks that a drawing appears before the learner reveals the reference, that an allocation preserves its total, and that six hinged faces really end in one plane. A repaired scene goes through the same checks.

In a 3D scene, graph and data-chart nodes render in separate companion panes. A graph can sample a named derived value with `binding: { value, input }`, and its `cursor` can update the same input used by the model. Optional `measurements` show labeled results with units. The panes share one state, sit beside each other at wide reading widths, and stack at phone widths. If a checked input moves a growing model outside the frame, verification can rebuild the framing from measured world bounds and keep one camera scale during the interaction.

A `globe` node uses [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) land geometry from [World Atlas](https://github.com/topojson/world-atlas). Author teaching markers with latitude and longitude and put observations in the part inspector. The 1:110m data is for world-scale geography.

## Verification

```sh
npm run build
npm test
npm run test:e2e -- --project=chromium tests/e2e/composed-scenes.spec.ts tests/e2e/scene-recipes.spec.ts
ANY_TEST_WEBKIT=1 npm run test:e2e -- --project=webkit tests/e2e/composed-scenes.spec.ts tests/e2e/scene-recipes.spec.ts
```

Tests exercise the course HTTP route with a deterministic provider and load real scenes through the activity sandbox. [Storybook](../previews/storybook) and the [showcase fixtures](../previews/offline/showcase.mjs) supply reviewable examples for visual checks. Production readiness still depends on a broader live-model quality panel and assets beyond the bundled catalog.
