import { validateTask, selectTasks, summarize, fromTemplate, dateAfter, localDateKey } from "./model.mjs";
import { loadTasks, saveTasks } from "./storage.mjs";
import { createTemplateClient, filterTemplates } from "./api.mjs";
import { renderTasks, renderStats, renderTemplates, setTemplateState } from "./ui.mjs";

const $ = id => document.getElementById(id);
const storage = {
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value)
};
const restored = loadTasks(storage);
let tasks = restored.tasks;
let editId = null;
let templates = [];
let templateStatus = "idle";
let queryTimer, templateTimer, toastTimer;
const client = createTemplateClient();
const defaultFilters = { query: "", status: "all", priority: "all", sort: "due" };
let filters = { ...defaultFilters };
const refs = { total: $("statTotal"), active: $("statActive"), soon: $("statSoon"), done: $("statDone"), progress: $("progressBar") };
const formFields = { title: $("titleInput"), subject: $("subjectInput"), due: $("dueInput"), priority: $("priorityInput"), status: $("statusInput"), description: $("descriptionInput") };

function toast(message) {
  clearTimeout(toastTimer);
  $("toast").textContent = message;
  $("toast").hidden = false;
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 4000);
}

function persist(message) {
  const saved = saveTasks(storage, tasks);
  toast(saved ? message : "Изменения доступны в текущем сеансе, но записать их в хранилище не удалось.");
}

function renderTaskList() {
  const visible = selectTasks(tasks, filters);
  renderTasks($("taskList"), visible);
  $("resultCount").textContent = `Показано ${visible.length} из ${tasks.length}`;
  $("taskEmpty").hidden = visible.length > 0;
  if (!visible.length) {
    $("emptyTitle").textContent = tasks.length ? "Задачи не найдены" : "Задач пока нет";
    $("emptyText").textContent = tasks.length ? "Попробуйте изменить поисковый запрос или сбросить фильтры." : "Добавьте первую задачу или выберите готовый шаблон.";
    $("emptyAction").textContent = tasks.length ? "Сбросить фильтры" : "Добавить задачу";
  }
}

function renderAll() {
  renderStats(summarize(tasks), refs);
  renderTaskList();
}

function resetFilters() {
  clearTimeout(queryTimer);
  filters = { ...defaultFilters };
  $("taskSearch").value = "";
  $("statusFilter").value = "all";
  $("priorityFilter").value = "all";
  $("sortFilter").value = "due";
  renderTaskList();
}

function readFilters() {
  filters = { query: $("taskSearch").value, status: $("statusFilter").value, priority: $("priorityFilter").value, sort: $("sortFilter").value };
  renderTaskList();
}

function openDialog(values = null, id = null) {
  editId = id;
  $("dialogTitle").textContent = id ? "Редактирование задачи" : (values ? "Задача из шаблона" : "Новая задача");
  $("formError").hidden = true;
  $("formError").textContent = "";
  const initial = values || { title: "", subject: "", due: dateAfter(1), priority: "medium", status: "todo", description: "" };
  for (const [key, node] of Object.entries(formFields)) node.value = initial[key] ?? "";
  $("taskDialog").showModal();
  formFields.title.focus();
}

function closeDialog() {
  $("taskDialog").close();
  editId = null;
}

