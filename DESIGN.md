# Vulkan interface

Vulkan is a light study workspace. The dashboard opens with a quiet animated field, the New course button and its adjacent Settings button. Courses share one searchable shelf. Subject illustrations help readers recognize them. Each card can propose edits or start a linked course. The reading column brings explanations, questions and interactive exercises together.

## Color and material

The cream app canvas is `#f7f1e7`, the reading surface is `#fbf6ed`, and the main text is `#202b3c`. Primary blue `#285889` marks actions, while pale blue `#e5f1fc` marks selection. Teal signals a correct answer or completed lesson. Amber introduces a hint or sample. Rose marks an error or a destructive action. Diagrams use color to represent their own data.

Apply the fine, static grain as a background on the dashboard, lesson and dialog surfaces. Respect system settings for reduced transparency and higher contrast. Use translucent glass for navigation, the composer and dialogs, with a solid cream surface for reduced transparency.

Use Rethink Sans for headings and Manrope for reading, controls and metadata across the app and embedded exercises. Use responsive sizes for hierarchy, system fallbacks for Persian and Arabic scripts, and specialized type for code and formulas. The shared tokens live in [src/theme.css](src/theme.css).

## Layout and behavior

Keep primary and secondary actions close enough to scan together. Writing review and sample controls share a group. Turn navigation stays together and wraps as a group when space runs out. Keep interactive controls at a 44 px touch height where the control can be a separate target. Keep reading lines and instrument strings directly manipulable at their natural size. Keep the question composer at the bottom of the tutor panel. Align exercises and tables to the lesson text. Let figures use the available width up to their shared size limit and keep controls on the leading edge. Tables that exceed the column scroll inside their own frame. Draw focus inside writing fields and preserve the reading position when feedback grows or shrinks.

Place scene playback and reset directly under the figure. Playback sits on the leading edge and reset on the trailing edge. Keep those positions while a demonstration plays, pauses, or ends. Reveal supplemental part choices on request and place step explanations below the controls.

Dashboard return, the lesson picker and lesson actions share the reading column’s edges. Build controls live inside the lesson picker. Its last row shows the lesson being prepared, with a quiet shimmer when motion is enabled. The lesson picker expands below its trigger. Selecting a lesson focuses its heading. Dismissing the menu returns focus to the trigger. On phones, the lesson number and next arrow share one row with the return button and a menu for lesson actions. The tutor floats over the lesson in the bottom corner. Mobile dialogs use bottom sheets with internal safe-area padding and an independently scrolling body. The quiz keeps its action footer within reach and lets learners toggle lesson numbers independently. The Settings dialog groups the AI provider and model separately from motion, transparency and reading size.

The dashboard uses the Apache 2.0 Paper Shaders Gem Smoke component with a light blue palette. Generation changes its movement. Reduced motion keeps it still, and the animation pauses offscreen. Use subtle motion for lesson changes and dashboard return. Give icon controls a tooltip on hover and keyboard focus. Course creation puts the Search the web switch beside its lesson setup controls. The question composer grows with the draft, up to five lines. The revision sheet offers an ordered selection, a proposal, and one approval action. [Paper Shaders](https://github.com/paper-design/shaders) · [Apple’s motion guidelines](https://developer.apple.com/design/human-interface-guidelines/motion)
