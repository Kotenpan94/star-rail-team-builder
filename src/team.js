// Team state (4 slots), saved teams, share links and a simple team check.

export const SIZE = 4;
const CURRENT = "srtb-team-v1";
const SAVED = "srtb-saved-teams-v1";

const readJson = (key, fallback) => {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: the team just won't persist */
  }
};

const clean = (ids) => {
  const out = Array.from({ length: SIZE }, (_, i) => (typeof ids?.[i] === "string" && ids[i] ? ids[i] : null));
  return out;
};

export const loadTeam = () => clean(readJson(CURRENT, []));
export const saveTeam = (slots) => writeJson(CURRENT, clean(slots));

// ---------- share links: #/team/1309,1005,,1208 ----------

export const teamToHash = (slots) => `#/team/${slots.map((id) => id ?? "").join(",")}`;
export const teamFromHash = (arg) => clean((arg ?? "").split(",").map((s) => s.trim()));

// ---------- saved teams ----------

export const getSavedTeams = () => {
  const list = readJson(SAVED, []);
  return Array.isArray(list)
    ? list.filter((t) => t && typeof t.name === "string" && Array.isArray(t.slots)).map((t) => ({ ...t, slots: clean(t.slots) }))
    : [];
};

export const saveNamedTeam = (name, slots) => {
  const list = getSavedTeams().filter((t) => t.name.toLowerCase() !== name.toLowerCase());
  list.unshift({ name, slots: clean(slots), saved: Date.now() });
  writeJson(SAVED, list.slice(0, 30));
};

export const deleteSavedTeam = (name) => writeJson(SAVED, getSavedTeams().filter((t) => t.name !== name));

// ---------- team check ----------

// What each Path usually does in a team.
export const ROLE = {
  Warrior: "dps",   // Destruction
  Rogue: "dps",     // The Hunt
  Mage: "dps",      // Erudition
  Elation: "dps",   // Elation
  Shaman: "support", // Harmony
  Warlock: "support", // Nihility
  Memory: "support", // Remembrance
  Knight: "sustain", // Preservation
  Priest: "sustain", // Abundance
};
export const ROLE_LABEL = { dps: "Damage", support: "Support", sustain: "Sustain" };

export function analyse(members) {
  const roles = { dps: 0, support: 0, sustain: 0 };
  for (const c of members) roles[ROLE[c.path] ?? "support"]++;
  const elements = new Set(members.map((c) => c.element));

  const tips = [];
  if (members.length === 0) return { roles, elements, tips };
  if (roles.dps === 0) tips.push({ level: "warn", text: "No damage Path yet (Destruction, Hunt, Erudition or Elation). Fine if your damage comes from Nihility, like a DoT team." });
  if (roles.sustain === 0) tips.push({ level: "warn", text: "No sustain. An Abundance healer or a Preservation shielder keeps the team alive." });
  if (roles.sustain > 1 && members.length === SIZE) tips.push({ level: "info", text: "Two sustains is safe, but you trade away damage." });
  if (roles.dps > 2) tips.push({ level: "info", text: `${roles.dps} damage dealers will compete for turns and buffs.` });
  if (members.length === SIZE && roles.dps >= 1 && roles.sustain === 1 && roles.support >= 1) {
    tips.push({ level: "good", text: "Balanced lineup: damage, support and sustain are all covered." });
  }
  if (members.length < SIZE) tips.push({ level: "info", text: `${SIZE - members.length} open slot${SIZE - members.length > 1 ? "s" : ""}.` });
  return { roles, elements, tips };
}