function newId() {
  return globalThis.crypto?.randomUUID?.() || `task-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function submitTask(event) {
  event.preventDefault();
  const input = Object.fromEntries(Object.entries(formFields).map(([field, node]) => [field, node.value]));
  const result = validateTask(input);
  if (!result.ok) {
    $("formError").textContent = result.errors.join(" ");
    $("formError").hidden = false;
    return;
  }
  const updating = Boolean(editId);
  if (updating) {
    const task = tasks.find(item => item.id === editId);
    if (!task) { closeDialog(); toast("Задача уже удалена."); return; }
    tasks = tasks.map(item => item.id === editId ? { ...item, ...result.value } : item);
  } else {
    tasks = [...tasks, { ...result.value, id: newId(), createdAt: Date.now() }];
  }
  closeDialog();
  if (location.hash !== "#tasks") location.hash = "tasks";
  showView("tasks");
  if (!updating) resetFilters();
  renderAll();
  persist(updating ? "Изменения сохранены." : "Задача добавлена в план.");
}

function onTaskAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const task = tasks.find(item => item.id === button.dataset.id);
  if (!task) return;
  if (button.dataset.action === "edit") openDialog(task, task.id);
  if (button.dataset.action === "toggle") {
    const status = task.status === "done" ? "todo" : "done";
    tasks = tasks.map(item => item.id === task.id ? { ...item, status } : item);
    renderAll();
    persist(status === "done" ? "Задача выполнена." : "Задача возвращена в план.");
  }
  if (button.dataset.action === "delete" && window.confirm(`Удалить задачу «${task.title}»?`)) {
    tasks = tasks.filter(item => item.id !== task.id);
    renderAll();
    persist("Задача удалена.");
  }
}

function updateTemplateSubject() {
  const select = $("templateSubject");
  const current = select.value;
  select.replaceChildren(new Option("Все предметы", "all"));
  const subjects = [...new Set(templates.map(item => item.subject))].sort((a,b) => a.localeCompare(b,"ru"));
  for (const subject of subjects) select.add(new Option(subject, subject));
  select.value = subjects.includes(current) ? current : "all";
}

function renderTemplateList() {
  if (templateStatus !== "ready") return;
  const visible = filterTemplates(templates, $("templateSearch").value, $("templateSubject").value);
  $("templateCount").textContent = `Найдено ${visible.length} из ${templates.length} · данные REST API`;
  renderTemplates($("templateList"), visible);
  setTemplateState($("templateState"), visible.length ? "ready" : "empty");
}

async function loadTemplates(force = false) {
  if (templateStatus === "loading") return;
  templateStatus = "loading";
  $("reloadTemplates").disabled = true;
  $("templateCount").textContent = "Выполняется HTTP-запрос";
  $("templateList").replaceChildren();
  setTemplateState($("templateState"), "loading");
  try {
    templates = await client.getTemplates({ force });
    updateTemplateSubject();
    templateStatus = "ready";
    renderTemplateList();
  } catch {
    templateStatus = "error";
    $("templateCount").textContent = "Не удалось получить данные";
    setTemplateState($("templateState"), "error", "Проверьте, запущен ли локальный сервер, и повторите запрос.");
  } finally { $("reloadTemplates").disabled = false; }
}

function showView(view) {
  const tasksActive = view === "tasks";
  $("tasksView").hidden = !tasksActive;
  $("templatesView").hidden = tasksActive;
  $("tasksTab").classList.toggle("active", tasksActive);
  $("templatesTab").classList.toggle("active", !tasksActive);
  if (tasksActive) { $("tasksTab").setAttribute("aria-current", "page"); $("templatesTab").removeAttribute("aria-current"); }
  else { $("templatesTab").setAttribute("aria-current", "page"); $("tasksTab").removeAttribute("aria-current"); }
  if (!tasksActive && templateStatus === "idle") loadTemplates();
  if (tasksActive) renderAll();
}

function exportTasks() {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = "campusplan-" + localDateKey() + ".json";
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Файл плана подготовлен.");
}

$("todayText").textContent = new Intl.DateTimeFormat("ru-RU", { weekday:"long", day:"numeric", month:"long" }).format(new Date());
$("tasksTab").addEventListener("click", () => { location.hash = "tasks"; });
$("templatesTab").addEventListener("click", () => { location.hash = "templates"; });
window.addEventListener("hashchange", () => showView(location.hash === "#templates" ? "templates" : "tasks"));
for (const id of ["topAdd","addTaskBtn"]) $(id).addEventListener("click", () => openDialog());
$("taskForm").addEventListener("submit", submitTask);
for (const id of ["closeDialog","cancelDialog"]) $(id).addEventListener("click", closeDialog);
$("taskDialog").addEventListener("close", () => { editId = null; });
$("taskList").addEventListener("click", onTaskAction);
$("taskSearch").addEventListener("input", () => {
  clearTimeout(queryTimer); queryTimer = setTimeout(readFilters, 160);
});
for (const id of ["statusFilter","priorityFilter","sortFilter"]) $(id).addEventListener("change", () => {
  clearTimeout(queryTimer); readFilters();
});
$("resetFilters").addEventListener("click", resetFilters);
$("emptyAction").addEventListener("click", () => tasks.length ? resetFilters() : openDialog());
$("exportBtn").addEventListener("click", exportTasks);
$("reloadTemplates").addEventListener("click", () => loadTemplates(true));
$("templateState").addEventListener("click", event => { if (event.target.closest("[data-retry]")) loadTemplates(true); });
$("templateSearch").addEventListener("input", () => { clearTimeout(templateTimer); templateTimer = setTimeout(renderTemplateList, 160); });
$("templateSubject").addEventListener("change", renderTemplateList);
$("templateList").addEventListener("click", event => {
  const button = event.target.closest("button[data-template]");
  const template = button && templates.find(item => item.id === button.dataset.template);
  if (template) openDialog(fromTemplate(template));
});

showView(location.hash === "#templates" ? "templates" : "tasks");
if (restored.firstRun && !saveTasks(storage, tasks)) toast("Не удалось сохранить демонстрационные задачи.");
if (restored.warning) toast(restored.warning);
