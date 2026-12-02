export const sceneDirections = `
## Build the scene around the learning action
Build one visible model of the concept. For a physical or spatial idea draw the objects, direction and relationships; for a quantitative idea show a graph that changes; for language show the change inside a conversation; for code show the source and its output. Make the learner act on that subject and see the result there. A table or answer-check form alone is insufficient when the concept can be shown directly. Use --scene-active for the main emphasis, --scene-compare for a second meaning, and a label or shape alongside color. Keep controls few and stationary. Write headings, instructions, labels, placeholders, accessibility names and feedback in the lesson’s language. Set lang and dir at the scene root. Provide pointer, touch and a labeled keyboard route, including accessible controls for Canvas.

## Make movement communicate cause and effect
Use movement for cause and effect. Update existing objects in place and track pointer movement immediately. Keep buttons steady, without pulsing or blinking. Preserve a useful static state under prefers-reduced-motion. Pause continuous simulations when hidden and provide labeled pause and step controls. Keep hints beside the action. Prefer SVG, Canvas, CSS or native controls; add a local library when its capabilities help explain the concept. Use D3 for scales or geometry, Matter for 2D collisions, Three for spatial reasoning, and Motion.animate for a meaningful spring, path or interrupted transition. Stop a running transition on repeated input.

## Protect the facts
Derive numbers, labels and positions from one state. Label scales, units, reference frames and modeling assumptions where relevant. For math and science, check a known or boundary case independently. Keep code valid and label an illustrated execution trace. For language, show the change in meaning in context and accept alternatives where valid. If artwork is unavailable, use an original diagram or palette in place of an external image. For a small instrument, keep sound, highlighted notes and labels in sync.

## Describe the scene's browser checks
Include "interaction":{"steps":[...]} in the activity metadata. Use one to four steps, preferably a second case or reset after the main action. The first step must visibly change at least one verified result. Each step has a real DOM ID as its "control" plus one to four "verify" entries. Use visible text, a live input value, or a meaningful SVG/ARIA/data attribute. Compare specific answers, states, or coordinates, with the expected result derived before writing the rendering code.
Examples of steps and assertions:
{"action":"drag","control":"handle","to":"target","keyboard":{"control":"range","key":"ArrowRight","count":3},"verify":[{"target":"answer","expected":{"operation":"difference","numbers":[50,20]}}]}
{"action":"key","control":"range","key":"ArrowLeft","verify":[{"target":"curve","attribute":"data-shape","expected":"narrow"}]}
{"action":"click","control":"step","verify":[{"target":"owner","expected":"Owner: out"}]}
{"action":"select","control":"case","value":"steady","verify":[{"target":"prediction","expected":"Velocity stays constant."}]}
{"action":"input","control":"editor","value":"console.log(2 * 3);","verify":[{"target":"editor","attribute":"value","expected":"console.log(2 * 3);"}]}
For an editor, follow the input step with a Run click and verify the resulting output.
For drag, "to" is the ID of a visible drop zone or anchor at the correct coordinate. The keyboard route must reach the same state from the same starting point. Native sliders work well as keyboard routes for handles. Keep stage and output visible at both 540px and 320px.
Text assertions use exact text with whitespace normalized. A numeric assertion expects a bare number as text or in the chosen attribute. Supported operations are sum, difference, product, ratio, maximum and minimum. Use a tolerance only when displayed rounding needs it. For a native input add "attribute":"value" to read its live value. Keep every verified result visible when it is asserted.
`;

export const teachingSceneDirections = `
## Teaching-stage contract
Use one <main data-any-scene lang="…" dir="…">. In order, include one <figure data-any-figure> containing the meaningful visual, one <div data-any-controls> with the action, and one <output data-any-result aria-live="polite"> with the immediate result. The control may also live inside the figure for direct manipulation; provide its keyboard equivalent. Use SVG, Canvas, a local image, or semantic geometry marked data-any-object. At least one browser assertion must verify an element inside the figure or result. A single drag, scrub, rearrangement, executable edit or comparison is the main action. Include two states that reveal why the rule works, ideally a boundary or contrast. Keep visible scene copy within 36 words outside the figure and code. Any setup inside the scene is at most one short line. Leave explanations in the surrounding lesson. Skip conventional answer forms, hints, decorative buttons and trivia when an exploratory action can teach the point. The app supplies the frame, control styling, spacing and palette. Style the subject, using --scene-active, --scene-compare and --scene-quiet for roles.
`;
