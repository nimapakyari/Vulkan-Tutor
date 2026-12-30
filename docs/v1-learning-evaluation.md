# Live learning evaluation for 1.0

## Comparison

We generated six courses twice on Windows, once at the 0.9.5 baseline (`d135060`) and once during the 1.0 implementation. Both runs used the connected Codex provider, the same English requests, low reasoning effort for course generation and research switched off. The first five requests specified three lessons. The spreadsheet request specified nine. Both builds produced all 24 lessons. The longer course generated subsequent material as we continued. We read the first, middle and final lessons in each course.

| Request | What changed across the three sampled lessons | What the live practice test exercised |
| --- | --- | --- |
| Keep valid zero sensor readings in Python | Decide whether a single reading is missing, filter a list while preserving order, then write boundary tests on new inputs | Ran wrong and corrected functions in Pyodide. The failed zero case reported expected `True` and actual `False`. The correction passed three cases. |
| Describe decreases in IELTS Writing Task 1 | Use “by” and “to”, compare the biggest decrease with the highest final value, then write two sentences for a different chart | Submitted reversed figures, requested help, and submitted a correct sentence. Feedback distinguished the £2 decrease from the £6 final daily fee on the practice chart. |
| Read a train timetable | Find an arrival, check a minimum change across an hour, then select the reachable connection that arrives first | Submitted the departure in place of the arrival. Feedback pointed to the column, then accepted the correct arrival. |
| Draw a street in one-point perspective | Converge the curbs, construct the sides of shops, then check an original street sketch | The first trial offered a choice of dots. We added a measured alignment scene. Chromium operated its range control, checked a misplaced endpoint, then aligned it. The session saved the outcome. |
| Compare fractions | Compare equal pieces of equal wholes, make denominators match, then order three fractions with unrelated denominators | Tried four eighths and six eighths. Feedback referred to how many equal pieces each fraction represented. |
| Build and verify a spreadsheet budget | Locate a cell, calculate month-end balance in lesson five, then build and test a budget in lesson nine | Chose an incorrect cell and then selected the correct intersection of column C and row 2. The first hint was generic. The accepted answer explained the row, column and amount. |

The six 1.0 session scenarios changed a worked example, asked a side question, returned to the same step ID, submitted wrong work, asked for help, submitted corrected work, requested a different exercise, explicitly skipped it and reopened the saved exercise. Each corrected attempt after help was recorded as assisted. The geometry scenario used the production scene compiler and Chromium validator for movement and relayed its verdict through the session checkpoint. A separate, unseen request to scale ingredient quantities produced an opening, a replacement example and an independent practice task.

## Lesson review

Scores are one editorial reading of the generated material. The seven columns of each score group rate the opening, personal voice, clarity of the objective, worked example, practice fit, feedback and opportunity to transfer, in that order. A score of 0 means absent, 1 means partial, and 2 means explicit evidence. Feedback for middle and final lessons is scored on the authored cases, criteria or explanation available to the learner. We did not submit answers to every middle and final exercise. The drawing opening includes the corrected practice. For the spreadsheet opening we used the successful retry.

| Course | Position | 0.9.5 | 1.0 | Review observation |
| --- | --- | --- | --- | --- |
| Python | First | 2 2 2 2 2 1 2 | 2 2 2 2 2 2 2 | The actual failing input distinguishes a missing measurement from zero. |
| Python | Middle | 2 1 2 2 2 2 2 | 2 1 2 2 2 2 2 | Both tasks preserve legitimate repeated readings in a batch. |
| Python | Final | 2 1 2 2 2 2 2 | 2 1 2 2 2 2 2 | Empty and all-missing batches are checked separately. |
| IELTS | First | 2 2 2 2 1 1 1 | 2 2 2 2 2 2 2 | The baseline live board returned to the data. The new practice reviewed a written sentence against its own chart. |
| IELTS | Middle | 2 1 2 2 2 2 2 | 2 1 2 2 2 2 2 | The chart supports two different rankings. |
| IELTS | Final | 2 1 2 2 2 1 2 | 2 1 2 2 2 1 2 | The new chart requires independent phrasing. Its rubric still needs judgment. |
| Timetable | First | 2 2 2 2 2 1 2 | 2 2 2 2 2 2 2 | The teacher diagnosed the departure-column error. |
| Timetable | Middle | 2 2 2 2 2 2 2 | 2 2 2 2 2 2 2 | The eight-minute transfer crosses the hour. |
| Timetable | Final | 2 1 2 2 2 1 2 | 2 1 2 2 2 1 2 | The explanation must rule out another connection. |
| Perspective | First | 2 2 2 1 1 1 1 | 2 2 2 2 2 1 2 | Endpoint placement is observable. The outer success message adds little to the scene feedback. |
| Perspective | Middle | 2 2 2 2 1 1 1 | 2 2 2 2 1 2 1 | The authored choice checks edge direction. Constructing a whole building asks more of the learner. |
| Perspective | Final | 2 1 2 2 1 1 2 | 2 1 2 2 1 1 2 | A learner can sketch outside Vulkan and explain the correction. The report does not prove the drawing is geometrically correct. |
| Fractions | First | 2 2 2 2 2 1 2 | 2 2 2 2 2 2 2 | The feedback points back to equal pieces. |
| Fractions | Middle | 2 1 2 2 2 1 2 | 2 1 2 2 2 2 2 | The keyed reason checks that both numerator and denominator were scaled. |
| Fractions | Final | 2 1 2 2 2 1 2 | 2 1 2 2 2 1 2 | The learner has to choose a common multiple and explain the order. |
| Budget | First | 2 2 2 2 2 1 2 | 2 2 2 2 2 1 2 | The wrong-choice feedback could name the mistaken row or column. |
| Budget | Middle | 2 1 2 2 2 2 2 | 2 1 2 2 2 1 2 | The new task asks for a formula and an interpretation of the balance. |
| Budget | Final | 2 1 2 2 2 1 2 | 2 1 2 2 2 1 2 | An external spreadsheet carries out the recalculation. The submitted evidence is a report of its results. |

