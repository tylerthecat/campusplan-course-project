export const STATUSES = Object.freeze({ todo: "К выполнению", progress: "В работе", done: "Выполнено" });
export const PRIORITIES = Object.freeze({ high: "Высокий", medium: "Средний", low: "Низкий" });
const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 };

export function localDateKey(date = new Date()) {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, "0"), d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dateAfter(days, base = new Date()) {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  return localDateKey(date);
}

function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = new Date(value + "T00:00:00Z");
  return !Number.isNaN(stamp.valueOf()) && stamp.toISOString().slice(0, 10) === value;
}

export function dateDistance(due, today = localDateKey()) {
  return Math.round((Date.parse(due + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000);
}

export function validateTask(input) {
  const value = {
    title: String(input.title ?? "").trim(),
    subject: String(input.subject ?? "").trim(),
    due: String(input.due ?? ""),
    priority: input.priority,
    status: input.status,
    description: String(input.description ?? "").trim()
  };
  const errors = [];
  if (value.title.length < 2 || value.title.length > 100) errors.push("Название: от 2 до 100 символов.");
  if (value.subject.length < 2 || value.subject.length > 50) errors.push("Предмет: от 2 до 50 символов.");
  if (!isDate(value.due)) errors.push("Укажите корректную дату срока.");
  if (!Object.hasOwn(PRIORITIES, value.priority)) errors.push("Выберите допустимый приоритет.");
  if (!Object.hasOwn(STATUSES, value.status)) errors.push("Выберите допустимый статус.");
  if (value.description.length > 500) errors.push("Описание не должно превышать 500 символов.");
  return { ok: !errors.length, value, errors };
}

export function isStoredTask(task) {
  if (!task || typeof task !== "object" || typeof task.id !== "string" || !task.id || !Number.isFinite(task.createdAt)) return false;
  if (["title","subject","due","priority","status","description"].some(key => typeof task[key] !== "string")) return false;
  return validateTask(task).ok;
}

export function selectTasks(tasks, filters = {}) {
  const query = String(filters.query ?? "").trim().toLocaleLowerCase("ru");
  const status = filters.status ?? "all";
  const priority = filters.priority ?? "all";
  const selected = tasks.filter(task =>
    (status === "all" || task.status === status) &&
    (priority === "all" || task.priority === priority) &&
    (!query || [task.title, task.subject, task.description].some(text => text.toLocaleLowerCase("ru").includes(query)))
  );
  const dueOrder = (a, b) => a.due.localeCompare(b.due) || b.createdAt - a.createdAt;
  const comparators = {
    due: dueOrder,
    priority: (a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] || dueOrder(a, b),
    newest: (a, b) => b.createdAt - a.createdAt,
    title: (a, b) => a.title.localeCompare(b.title, "ru")
  };
  return selected.sort(comparators[filters.sort] ?? dueOrder);
}

export function summarize(tasks, today = localDateKey()) {
  const done = tasks.filter(task => task.status === "done").length;
  const active = tasks.length - done;
  const soon = tasks.filter(task => task.status !== "done" && dateDistance(task.due, today) >= 0 && dateDistance(task.due, today) <= 3).length;
  return { total: tasks.length, active, done, soon, percent: tasks.length ? Math.round(done / tasks.length * 100) : 0 };
}

export function fromTemplate(template, date = new Date()) {
  return { title: template.title, subject: template.subject, priority: template.priority, status: "todo", due: dateAfter(template.days, date), description: template.description };
}

export function makeDemoTasks(date = new Date()) {
  const base = Date.now();
  return [
    { id:"demo-1", title:"Подготовить отчёт по JavaScript", subject:"Клиентские скрипты", due:dateAfter(1,date), priority:"high", status:"progress", description:"Проверить требования, добавить результаты тестирования.", createdAt:base-4000 },
    { id:"demo-2", title:"Решить задачи из домашней работы", subject:"Математика", due:dateAfter(3,date), priority:"medium", status:"todo", description:"Задания 1–8, проверить ответы.", createdAt:base-3000 },
    { id:"demo-3", title:"Повторить термины к семинару", subject:"Английский", due:dateAfter(5,date), priority:"low", status:"todo", description:"Составить короткие карточки со словами.", createdAt:base-2000 },
    { id:"demo-4", title:"Отправить конспект лекции", subject:"Учёба", due:dateAfter(0,date), priority:"medium", status:"done", description:"Конспект оформлен и отправлен.", createdAt:base-1000 }
  ];
}
