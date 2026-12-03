const timeout = 4000;
const readPlayback = player => player.evaluate(element => ({
  paused: element.paused, time: element.currentTime, duration: element.duration,
  width: element.videoWidth, height: element.videoHeight,
  source: element.currentSrc, controls: element.controls, autoplay: element.autoplay,
}));

export async function verifyLessonMedia(frame, asset, moments, signal) {
  signal.throwIfAborted();
  const stage = frame.locator("#lesson-media-stage");
  const player = frame.locator("#lesson-media-player");
  if (await stage.getAttribute("data-media-kind", { timeout }) !== asset.kind) throw new Error("Use the correct type of media player.");
  const retry = frame.locator("#lesson-media-retry");
  await retry.waitFor({ timeout });
  await retry.press("Enter", { timeout });
  await frame.locator('#lesson-media-stage[data-media-state="ready"]').waitFor({ timeout });

  const initial = await readPlayback(player);
  if (!initial.paused || initial.autoplay || !initial.controls || initial.time !== 0 || !initial.source.startsWith("blob:") ||
      !Number.isFinite(initial.duration) || Math.abs(initial.duration - asset.duration) > .25 ||
      (asset.kind === "video" && (initial.width !== asset.width || initial.height !== asset.height))) {
    throw new Error("The approved clip must decode at its stated size and remain paused until the learner plays it.");
  }
  const handle = await player.elementHandle({ timeout });
  const playbackFrame = await handle.ownerFrame();
  if (asset.captions) {
    await playbackFrame.waitForFunction(element => element.querySelector("track")?.readyState === 2 &&
      element.textTracks[0]?.cues?.length > 0, handle, { timeout });
  }
  if (asset.transcript) {
    const transcript = frame.locator("#lesson-media-transcript");
    await transcript.locator("summary").press("Enter", { timeout });
    if (!await transcript.getByText(asset.transcript, { exact: true }).isVisible()) {
      throw new Error("Keep a readable transcript available for this clip.");
    }
  }
  await player.press("Space", { timeout });
  await playbackFrame.waitForFunction(element => !element.paused && element.currentTime > .1, handle, { timeout });
  await player.press("Space", { timeout });
  const paused = await readPlayback(player);
  if (!paused.paused) throw new Error("The learner must be able to pause the clip with its playback controls.");

  if (moments) {
    await frame.locator("#lesson-media-mark").press("Enter", { timeout });
    const bookmark = frame.locator("[data-media-bookmark]");
    const time = Number(await bookmark.getAttribute("data-media-bookmark", { timeout }));
    if (time !== paused.time) throw new Error("Mark the exact media playhead time.");
    await player.evaluate(element => { element.currentTime = element.duration * .7; });
    await playbackFrame.waitForFunction(element => !element.seeking && element.currentTime >= element.duration * .69, handle, { timeout });
    await bookmark.press("Enter", { timeout });
    await playbackFrame.waitForFunction(({ element, time }) => !element.seeking && Math.abs(element.currentTime - time) < .02,
      { element: handle, time }, { timeout });
    if (!(await readPlayback(player)).paused) throw new Error("Selecting a timestamp should keep a paused clip paused.");
  }
  if (await frame.locator("body").evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)) {
    throw new Error("Fit the player and controls inside the lesson width.");
  }
}
