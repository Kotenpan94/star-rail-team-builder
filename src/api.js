// Data layer: reads the community StarRailRes dataset straight from GitHub.
// Small index files load at start; the heavy ones (skills, promotions, items)
// load the first time someone opens a character.

export const RES = "https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/";
const DATA = `${RES}index_new/en/`;

export const asset = (path) => (path ? RES + path : "");

const cache = new Map();
const getJson = (file) => {
  if (!cache.has(file)) {
    const p = fetch(DATA + file).then((r) => {
      if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
      return r.json();
    });
    // Let a failed load be retried later instead of caching the failure.
    p.catch(() => cache.delete(file));
    cache.set(file, p);
  }
  return cache.get(file);
};

let roster = null;

// Returns { characters: [...], paths: {...}, elements: {...} }.
export async function loadRoster() {
  if (roster) return roster;
  const [chars, paths, elements] = await Promise.all([
    getJson("characters.json"),
    getJson("paths.json"),
    getJson("elements.json"),
  ]);

  const list = Object.values(chars).map((c) => ({
    ...c,
    pathName: paths[c.path]?.name ?? c.path,
    elementName: elements[c.element]?.name ?? c.element,
  }));

  // The Trailblazer is stored as "{NICKNAME}" once per path and per gender.
  // Keep one entry per path and give it a readable name.
  const seenTb = new Set();
  const out = [];
  for (const c of list) {
    if (c.name.includes("{NICKNAME}")) {
      if (seenTb.has(c.path)) continue;
      seenTb.add(c.path);
      c.name = "Trailblazer";
    }
    out.push(c);
  }

  // Characters that share a name (March 7th, Trailblazer) get their Path added.
  const counts = {};
  for (const c of out) counts[c.name] = (counts[c.name] || 0) + 1;
  for (const c of out) {
    c.displayName = counts[c.name] > 1 ? `${c.name} · ${c.pathName}` : c.name;
    c.search = `${c.displayName} ${c.pathName} ${c.elementName}`.toLowerCase();
  }

  out.sort((a, b) => b.rarity - a.rarity || a.displayName.localeCompare(b.displayName));
  roster = { characters: out, paths, elements };
  return roster;
}

export const findCharacter = (id) => roster?.characters.find((c) => c.id === id) ?? null;

// Everything the detail view needs for one character.
export async function loadDetails(character) {
  const [skills, promotions, items] = await Promise.all([
    getJson("character_skills.json"),
    getJson("character_promotions.json"),
    getJson("items.json"),
  ]);

  const promo = promotions[character.id];

  // Level 80 stats = last ascension phase, base + step * 79.
  let stats = null;
  if (promo?.values?.length) {
    const last = promo.values[promo.values.length - 1];
    const at80 = (s) => Math.round(s.base + s.step * 79);
    stats = { hp: at80(last.hp), atk: at80(last.atk), def: at80(last.def), spd: Math.round(last.spd.base) };
  }

  // Total materials for every ascension (Lv 20 -> 80).
  const totals = new Map();
  for (const phase of promo?.materials ?? []) {
    for (const { id, num } of phase) totals.set(id, (totals.get(id) || 0) + num);
  }
  const materials = [...totals].map(([id, num]) => ({
    id,
    num,
    name: items[id]?.name ?? `Item ${id}`,
    rarity: items[id]?.rarity ?? 1,
    icon: asset(items[id]?.icon),
  }));

  // One entry per skill type (Basic ATK, Skill, Ultimate, Talent, Memosprite, Elation, Technique).
  const wanted = ["Normal", "BPSkill", "Ultra", "Talent", "MemospriteSkill", "ElationDamage", "Maze"];
  const kit = character.skills
    .map((id) => skills[id])
    .filter((s) => s && wanted.includes(s.type) && s.simple_desc)
    .filter((s, i, arr) => arr.findIndex((o) => o.type === s.type) === i)
    .sort((a, b) => wanted.indexOf(a.type) - wanted.indexOf(b.type))
    .map((s) => ({ name: s.name, type: s.type_text, desc: s.simple_desc, icon: asset(s.icon) }));

  return { stats, materials, kit };
}
