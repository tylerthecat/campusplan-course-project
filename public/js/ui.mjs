import { STATUSES, PRIORITIES, dateDistance, localDateKey } from "./model.mjs";

export function element(tag, classes = "", text = "") {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  if (text !== "") node.textContent = text;
  return node;
}

function tag(text, extra = "") { return element("span", `tag ${extra}`.trim(), text); }

export function formatDate(date) {
  const parts = date.split("-");
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function deadlineLabel(task) {
  const days = dateDistance(task.due, localDateKey());
  if (task.status === "done") return formatDate(task.due);
  if (days < 0) return `Просрочено · ${formatDate(task.due)}`;
  if (days === 0) return "Сегодня";
  if (days === 1) return "Завтра";
  return formatDate(task.due);
}

function actionButton(text, action, id, label, extra = "") {
  const btn = element("button", `icon-button ${extra}`.trim(), text);
  btn.type = "button";
  btn.dataset.action = action;
  btn.dataset.id = id;
  btn.setAttribute("aria-label", label);
  return btn;
}

export function renderTasks(container, tasks) {
  const fragment = document.createDocumentFragment();
  for (const task of tasks) {
    const row = element("article", `task ${task.status === "done" ? "task-done" : ""}`.trim());
    const check = actionButton(task.status === "done" ? "✓" : "", "toggle", task.id, task.status === "done" ? "Вернуть задачу в план" : "Отметить как выполненную");
    check.className = "task-check";
    check.setAttribute("aria-pressed", String(task.status === "done"));
    const content = element("div", "task-content");
    content.append(element("h3", "task-title", task.title));
    if (task.description) content.append(element("p", "task-desc", task.description));
    const meta = element("div", "task-meta");
    meta.append(
      tag(task.subject),
      tag(PRIORITIES[task.priority] + " приоритет", "priority-" + task.priority),
      tag(STATUSES[task.status], "status-" + task.status),
      tag(deadlineLabel(task), task.status !== "done" && dateDistance(task.due) < 0 ? "overdue" : "")
    );
    content.append(meta);
    const actions = element("div", "task-actions");
    actions.append(actionButton("Изменить", "edit", task.id, "Редактировать задачу"), actionButton("Удалить", "delete", task.id, "Удалить задачу", "delete-button"));
    row.append(check, content, actions);
    fragment.append(row);
  }
  container.replaceChildren(fragment);
}

export function renderStats(stats, refs) {
  refs.total.textContent = String(stats.total);
  refs.active.textContent = String(stats.active);
  refs.soon.textContent = String(stats.soon);
  refs.done.textContent = `${stats.percent}%`;
  refs.progress.setAttribute("aria-valuenow", String(stats.percent));
  refs.progress.firstElementChild.style.width = `${stats.percent}%`;
}

export function renderTemplates(container, templates) {
  const fragment = document.createDocumentFragment();
  for (const template of templates) {
    const card = element("article", "template-card");
    const meta = element("div", "task-meta");
    meta.append(tag(template.subject), tag(PRIORITIES[template.priority], "priority-" + template.priority));
    const button = element("button", "button primary", "Использовать шаблон");
    button.type = "button";
    button.dataset.template = template.id;
    card.append(meta, element("h3", "", template.title), element("p", "", template.description),
      element("div", "tag", "Рекомендуемый срок: " + template.days + " дн."), button);
    fragment.append(card);
  }
  container.replaceChildren(fragment);
}

export function setTemplateState(container, kind, message = "") {
  container.hidden = kind === "ready";
  container.className = kind === "error" ? "empty error-state" : "empty";
  container.replaceChildren();
  if (kind === "loading") container.append(element("div", "loader"), element("p", "", "Загружаем учебные шаблоны…"));
  if (kind === "empty") container.append(element("h3", "", "Шаблоны не найдены"), element("p", "", "Измените поисковый запрос или предмет."));
  if (kind === "error") {
    container.append(element("h3", "", "Не удалось загрузить каталог"), element("p", "", message));
    const retry = element("button", "button secondary", "Повторить запрос"); retry.type = "button"; retry.dataset.retry = "true";
    container.append(retry);
  }
}
