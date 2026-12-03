# Vulkan interface

Vulkan is a light study workspace. The dashboard opens with a quiet animated field, the New course button and its adjacent Settings button. Courses share one searchable shelf. Subject illustrations help readers recognize them. Each card can propose edits or start a linked course. The reading column brings explanations, questions and interactive exercises together.

## Color and material

The cream app canvas is `#f7f1e7`, the reading surface is `#fbf6ed`, and the main text is `#202b3c`. Primary blue `#285889` marks actions, while pale blue `#e5f1fc` marks selection. Teal signals a correct answer or completed lesson. Amber introduces a hint or sample. Rose marks an error or a destructive action. Diagrams use color to represent their own data.

Apply the fine, static grain as a background on the dashboard, lesson and dialog surfaces. Respect system settings for reduced transparency and higher contrast. Use translucent glass for navigation, the composer and dialogs, with a solid cream surface for reduced transparency.

Use Rethink Sans for headings and Manrope for reading, controls and metadata across the app and embedded exercises. Use responsive sizes for hierarchy, system fallbacks for Persian and Arabic scripts, and specialized type for code and formulas. The shared tokens live in [src/theme.css](src/theme.css).

## Layout and behavior

Keep primary and secondary actions close enough to scan together. Writing review and sample controls share a group. Turn navigation stays together and wraps as a group when space runs out. Keep interactive controls at a 44 px touch height where the control can be a separate target. Keep reading lines and instrument strings directly manipulable at their natural size. Keep the question composer at the bottom of the tutor panel. Align exercises and tables to the lesson text. Let figures use the available width up to their shared size limit and keep controls on the leading edge. Tables that exceed the column scroll inside their own frame. Draw focus inside writing fields and preserve the reading position when feedback grows or shrinks.

Place scene playback and reset directly under the figure. Playback sits on the leading edge and reset on the trailing edge. Keep those positions while a demonstration plays, pauses, or ends. Reveal supplemental part choices on request and place step explanations below the controls.

Use the course generation loader for frame startup, tool loading, and building a visual in its lesson slot. The status names the action underway. The shared animation stands still when the learner or operating system requests reduced motion. Keep recovery beside the affected activity. Use the compact version when an existing activity can remain visible during a rebuild.

Dashboard return and the lesson picker share the reading column’s edges. The picker shows the course title and completion count, groups the entire roadmap into collapsible chapters, and opens the current chapter by default. Ready lessons are selectable. Planned lessons stay visible with their build status. Course build controls and quiz creation live inside the picker. Each chapter’s trailing add control inserts a lesson at the end of that chapter. Selecting a lesson focuses its heading. Dismissing the menu returns focus to the trigger.

In wider lessons, put up to two primary visuals beside the reading column. Keep their tools aligned to the visual. The tutor launcher stays in the lower-right corner at every size and scales gradually with the viewport. The side gutter keeps it clear of the visual column. On phones, the lesson number and next arrow share one row with the return button and a menu for lesson actions, and visuals stay in the reading flow. Mobile dialogs use bottom sheets with internal safe-area padding and an independently scrolling body. The quiz keeps its action footer within reach and lets learners toggle lesson numbers independently. The Settings dialog groups the AI provider and model separately from motion, transparency and reading size.

The dashboard uses the Apache 2.0 Paper Shaders Gem Smoke component with a light blue palette. Generation changes its movement. Reduced motion keeps it still, and the animation pauses offscreen. Use subtle motion for lesson changes and dashboard return. Name icon controls for assistive technology and provide a keyboard tooltip. Workspace tooltips may also appear on hover. Avoid persistent labels over a scene. Course creation puts the Search the web switch beside its lesson setup controls. The question composer grows with the draft, up to five lines. The revision sheet offers an ordered selection, a proposal, and one approval action. [Paper Shaders](https://github.com/paper-design/shaders) · [Apple’s motion guidelines](https://developer.apple.com/design/human-interface-guidelines/motion)
