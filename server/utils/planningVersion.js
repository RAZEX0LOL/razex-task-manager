export const planningVersionFilter = (version) => version === 0
  ? { $or: [{ planningVersion: 0 }, { planningVersion: { $exists: false } }] }
  : { planningVersion: version };
