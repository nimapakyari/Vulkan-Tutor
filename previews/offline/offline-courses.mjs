import { flow, gravity, music, orbit, painting, sorting, writing, showcaseActivity } from "./showcase.mjs";
import { compileSceneArtifact } from "../../server/modules/practice/scene/artifact.mjs";
import { atlasScene, calibrationScene, circuitScene, graphScene, hingeScene, linkedSolidScene, terrainScene } from "./scene-engine-fixtures.mjs";

const scene = (kind, title, fields) => ({ recipe: { v: 1, lang: "en", kind, title, ...fields } });
const note = (string, fret, duration) => ({ string, fret, duration });

const samples = [
  {
    id: "systems", subject: "engineering", title: "Design a booking system",
    lesson: "Follow a booking request", activity: flow,
    lead: "A booking is confirmed when the reservation reaches durable storage. Trace that path, then connect the receipt worker to the system it should notify.",
    takeaway: "The receipt can wait in a queue. Confirming a seat depends on the database, so a slow mail service need not delay the booking response.",
  },
  {
    id: "guitar", subject: "music", title: "Read and play guitar",
    lesson: "Play a phrase in four beats", activity: music,
    lead: "Press Play to hear the phrase, or try each note on the fretboard. Listen for the two eighth notes that share the second beat.",
    takeaway: "The score shows pitch and time. The tablature shows where to play it. Count **1, 2-and, 3, 4**, then follow the same count in the second measure.",
  },
  {
    id: "physics", subject: "physics", title: "Explore a gravity field",
    lesson: "Fly a probe toward a star", activity: gravity,
    lead: "A probe feels a stronger pull as it approaches a star. Predict what happens to the reading when its distance is cut in half.",
    takeaway: "The reading grows from 0.0625 to 0.25. Halving the distance quadruples the strength because the field follows **1/r²**. Try another location on the same ring. The pull points in a different direction, and the strength stays the same.",
  },
  {
    id: "painting", subject: "arts", title: "Read color in a painting",
    lesson: "Find warmth inside a cool room", activity: painting,
    lead: "Sample the wall and blanket in Van Gogh’s *The Bedroom*. Compare the two swatches, then find another pair that draws your eye somewhere else.",
    takeaway: "Warmth is relative to nearby colors. Think about where your gaze would go if the blanket were closer in color to the wall.",
  },
  {
    id: "sorting", subject: "computing", title: "Trace a sorting algorithm",
    lesson: "Grow a sorted prefix", activity: sorting,
    lead: "Step through insertion sort as if you were arranging a hand of cards. Predict where the second `2` will end up before stepping through its turn.",
    takeaway: "After each outer pass, everything to the left of the next key is sorted. Moving only entries that are greater than the key preserves the order of equal entries.",
  },
  {
    id: "writing", subject: "language", title: "Write from evidence",
    lesson: "Write an IELTS Task 1 overview", activity: writing,
    lead: "Find the year when the two lines cross. Write an overview of that change, then use figures from the same year to support a comparison.",
    takeaway: "An overview names the trend or reversal. Use figures to support it in the body, and leave explanations of causes to sources that provide evidence for them.",
  },
];

