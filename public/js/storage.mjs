import { isStoredTask, makeDemoTasks } from "./model.mjs";

export const STORAGE_KEY = "campusplan.tasks.v1";

export function loadTasks(storage, seed = makeDemoTasks) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return { tasks: seed(), firstRun: true, warning: "" };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isStoredTask)
      || new Set(parsed.map(task => task.id)).size !== parsed.length) {
      throw new Error("Invalid task data");
    }
    return { tasks: parsed, firstRun: false, warning: "" };
  } catch {
    return { tasks: [], firstRun: false, warning: "Не удалось восстановить сохранённые задачи. Проверьте доступ к хранилищу." };
  }
}

export function saveTasks(storage, tasks) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    return true;
  } catch {
    return false;
  }
}