The suggested threshold is 12/14 with no absent dimension. The final perspective lesson scored 11/14 on both builds. Its open-ended sketch remains a learner self-check. Only the bounded alignment task has a machine-checked visual result. These scores evaluate the lessons and interface. Transfer, retention and learning gains require a study with learners.

## Timing and model usage

These are local connected-provider measurements. Time to the first authored lesson includes course preparation and polling at 1.4-second intervals. The other times below run from the turn request until the completed response. Values are median / slowest in seconds.

| Measurement | 0.9.5 | 1.0 |
| --- | --- | --- |
| First authored lesson, six requests | 35.96 / 98.58 | 42.32 / 111.29 |
| First completed teacher move | 5.84 / 11.84 (6) | 7.23 / 8.38 (5) |
| Different worked example | 5.26 / 7.61 (6) | 4.67 / 8.05 (5) |
| Practice ready | 6.01 / 10.56 (6) | 4.30 / 6.98 (5) |

The first 1.0 spreadsheet opening exhausted two contract attempts. After the table/step parser correction, an opening completed in 18.06 seconds and its prepared practice opened in 7 ms. Reusing a verified lesson task also opened the Python and IELTS tasks in 6 and 5 ms. A replacement that needs a model and browser validation takes longer.

We repeated the six opening and side-question requests with the lessons already authored and the synthetic session tables emptied. We timed the first streamed preview or phrase containing at least 18 characters of learner-facing text. The slower side question in 1.0 concerned the spreadsheet budget.

| Fresh session measurement (six topics each) | 0.9.5 median / slowest (s) | 1.0 median / slowest (s) |
| --- | --- | --- |
| Opening, first visible content | 5.80 / 18.61 | 6.32 / 20.80 |
| Opening, completed move | 13.45 / 21.31 | 8.48 / 21.46 |
| Side question, first visible content | 4.02 / 6.59 | 4.63 / 31.83 |
| Side question, completed reply | 6.66 / 8.53 | 5.25 / 32.49 |

The provider reported the following tokens for each initial course request through its opening, example and practice. This includes planning when needed. Cached tokens are a subset of input. The last 1.0 entry includes the unsuccessful first opening. It is not a price estimate.

| Topic | 0.9.5 input / output / cached | 1.0 input / output / cached |
| --- | --- | --- |
| Python | 30,784 / 1,802 / 15,360 | 23,257 / 1,757 / 11,520 |
| IELTS | 32,311 / 2,048 / 15,360 | 24,762 / 2,064 / 11,520 |
| Timetable | 31,759 / 1,675 / 15,360 | 31,245 / 1,590 / 11,520 |
| Perspective | 31,332 / 1,638 / 15,360 | 30,861 / 1,661 / 15,360 |
| Fractions | 31,421 / 1,560 / 15,360 | 45,218 / 4,371 / 19,200 |
| Budget | 60,505 / 11,110 / 23,040 | 54,281 / 7,948 / 19,200 |

## Compatibility and coverage

A copy of the generated 0.9.5 database contained six courses, 24 lessons, seven sessions, 18 turns, a saved bookmark, an attempt and an unsent draft with scroll position. We opened it twice with the production 1.0 store. The counts and complete row digests of all 44 pre-existing tables matched before and after both opens. The app restored the unsent draft and saved item.

All 76 registered recipe fixtures went through the production browser validator. Its fixture checks cover the authored controls, narrow layouts and relevant keyboard actions. The course browser tests additionally exercise reloads, failed runs, interrupted turns, keyboard navigation and legacy lesson material. [Interaction inventory and results](v1-interaction-review.md)

The final unit run passed all 396 tests across 28 files. The connected Chromium suite had 125 passing scenarios after targeted reruns and two skips for unavailable native compilers (Go and Rust). All three offline browser scenarios passed, including spoken playback of selected text and the six-lesson local course walkthrough. The connected and offline production builds both completed.

The production web build includes the UI and local server used by the macOS shell. The review ran on Windows. Native launch, microphone permissions and disk-image packaging still require a Mac. The matched generation panel used English with research disabled. Live microphone recognition, source quality and long-term learner outcomes were outside that panel.