const followUps = {
  systems: [
    {
      lesson: "Keep receipts off the critical path",
      lead: "Imagine the mail service takes ten seconds to respond. The booking can still finish as soon as the seat is committed. A queue preserves the work a slower process needs to finish later.",
      activity: scene("canvas", "Separate confirmation from delivery", {
        mode: "flow", task: "Connect the job queue to the worker. Then connect the worker to mail.",
        nodes: [["Booking API", "server", 21, 33, "iris"], ["Reservations", "database", 76, 25, "mint"],
          ["Receipt queue", "queue", 21, 73, "stone"], ["Worker", "code", 50, 73, "peach"], ["Mail", "cloud", 78, 71, "sky"]],
        links: [[0, 1], [0, 2]], tools: ["queue", "cloud", "database", "server"],
      }),
      takeaway: "A successful booking response depends on the reservation write. Sending email is off that path. If enqueuing a receipt can fail after the write, a transactional outbox can record the booking and intended event together.",
    },
    {
      lesson: "Make a retry safe",
      lead: "A worker can send a receipt and lose its connection before it acknowledges the job. The queue may deliver that same job again. The worker needs a stable identifier to recognise the retry.",
      activity: scene("step-motion", "Trace a repeated delivery", {
        caption: "Follow a receipt job through its first and second deliveries.",
        objects: [{ label: "Receipt job", tone: "active" }, { label: "Worker", tone: "compare" }],
        frames: [
          { label: "Receive", note: "The worker receives receipt job R17.", positions: [{ at: [19, 62] }, { at: [68, 42] }] },
          { label: "Send", note: "The worker sends the receipt under key R17.", positions: [{ at: [66, 62] }, { at: [68, 42] }] },
          { label: "Retry", note: "The same job returns with the same key.", positions: [{ at: [31, 62] }, { at: [68, 42] }] },
        ],
      }),
      takeaway: "Make repeat processing produce the same result as one delivery. Reuse an idempotency key at the service that performs the send, if it supports one. A new random key for every retry defeats duplicate detection.",
    },
  ],
  guitar: [
    {
      lesson: "Feel three beats instead of four",
      lead: "A bar of 3/4 holds three quarter-note beats. A half note still lasts two beats. Tap a steady pulse while the first note sounds, then add the last note on beat three.",
      activity: scene("guitar-score", "Play a two-bar phrase in 3/4", {
        prompt: "Play the phrase and count 1–2–3 twice. Where does a note span two beats?",
        tempo: 76, beats: 3, measures: [[note(3, 0, "half"), note(3, 2, "quarter")],
          [note(2, 0, "quarter"), note(2, 1, "eighth"), note(2, 3, "eighth"), note(2, 1, "quarter")]],
      }),
      takeaway: "The meter sets the count per bar. Durations tell you how that count is shared. In bar two, the two eighth notes split beat two into “two-and”, exactly as they would in 4/4.",
    },
    {
      lesson: "Play the same pitch in two places",
      lead: "Standard notation tells you the sounding pitch. Tablature chooses a string and fret. Find a fretted note that matches the open B string, then listen to both positions.",
      activity: scene("fretboard", "Find the open B unison", {
        prompt: "Compare open B with the fourth fret of the G string.", firstFret: 1, reference: { string: 2, fret: 0 },
      }),
      takeaway: "Most adjacent strings are tuned five semitones apart. The G-to-B pair is four semitones apart, so fret four on G matches open B. Both sound at the same pitch even though their tone and fingerings can differ.",
    },
  ],
  physics: [
    {
      lesson: "Launch a payload across the field",
      lead: "Close to Earth’s surface, gravity changes so little over a short flight that we can treat it as constant. Set the speed to 22 m/s and play two launches, one at 30° and one at 60°. Which lands farther away?",
      activity: scene("studio", "Compare two launch trajectories", {
        preset: "trajectory", prompt: "Play the flight at 30° and 60°. Compare range, height and time in the air.",
      }),
      takeaway: "Both travel about **42.7 m** if they land at the launch height and air resistance is negligible. The 60° shot climbs higher and stays airborne longer. The 30° shot has more horizontal speed, so it covers the same distance in less time.",
    },
    {
      lesson: "Give a planet a longer year",
      lead: "A distant planet travels around a wider circle. It also moves more slowly in a circular orbit around the same star. Test what happens to the period at four times Earth’s orbital radius.",
      activity: orbit,
      takeaway: "For circular orbits around a star like the Sun, period in years is radius in astronomical units raised to the power 3/2. At 4 AU the period is 8 years. This comparison holds the star’s mass fixed.",
    },
  ],
  painting: [
    {
      lesson: "Notice contrast before naming a color",
      lead: "The same patch can appear lighter against a dark surround and darker against a pale surround. Set the two surrounds side by side and keep the center patches fixed.",
      activity: scene("color-context", "Compare two identical patches", {
        mode: "lightness", prompt: "Change the surroundings. Are the center patches still the same?",
      }),
      takeaway: "Surrounds affect perception. Describe the relation between neighboring areas before naming a pigment. A sampled digital value can be the same even when the two patches feel different.",
    },
    {
      lesson: "Use contrast to keep a caption readable",
      lead: "An artwork and its caption serve different jobs. A quiet caption can sit next to a vivid painting, but its letters still need enough contrast against their background. Compare the two proposed palettes.",
      activity: scene("palette-audit", "Audit a museum caption", {
        sample: { heading: "The Bedroom", detail: "Vincent van Gogh, 1888", action: "View artwork" },
        palettes: [
          { name: "Pale wash", text: "#8397a8", surface: "#eef3f6", accent: "#7c98a9", onAccent: "#ffffff" },
          { name: "Blue ink", text: "#34465b", surface: "#edf0f4", accent: "#294d6b", onAccent: "#ffffff" },
        ],
      }),
      takeaway: "Contrast belongs to a pair of colors. Check the caption against its surface and the action label against its fill separately. A palette can preserve the mood of the painting and still make the words easy to read.",
    },
  ],
  sorting: [
    {
      lesson: "Separate comparisons from swaps",
      lead: "Selection sort scans the unsorted region for its smallest value, then puts that value in the next position. Compare its steps on the same input you used for insertion sort.",
      activity: scene("algorithm-sort", "Trace selection sort", {
        algorithm: "selection", values: [7, 2, 8, -1, 5, 2, 4],
      }),
      takeaway: "Selection sort on seven items makes 6 + 5 + 4 + 3 + 2 + 1 = 21 comparisons, whatever their initial order. It may make fewer swaps than insertion sort. On an already sorted array, insertion sort needs only one comparison per outer pass.",
    },
    {
      lesson: "Use the order to search faster",
      lead: "Once values are sorted, a comparison lets you discard a whole interval. Try finding 23, then run the same search for 20 and notice how it decides the number is absent.",
      activity: scene("binary-search", "Narrow a sorted search range", {
        prompt: "Find 23, then search for the missing value 20.",
        values: [-3, 2, 5, 9, 14, 18, 23, 31, 42], targets: [23, 20],
      }),
      takeaway: "If the middle value is smaller than the target, everything at or before that position is too small. Discard that half. When the interval is empty, the target cannot be present. The same rule is unsafe on an unsorted array.",
    },
  ],
  writing: [
    {
      lesson: "Make a comparison the chart supports",
      lead: "A strong Task 1 sentence puts the figures on the same footing. Compare the gallery and museum in 2025, using the same year, unit and measure for both.",
      activity: scene("writing", "Write one like-for-like comparison", {
        graph: writing.recipe.graph,
        prompt: "Compare both venues in 2025 and spell out the unit.",
        reveal: "Compare with a model", tip: "Read both values at the same point on the horizontal axis.",
        example: "In 2025, the gallery recorded 47,000 visits, compared with 34,000 at the museum.",
        reason: "Both figures refer to annual visits in 2025. The comparison names the measure and both venues.",
      }),
      takeaway: "The graph uses thousands of visits. Convert 47 to 47,000 in a prose sentence. You can mention the gap of 13,000 as an alternative comparison, but do not switch to a different year midway through the sentence.",
    },
    {
      lesson: "Develop a Task 2 argument",
      lead: "A Task 2 paragraph needs to explain how its point supports your position. Consider whether cities should invest in buses before widening roads. Choose one mechanism and follow it to a consequence.",
      activity: scene("writing", "Build one argument for better buses", {
        format: "paragraph", prompt: "Explain how more reliable buses could reduce congestion. Give a specific example.",
        reveal: "Compare with a model", tip: "Use a claim, a mechanism and one concrete consequence.",
        checks: ["State the main point.", "Explain the causal link.", "Give a concrete example."],
        example: "Cities should first make buses reliable on busy routes. A service that arrives every ten minutes gives commuters a predictable alternative to driving. For example, a dedicated bus lane on a route into the city centre can maintain that frequency during rush hour. If enough commuters switch, fewer private cars compete for space on that route.",
        reason: "The paragraph connects reliability to a plausible choice and links that choice to a smaller number of cars.",
      }),
      takeaway: "The example supports a mechanism rather than standing in for evidence about an actual city. Use cautious language when the effect depends on conditions. A full essay would address another reason or a credible counterargument.",
    },
  ],
};

