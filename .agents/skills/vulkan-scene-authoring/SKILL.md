---
name: vulkan-scene-authoring
description: Design and verify educational Vulkan exhibits with SceneSpec, SVG and Three.js. Use for 3D construction, asset-backed inspection, model-linked plots, spatial measurement, or timeline-driven scene authoring in Vulkan.
---

# Vulkan scene authoring

Write down what the learner should observe, what they will do, and what will visibly change. Reuse the smallest set of scene behaviors that makes that relationship observable. Start with a clear first frame, then give the learner a reason to orbit, examine a layer, adjust a value, or step the timeline. Use an exercise goal for an answer the scene can actually verify.

## Choose the representation

- Pick a source photograph and inspectable marks when the lesson depends on the appearance of a real object. Pick native 3D when depth, occlusion, orientation, assembly, or surface shape matters. Use a labeled approximation when authoritative dimensions or geometry are unavailable.
- Use one spatial model and a companion `graph` or `data-chart` pane when the learner connects physical change to evidence. Keep units consistent. Use a graph binding for a calculation and a chart series for observed values. Use chart inspection for an exact sample and a chart brush for a selected interval.
- Keep an exploration complete in its first view. Use a timeline for meaningful transitions the viewer can interrupt or replay. Reserve numeric controls for inputs with a visible effect. Prefer one direct manipulation and a keyboard equivalent over a row of unrelated controls.

## Construct and frame 3D

- Reuse a supported GLB for a specific artifact and confirm named parts in the asset catalog. Use primitives for recognizable volumes, a beveled box for manufactured parts, `tube` for a round path, `revolve` for an ordered radius/elevation profile, and `surface` for parameterized geometry. A reduced revolution sweep can show the cut section of a supported solid profile.
- Use a group at each hinge pivot, with child faces offset in local coordinates. Bind rotation to a single input for reversible motion. Prove the connected edges in the folded and open positions before showing intermediate frames.
- Use `interactions.crossSection` for a moving plane through actual geometry and `unfold-box` for the six hinged faces of a rectangular solid. Both require native WebGL. Use color on the removed surface's cut face only when it makes the interior easier to read.
- Give objects names and descriptions at the useful inspection granularity. Default to the fitted camera, pick the angle that reveals the relationship, and enable orbit when another side adds information. Use studio lighting for shape and material. Use scene lighting when the lesson is about light. Keep labels readable at phone width and limit in-view text to the detail that needs it.
- Model physical structure and behavior independently of presentation. A conducting terminal is a declared endpoint in a trusted group. The line that draws a wire represents the resulting connection. Let a scene display conditions such as continuity without claiming electrical quantities the model cannot calculate.

## Make measurements meaningful

- Use `distances` for two authored references bound to the model. Display a unit in `measurements` and verify the reading against actual world geometry after the target moves. Use `interactions.ruler` when learners choose both points. Its `scale` converts one model unit to the display unit. Leave the display in scene units for illustrative geometry.
- Use `ruler.calibration` when learners should establish the scale from a visible reference. For a live comparison between decisions, use `interactions.branches` with readings from the same model and one changing parameter. Use a compare wipe for aligned visual evidence.
- Confirm the first frame and the changed frame with the same renderer. Test SVG and native WebGL separately. A projected fallback can preserve an explanation and viewing controls. Check a surface-picked ruler with WebGL and a planar ruler with SVG.
- Start from the shared [contract](../../../shared/contracts/sceneSpec.ts), [rendering entry point](../../../shared/practice/scene/renderer.ts), and [engine notes](../../../docs/scene-engine.md). Check [reusable fixtures](../../../scripts/scene-engine-fixtures.mjs) before writing an exhibit from scratch. Review both pointer and keyboard use. Report the visible action and result, including which renderer ran.
