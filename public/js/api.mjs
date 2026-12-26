const CACHE_TIME = 5 * 60 * 1000;
const allowedPriorities = ["high", "medium", "low"];

function isTemplate(value) {
  return value && typeof value.id === "string" && typeof value.title === "string"
    && typeof value.subject === "string" && typeof value.description === "string"
    && allowedPriorities.includes(value.priority) && Number.isInteger(value.days) && value.days >= 0 && value.days <= 90;
}

export function createTemplateClient({ fetcher = globalThis.fetch.bind(globalThis), endpoint = "/api/templates", timeout = 8000, clock = Date.now } = {}) {
  let cached = null;
  let cachedAt = 0;
  let pending = null;
  return {
    async getTemplates({ force = false } = {}) {
      if (pending) return pending;
      if (!force && cached && clock() - cachedAt < CACHE_TIME) return cached;
      pending = (async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        try {
          const response = await fetcher(endpoint, { signal: controller.signal, headers: { Accept: "application/json" } });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!Array.isArray(payload.templates) || !payload.templates.every(isTemplate)
            || new Set(payload.templates.map(item => item.id)).size !== payload.templates.length) {
            throw new Error("Некорректный формат ответа");
          }
          cached = payload.templates;
          cachedAt = clock();
          return cached;
        } finally {
          clearTimeout(timer);
        }
      })();
      try { return await pending; }
      finally { pending = null; }
    }
  };
}

export function filterTemplates(templates, query = "", subject = "all") {
  const normalized = query.trim().toLocaleLowerCase("ru");
  return templates.filter(template =>
    (subject === "all" || template.subject === subject) &&
    (!normalized || [template.title, template.subject, template.description].some(text => text.toLocaleLowerCase("ru").includes(normalized)))
  );
}
