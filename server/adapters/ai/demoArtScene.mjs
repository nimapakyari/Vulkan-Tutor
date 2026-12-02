const metadata = {
  title: "Sample the painting",
  skill: "warm-cool-color-contrast",
  libraries: ["art"],
  interaction: { steps: [
    { action: "click", control: "sample-wall", verify: [{ target: "sample-name", expected: "Blue wall" }] },
    { action: "click", control: "sample-blanket", verify: [{ target: "sample-name", expected: "Red blanket" }] },
  ] },
};

export const demoArtScene = ":::activity " + JSON.stringify(metadata) + `
<main class="art-study" data-any-activity-root>
  <figure>
    <img id="painting" width="330" height="261">
    <figcaption id="credit"></figcaption>
  </figure>
  <div class="color-controls">
    <button type="button" id="sample-wall" data-any-primary disabled><span class="color-chip" aria-hidden="true" hidden></span>Sample the wall</button>
    <button type="button" id="sample-blanket" disabled><span class="color-chip" aria-hidden="true" hidden></span>Sample the blanket</button>
  </div>
  <p role="status" class="color-output"><span id="swatch" class="color-chip" aria-hidden="true"></span><strong id="sample-name">Pick a color</strong> <code id="hex"></code></p>
</main>
<style>
.art-study{max-width:34rem}.art-study figure{margin:0}.art-study img{display:block;width:100%;border-radius:12px;cursor:crosshair}
.art-study figcaption{margin:.4rem 0 .9rem;color:var(--muted);font-size:.78rem}.color-controls{display:flex;gap:.5rem;flex-wrap:wrap}
.color-controls button{display:inline-flex;gap:.4rem;align-items:center;min-height:44px}.color-output{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:.7rem 0 0}
.color-chip{width:1.2rem;height:1.2rem;border:1px solid var(--line);border-radius:4px;background:var(--stage)}
</style>
<script>
const image = document.getElementById("painting");
const wall = document.getElementById("sample-wall");
const blanket = document.getElementById("sample-blanket");
const sampleName = document.getElementById("sample-name");
const swatch = document.getElementById("swatch");
const hex = document.getElementById("hex");
image.alt = AnyArt.bedroom.alt;
image.src = AnyArt.bedroom.src;
document.getElementById("credit").textContent = AnyArt.bedroom.credit;
AnyArt.colorSampler(image).then((sample) => {
  function show(name, x, y, pinned) {
    const color = sample(x, y);
    sampleName.textContent = name;
    swatch.style.backgroundColor = color;
    hex.textContent = color;
    if (pinned) {
      pinned.style.backgroundColor = color;
      pinned.hidden = false;
    }
  }
  wall.disabled = blanket.disabled = false;
  wall.addEventListener("click", () => show("Blue wall", .88, .15, wall.firstElementChild));
  blanket.addEventListener("click", () => show("Red blanket", .57, .48, blanket.firstElementChild));
  image.addEventListener("click", (event) => {
    const box = image.getBoundingClientRect();
    show("Selected color", (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  });
});
</script>
:::end`;
