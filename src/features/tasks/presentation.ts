import { dateText } from '../../../js/ui.js';

export type TaskCardData = {
  id: string;
  title: string;
  date: string;
  finished: string;
  done: boolean;
  subject: string;
  priority: string;
  kind?: string;
  tags?: string;
  percent?: number;
};
export function taskPresentation(task: TaskCardData, today: string) {
  const late = !task.done && task.date < today;
  const date = task.done ? task.finished : task.date;
  const status = task.done ? 'Выполнено · ' : late ? 'Просрочено · ' : '';
  return {
    date,
    when: status + dateText(date),
    className: 'entry land-task' + (late ? ' late' : '') + (task.done ? ' finished' : ''),
    meta: [
      task.kind,
      task.tags,
      !task.done && task.percent ? task.percent + '%' : '',
      !task.done && task.priority === 'Высокий' ? 'Высокий приоритет' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}
