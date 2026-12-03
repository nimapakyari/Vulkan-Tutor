# Vulkan interface

Vulkan is a light study workspace. The dashboard opens with a quiet animated field, the New course button and its adjacent Settings button. Courses share one searchable shelf. Subject illustrations help readers recognize them. Each card can propose edits or start a linked course. The reading column brings explanations, questions and interactive exercises together.

## Color and material

The reading surface is `#f8f7f3`, the app background is `#eef1f5`, and the main text is `#202a3b`. Blue `#36578e` marks primary actions. A fine, static grain sits on the page surfaces. Blue-tinted fills mark selection. Teal signals a correct answer or completed lesson. Amber introduces a hint or sample. Rose marks an error or a destructive action. Diagrams can use their own colors to represent real data.

Use translucent glass for navigation, the composer and dialogs. A light solid surface supports lower transparency. Use Manrope for interface and lesson text, and Rethink Sans for the dashboard headline. The shared type, color, spacing and motion tokens live in [src/theme.css](src/theme.css). Pastel fills mark the subject icons, data states and quiet secondary controls. Keep metadata aligned with the content it describes.

## Layout and behavior

Keep primary and secondary actions close enough to scan together. Writing review and sample controls share a group. Turn navigation stays together and wraps as a group when space runs out. Keep interactive controls at a 44 px touch height where the control can be a separate target. Keep reading lines and instrument strings directly manipulable at their natural size. Keep the question composer at the bottom of the tutor panel. Keep exercise prompts and controls aligned with the lesson text. Draw focus inside writing fields and preserve the reading position when feedback grows or shrinks.

Dashboard return, the lesson picker and lesson actions share the reading column’s edges. Build controls live inside the lesson picker. Its last row shows the lesson being prepared, with a quiet shimmer when motion is enabled. The lesson picker expands below its trigger. Selecting a lesson focuses its heading. Dismissing the menu returns focus to the trigger. On smaller screens the picker spans a second row. Mobile dialogs use bottom sheets with internal safe-area padding and an independently scrolling body. The quiz keeps its action footer within reach and lets learners toggle lesson numbers independently. The Settings dialog groups the AI provider and model separately from motion, transparency and reading size.

The dashboard uses the Apache 2.0 Paper Shaders Gem Smoke component with a light blue palette. Generation changes its movement. Reduced motion keeps it still, and the animation pauses offscreen. Use subtle motion for lesson changes and dashboard return. Give icon controls a tooltip on hover and keyboard focus. Course creation puts the Search the web switch beside its lesson setup controls. The question composer grows with the draft, up to five lines. The revision sheet offers an ordered selection, a proposal, and one approval action. [Paper Shaders](https://github.com/paper-design/shaders) · [Apple’s motion guidelines](https://developer.apple.com/design/human-interface-guidelines/motion)
