const ROLE_NAMES = ['Frontend', 'Backend', 'DevOps', 'Designer', 'QA'];
const PRIORITY_WEIGHTS = { high: 3, medium: 2, normal: 1, low: 1 };

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildDuplicateFilters(title = '', description = '') {
  return [title, description]
    .map((value) => value.trim())
    .filter(Boolean)
    .flatMap((value) => {
      const expression = new RegExp(escapeRegex(value), 'i');
      return [
        { title: { $regex: expression } },
        { description: { $regex: expression } },
      ];
    });
}

export function normalizeRecommendedRole(value) {
  if (typeof value !== 'string') return null;
  return ROLE_NAMES.find((role) => role.toLowerCase() === value.trim().toLowerCase()) || null;
}

export function classifyTaskByKeywords(text) {
  const value = text.toLowerCase();
  if (/(react|vue|angular|interface|frontend|\bui\b)/.test(value)) return 'Frontend';
  if (/(node|java|python|api|database|backend)/.test(value)) return 'Backend';
  if (/(devops|docker|kubernetes|\bk8s\b|ci\/cd|nginx)/.test(value)) return 'DevOps';
  if (/(design|figma|\bux\b)/.test(value)) return 'Designer';
  if (/(test|\bqa\b|automation)/.test(value)) return 'QA';
  return null;
}

export function calculateLoadScore(tasks, now = new Date()) {
  return tasks.reduce((score, task) => {
    const weight = PRIORITY_WEIGHTS[String(task.priority).toLowerCase()] || 1;
    if (!task.date) return score + weight;

    const daysLeft = (new Date(task.date) - now) / (1000 * 60 * 60 * 24);
    return score + (daysLeft <= 0 ? weight * 0.5 : weight);
  }, 0);
}
