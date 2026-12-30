const priority = { live: -1, question: 0, coach: 0, "course-plan": 0, practice: 1, repair: 1, quiz: 1, course: 2, review: 2, "question-practice": 3 };
const practiceTasks = new Set(["practice", "repair", "quiz", "review", "question-practice"]);
const limits = { live: 1, question: 1, coach: 1, plan: 1, course: 2, practice: 2 };
const maxBackground = 3;
const backgroundTasks = new Set(["course", "course-plan", "practice", "repair", "review", "question-practice"]);

function enqueue(group, item) {
  item.signal?.addEventListener("abort", item.cancel, { once: true });
  group.queue.push(item);
  group.queue.sort((a, b) => (priority[a.task] ?? 1) - (priority[b.task] ?? 1));
}

export function createScheduler() {
  const groups = new Map();
  return function schedule(connection, task, signal, run) {
    if (signal?.aborted) return Promise.reject(signal.reason);
    const id = connection.id;
    const group = groups.get(id) ?? { running: 0, lanes: Object.fromEntries(Object.keys(limits).map(key => [key, 0])), queue: [] };
    groups.set(id, group);

    function drain() {
      const index = group.queue.findIndex((item) => {
        if (connection.local) return group.running === 0;
        // Reserve independent slots for a voice turn and direct questions.
        // A planner can overlap two lesson writers, but bulk practice cannot
        // create an unbounded burst on an API or Codex connection.
        if (["plan", "course", "practice"].includes(item.lane) &&
            group.lanes.plan + group.lanes.course + group.lanes.practice >= maxBackground) return false;
        return group.lanes[item.lane] < limits[item.lane];
      });
      if (index === -1) return;
      const item = group.queue.splice(index, 1)[0];
      const { lane } = item;
      group.running++;
      group.lanes[lane]++;
      item.signal?.removeEventListener("abort", item.cancel);
      // Local models have a single slot. Only interrupt restartable background
      // calls. A user cancellation or original deadline always wins on retry.
      const interrupt = connection.local && backgroundTasks.has(item.task) ? new AbortController() : null;
      if (interrupt) group.interrupt = interrupt;
      const active = !interrupt ? item.signal : !item.signal ? interrupt.signal :
        AbortSignal.any([item.signal, interrupt.signal]);
      Promise.resolve().then(() => {
        active?.throwIfAborted();
        return item.run(active);
      }).then(item.resolve, error => {
        if (interrupt?.signal.aborted && !item.signal?.aborted) enqueue(group, item);
        else item.reject(item.signal?.aborted ? item.signal.reason : error);
      }).finally(() => {
        if (interrupt) group.interrupt = null;
        group.running--;
        group.lanes[lane]--;
        drain();
      });
      drain();
    }

    return new Promise((resolve, reject) => {
      const lane = task === "course-plan" ? "plan" : practiceTasks.has(task) ? "practice" : task in limits ? task : "question";
      const item = { lane, task, signal, run, resolve, reject };
      item.cancel = () => {
        group.queue = group.queue.filter((entry) => entry !== item);
        reject(signal.reason);
      };
      enqueue(group, item);
      if (task === "live") group.interrupt?.abort();
      drain();
    });
  };
}
