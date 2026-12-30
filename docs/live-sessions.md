# Learn with a live tutor

This guide covers the connected 0.9 preview on macOS and the local web app. The offline demo has six prepared courses. It does not call a model.

## Start with one question

1. Connect a [model](model-adapters.md) in Settings. Choose **Live session**.
2. Try “Why does filtering out missing prices also drop zero in Python?” Choose **Just ask** for a short answer, or **Start practice** for an exercise.
3. Ask for an example or a hint. Use **Wait** to stop an explanation. You can also type a new question, edit your work or start speaking with the microphone on.
4. Use **Previous board** after a detour. Say or type “Go back to my code” to restore your last code board. “Back to the course” opens your linked lesson or returns to the main exercise in a standalone session. Reopen the last session on the dashboard or use the history icon for an older one.
5. Choose the **Make this a course** icon in the header to plan a longer route. The question and practice stay in the session. The new course is a separate dashboard item.

In a lesson, select a phrase and choose **Explain selection**. You can discuss it live, or open a live session from **Ask Vulkan**. A short question does not create a course.

## Control the pace

Use **New course → Advanced → Lesson delivery** to choose one step at a time, by chapter or all at once. In the live mode you can practise while the planner works. Open the course name or **Choose lesson → Full course map** to inspect the plan. For steps without a supplied duration, the estimate uses five minutes each. A checked lesson means completed. It does not establish independent performance.

**Continue** in a lesson requests the next unpublished step. **More teaching tools → Prepare next lesson** in a linked session can request it while you stay on the board. **Next** inside the live tutor asks for another task. Course writing and live tuition use the same model connection. An interrupted local background call may need to start again.

## Practise and review

- Run a short program yourself. A variable trace illustrates the teacher's reasoning. Compare it against the actual output. Applying a suggested edit requires your action. Rust and Go need configured runtimes.
- Highlight evidence in an original reading passage, compare figures in a linked table and chart, or write and revise a sentence. A tutor assessment is practice feedback, not an official IELTS score.
- Arrange a sequence, connect nodes or manipulate an assembly. The 3D board uses boxes, cylinders and spheres. The simulations model ideal projectiles and small-angle pendulums.
- Open the notebook to see a short recap, saved phrases, your own sentences and corrections. Try an unseen task with **Practise again**. A correct answer following a hint or an error counts as assisted. A successful independent attempt on a different board at least a day after previous independent work can count as a delayed review.

## Voice and privacy

English is the language of live tutoring in this preview. Use **Settings → Voice services** and configure [compatible HTTP endpoints](../README.md#voice-services) on loopback. Run your transcription and speech services separately. An available local macOS voice can also provide playback. Models are separate from the installer.

Choose **Female** or **Male** under **Teacher voice**. A change applies to the next playback and persists across launches. Supertonic 3 uses F3 and M5. Automatic playback on macOS depends on the voices installed on the Mac. Other providers may expose their own voice IDs under **Advanced voice services**. The app manages pacing. You can mute the tutor without turning off other sounds.

With the microphone on, try “Wait”, “Say that again”, “Give me a different example”, “Can we go back two steps?” or “Resume”. You can type the same requests. You can edit your answer while asking about it. Use the exercise’s own submission control to have a written answer checked. Up to three short synthesized phrases stay in memory for quick replay. Switching the speaker or closing the session clears them.

Turn on the microphone or teacher audio independently. Grant microphone access to the browser or desktop app. The language-practice setting allows longer pauses. **Done** ends a spoken turn manually. Turning off the microphone or closing the session stops capture. Without a local service the corresponding control stays hidden.

Vulkan sends live audio only to a configured local endpoint. It does not save audio recordings. Check logging and forwarding in any service you run yourself. Text from speech, questions, current work and selected learning context go to your chosen model, which may be hosted. A dictated starting goal becomes saved text if you start a session with it. Subsequent spoken turns appear as “Voice question” in the conversation. The model's replies and learning feedback can refer to what you said.

Session boards, notes and attempts are stored in the local workspace database. The return stack holds up to 16 earlier boards. The notebook shows the latest 16 turns and latest evidence for up to 60 skills. Saved teaching preferences apply across sessions. Clear the preference in the notebook before forgetting a session if you want to remove both. Deleting a linked course also deletes its live sessions. Course entries, saved lesson material and existing backups have their own lifecycles.

## Dictate into a field

Use the microphone inside a course prompt, revision, answer or note. Select a phrase first to replace it, or put the cursor where the new words belong. Finish to insert the transcript, or cancel with Escape. Check the draft before sending it. The microphone in the live conversation is different. It sends a finished utterance as a turn while you’re talking to the teacher.

The workspace owns the microphone for embedded exercises. An exercise gets only the transcript for the selected writing field. If several fields are visible, focus one to select it. Code editors insert ordinary text without running it. Secret, numeric and service configuration fields have no microphone.

## Recover work

Edits are cached in browser storage while the local server saves them. After disconnection, reconnect deliberately. The microphone stays off. If a different window changed the session, copy any unsaved text before reloading the saved version. Avoid editing one session on two devices.

An existing workspace gets an `any.sqlite.pre-0.9` snapshot before the first live migration. Keep backups private. To recover, stop Vulkan, preserve the entire current data directory including any WAL files, then copy the snapshot to a separate empty directory as `any.sqlite`. Open that copy using **File → Choose Data Folder**. The database snapshot does not contain separate service configuration files, local models or newer work.