export function offlineCourses() {
  const courses = samples.map(({ id: slug, subject, title, ...first }, index) => {
    const id = "showcase-" + slug;
    const lessons = [first, ...followUps[slug]].map(({ lesson: lessonTitle, activity, lead, takeaway }, slot) => {
      const lessonId = id + "-" + (slot + 1);
      return {
        id: lessonId, title: lessonTitle, courseId: id, question: lead, objective: lead,
        body: lead + "\n\n<!-- any:practice -->\n\n## What to notice\n\n" + takeaway,
        questions: [], completed: false,
        activities: [{ ...showcaseActivity(activity), id: lessonId + "-lab" }],
      };
    });
    const course = {
      id, title, subject, goal: first.lead, lessonCount: lessons.length, completedLessonCount: 0,
      latestLessonId: lessons.at(-1).id, resumeLessonId: lessons[0].id, resumeTitle: lessons[0].title, resumeLessonNumber: 1,
      nextStep: null, updated: samples.length - index,
    };
    return { course, lessons };
  });
  const id = "showcase-scene-engine";
  const lessons = [terrainScene, circuitScene, hingeScene, graphScene, atlasScene, calibrationScene, linkedSolidScene].map((spec, index) => {
    const lessonId = id + "-" + (index + 1);
    return {
      id: lessonId, title: spec.title, courseId: id, question: spec.description, objective: spec.description,
      body: "<!-- any:practice -->", questions: [], completed: false,
      activities: [{ ...compileSceneArtifact(spec), id: lessonId + "-lab" }],
    };
  });
  return [{
    course: {
      id, title: "Explore interactive models", subject: "engineering", goal: "Inspect, manipulate and compare interactive models.",
      lessonCount: lessons.length, latestLessonId: lessons.at(-1).id, resumeLessonId: lessons[0].id,
      resumeTitle: lessons[0].title, resumeLessonNumber: 1, nextStep: null, updated: courses.length + 1,
    },
    lessons,
  }, ...courses];
}
