import { local } from '../../../js/calendar.js';
type TaskState = {
  done: boolean;
  finished: string;
  percent?: number;
  completion?: { at: number; previous: number; quick: boolean };
};
// Timestamps order completions even when multiple tasks have the same due date.
export function finishTask(
  s: { records: TaskState[] },
  task: TaskState,
  date = local().date,
  quick = false,
  previous = task.percent,
) {
  const at = s.records.reduce(
    (time, r) => (r.finished === date && r.completion ? Math.max(time, r.completion.at + 1) : time),
    Date.now(),
  );
  task.completion = {
    at,
    previous: previous !== undefined && Number.isInteger(previous) && previous < 100 ? previous : 0,
    quick,
  };
  Object.assign(task, { done: true, finished: date, percent: 100 });
}
export function reopenTask(task: TaskState) {
  Object.assign(task, { done: false, finished: '', percent: task.completion?.previous ?? 0 });
  delete task.completion;
}
export function completed<T extends TaskState>(list: T[]) {
  return list
    .filter((r) => r.done)
    .reverse()
    .sort(
      (a, b) => b.finished.localeCompare(a.finished) || (b.completion?.at ?? 0) - (a.completion?.at ?? 0),
    );
}
