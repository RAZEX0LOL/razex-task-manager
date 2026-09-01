// Из текста достаём тех, кого реально упомянули: имя должно совпасть
// с участником задачи, иначе это просто символ @ в тексте.
export const extractMentionIds = (text, candidates = []) =>
  candidates
    .filter((person) => person.name && text.includes(`@${person.name}`))
    .map((person) => person._id);
