# Learn with a live tutor

This guide covers the connected 1.0 course experience on macOS and the local web app. The offline demo has six prepared courses. It does not call a model.

## Start with one question

1. Connect a [model](model-adapters.md) in Settings. Choose **Live session**.
2. Try “Why does filtering out missing prices also drop zero in Python?” Press Enter or choose **Start**. Direct questions open a conversation. A goal like “Practise filtering Python lists” starts with an example and a board. Choose **Let’s practise** after a short answer to switch to an exercise.
3. Ask for an example or a hint. Use **Pause reply** to stop an explanation. You can also type a new question, edit your work or start speaking with the microphone on.
4. Use **Previous board** after a detour. Say or type “Go back to my code” to restore your last code board. “Back to the course” opens your linked lesson or returns to the main exercise in a standalone session. Reopen the last session on the dashboard or use the history icon for an older one.
5. Choose the **Make this a course** icon in the header to plan a longer route. The question and practice stay in the session. The new course is a separate dashboard item.

## Follow a course lesson

The teacher opens the first worked step above **Ask Vulkan**. A question pauses the example. Answer or choose **Pass** to move on. Ask for another example to replace that step. A side question has a return action at the point where you paused.

**Start practice** switches to the exercise. Submit using its check or review control. **Help me** uses your current attempt. Request the full solution explicitly if you need it. The **Lesson** and **Practice** controls keep your draft. Ask for another exercise to replace the current task after validation. Previous boards remain accessible from the course map.

After a successful check, **Complete lesson** saves your progress. **Skip exercise** records the skip. Both keep the current lesson open until you choose **Next lesson**. Use the course map or the optional chapter-ending assessment for a formal quiz. The map lets you combine ready chapters or individual lessons. A quick question from the teacher stays inside the conversation.

Saved and new connected courses open directly in the live teacher. Returning to the explanation keeps the practice draft.

When you use a lesson exercise, Vulkan keeps a short description of the most recent action in the open lesson. Ask a question or choose **Hint for this attempt** after an error to include that cue. Clicking and typing alone do not call the tutor. This cue carries the exercise title and a description such as “Ran python code”, without the contents of the editor. Explicit submissions for review can include your answer.

Each lesson restores its own session. Opening a new guided lesson requests its first teaching step. Reopening a saved step restores its text and pending question. Empty sessions stay out of dashboard history. When you enter the first lesson after planning a course, the original session follows it if there is a unique match. The tutor can draw on earlier learning evidence in the same course. When research supplied relevant material, expand the sources under the reply to inspect the exact excerpts sent to the model. Those passages are context, not a guarantee that every claim is verified.

## Control the pace

Use **New course → Advanced → Lesson delivery** to choose one step at a time, by chapter or all at once. In the live mode you can practise while the planner works. Select the **Course map** icon to open the plan. Hover or focus a milestone for details. See your progress, inspect sources, open a ready lesson or return to an earlier practice branch. Close the map to resume the same view. For steps without a supplied duration, the estimate uses five minutes each. A checked lesson means completed. It does not establish independent performance.

**Next lesson** requests the next unpublished step in a live course. Open **Course map** to switch lessons. Say “Back to the course” to leave a detour or “Next lesson” to advance. In a free session, **Next** asks for another task. Live replies and background planning have separate Codex workers.

## Practise and review

- Run a short program yourself. A variable trace illustrates the teacher's reasoning. Compare it against the actual output. Applying a suggested edit requires your action. Rust and Go need configured runtimes.
- Highlight evidence in an original reading passage, compare figures in a linked table and chart, or write and revise a sentence. A tutor assessment is practice feedback, not an official IELTS score.
- Arrange a sequence, connect nodes or manipulate an assembly. The 3D board uses boxes, cylinders and spheres. The simulations model ideal projectiles and small-angle pendulums.
- Open the notebook to see a short recap, saved phrases, your own sentences and corrections. Try an unseen task with **Practise again**. A correct answer following a hint or an error counts as assisted. A successful independent attempt on a different board at least a day after previous independent work can count as a delayed review.

## Voice and privacy

The guided teacher uses the course teaching language. Live microphone conversation is available in English. Use **Settings → Voice services** and configure [compatible HTTP endpoints](../README.md#voice-services) on loopback. Run your transcription and speech services separately. An available local macOS voice can also provide playback. Models are separate from the installer.

The default teacher voice is male. You can switch under **Teacher voice**. A change applies to the next playback and persists across launches. Supertonic 3 uses F5 and M5 at normal speed. Automatic playback on macOS depends on the voices installed on the Mac. Other providers may expose their own voice IDs under **Advanced voice services**. The app manages pacing. You can mute the tutor without turning off other sounds.

With the microphone on, try “Wait”, “Say that again”, “Give me a different example”, “Can we go back two steps?” or “Resume”. You can type the same requests. You can edit your answer while asking about it. Use the exercise’s own submission control to have a written answer checked. Up to three short synthesized phrases stay in memory for quick replay. Switching the speaker or closing the session clears them.

English lessons start reading automatically when local speech is available. Use **Audio** in the header to control **Teacher** and **Music & effects** independently. The teacher setting persists. A standalone live session starts quiet. Choose **Hear teacher** to listen. The microphone stays off until you enable it and give permission. It allows longer pauses by default. Choose **Done** to finish a turn early or the × to cancel recording and keep your typed draft. Closing the session stops capture. Voice controls require a configured local service.

Vulkan sends live audio only to a configured local endpoint. It does not save audio recordings. Check logging and forwarding in any service you run yourself. Text from speech, questions, current work and selected learning context go to your chosen model, which may be hosted. A dictated starting goal becomes saved text if you start a session with it. Subsequent spoken turns appear as “Voice question” in the conversation. The model's replies and learning feedback can refer to what you said.

Session boards, notes and attempts are stored in the local workspace database. Each session remembers up to 16 earlier boards and keeps up to 32 parked boards for revisiting side exercises. Restoring a saved board does not call the model. The notebook shows the latest 16 turns and latest evidence for up to 60 skills. Saved teaching preferences apply across sessions. Use **More teaching tools → Delete session** in a standalone session to remove its conversation and notes. Clear the preference separately in the notebook if needed. Deleting a linked course also deletes its live sessions. Course entries, saved lesson material and existing backups have their own lifecycles.

## Dictate into a field

Use the microphone inside a course prompt, revision, answer or note. Select a phrase first to replace it, or put the cursor where the new words belong. Finish to insert the transcript, or cancel with Escape. Check the draft before sending it. The microphone in the live conversation is different. It sends a finished utterance as a turn while you’re talking to the teacher.

The workspace owns the microphone for embedded exercises. An exercise gets only the transcript for the selected writing field. If several fields are visible, focus one to select it. Code editors insert ordinary text without running it. Secret, numeric and service configuration fields have no microphone.

## Recover work

Edits are cached in browser storage while the local server saves them. After disconnection, reconnect deliberately. The microphone stays off. If a different window changed the session, copy any unsaved text before reloading the saved version. Avoid editing one session on two devices.

An existing workspace gets an `any.sqlite.pre-0.9` snapshot before the first live migration. Keep backups private. To recover, stop Vulkan, preserve the entire current data directory including any WAL files, then copy the snapshot to a separate empty directory as `any.sqlite`. Open that copy using **File → Choose Data Folder**. The database snapshot does not contain separate service configuration files, local models or newer work.
