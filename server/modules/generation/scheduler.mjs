const priority = { question: 0, coach: 0, "course-plan": 0, practice: 1, repair: 1, quiz: 1, course: 2, review: 2, "question-practice": 3 };
const practiceTasks = new Set(["practice", "repair", "quiz", "review", "question-practice"]);
const limits = { question: 1, coach: 1, plan: 1, course: 2, practice: 2 };

export function createScheduler() {
  const groups = new Map();
  return function schedule(connection, task, signal, run) {
    if (signal?.aborted) return Promise.reject(signal.reason);
    const id = connection.id;
    const group = groups.get(id) ?? { running: 0, lanes: { question: 0, coach: 0, plan: 0, course: 0, practice: 0 }, queue: [] };
    groups.set(id, group);

    function drain() {
      const index = group.queue.findIndex((item) => {
        if (connection.local) return group.running === 0;
        return group.lanes[item.lane] < limits[item.lane];
      });
      if (index === -1) return;
      const item = group.queue.splice(index, 1)[0];
      const { lane } = item;
      group.running++;
      group.lanes[lane]++;
      item.signal?.removeEventListener("abort", item.cancel);
      Promise.resolve().then(() => {
        item.signal?.throwIfAborted();
        return item.run();
      }).then(item.resolve, item.reject).finally(() => {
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
      signal?.addEventListener("abort", item.cancel, { once: true });
      group.queue.push(item);
      group.queue.sort((a, b) => (priority[a.task] ?? 1) - (priority[b.task] ?? 1));
      drain();
    });
  };
}
