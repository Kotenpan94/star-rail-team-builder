import { loadRoster, loadDetails, findCharacter, asset } from "./api.js";
import { getFavorites, isFavorite, toggleFavorite, clearFavorites } from "./store.js";
import {
  SIZE, ROLE, ROLE_LABEL, analyse, loadTeam, saveTeam, teamToHash, teamFromHash,
  getSavedTeams, saveNamedTeam, deleteSavedTeam,
} from "./team.js";
import { enableDrag } from "./drag.js";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const ui = {
  q: $("#q"),
  path: $("#f-path"),
  element: $("#f-element"),
  rarity: $("#f-rarity"),
  grid: $("#grid"),
  status: $("#status"),
  favGrid: $("#fav-grid"),
  favStatus: $("#fav-status"),
  dialog: $("#detail"),
  slots: $("#slots"),
  tq: $("#tq"),
  pickGrid: $("#pick-grid"),
  toast: $("#team-toast"),
};

let roster = null;
let team = loadTeam();
let armedSlot = null; // an empty slot the person tapped: the next pick goes there
let flashSlot = null; // slot to animate after the next render

const matches = (c, query) => query.trim().toLowerCase().split(/\s+/).filter(Boolean).every((w) => c.search.includes(w));
const icons = (c) => `
  <img src="${asset(roster.elements[c.element]?.icon)}" alt="${esc(c.elementName)}" title="${esc(c.elementName)}" width="18" height="18">
  <img src="${asset(roster.paths[c.path]?.icon_small)}" alt="${esc(c.pathName)}" title="${esc(c.pathName)}" width="18" height="18">`;

// ---------- character cards ----------

const card = (c) => `
  <li>
    <a class="card r${c.rarity}" href="#/c/${c.id}" data-el="${esc(c.element)}">
      <img src="${asset(c.icon)}" alt="" loading="lazy" width="96" height="96">
      <span class="name">${esc(c.displayName)}</span>
      <span class="tags">${icons(c)}</span>
      ${isFavorite(c.id) ? '<span class="heart" title="Favorite">♥</span>' : ""}
    </a>
  </li>`;

function renderGrid() {
  if (!roster) return;
  const list = roster.characters.filter(
    (c) =>
      (!ui.path.value || c.path === ui.path.value) &&
      (!ui.element.value || c.element === ui.element.value) &&
      (!ui.rarity.value || String(c.rarity) === ui.rarity.value) &&
      matches(c, ui.q.value)
  );
  ui.grid.innerHTML = list.map(card).join("");
  ui.status.textContent = list.length
    ? `${list.length} of ${roster.characters.length} characters`
    : "No characters match. Try a shorter name or clear a filter.";
}

function renderFavCount() {
  const n = getFavorites().length;
  $("#fav-count").textContent = n ? String(n) : "";
}

function renderFavorites() {
  renderFavCount();
  if (!roster) return;
  const favs = getFavorites().map(findCharacter).filter(Boolean);
  ui.favGrid.innerHTML = favs.map(card).join("");
  ui.favStatus.textContent = favs.length
    ? `${favs.length} saved on this device`
    : "No favorites yet. Open a character and press ♡ Favorite.";
  $("#clear-favs").hidden = !favs.length;
}

// ---------- team ----------

const members = () => team.map((id) => (id ? findCharacter(id) : null));
const inTeam = (c) => members().some((m) => m && m.name === c.name); // one Trailblazer / March 7th at a time

let toastTimer;
function toast(text) {
  ui.toast.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast.textContent = ""), 3500);
}

function setTeam(next, { silentUrl = false } = {}) {
  team = next;
  saveTeam(team);
  teamMats = null;
  if (!silentUrl && lastListView === "team" && !location.hash.startsWith("#/c/")) {
    history.replaceState(null, "", team.some(Boolean) ? teamToHash(team) : "#/team");
  }
  renderTeam();
}

function addToTeam(c) {
  if (inTeam(c)) {
    const same = members().find((m) => m && m.name === c.name);
    if (same.id === c.id) {
      removeFromTeam(team.indexOf(c.id));
      return "removed";
    }
    toast(`Only one ${c.name} can be in a team.`);
    return "blocked";
  }
  const free = armedSlot !== null && !team[armedSlot] ? armedSlot : team.indexOf(null);
  armedSlot = null;
  if (free === -1) {
    toast("The team is full. Remove someone first.");
    return "full";
  }
  const next = [...team];
  next[free] = c.id;
  flashSlot = free;
  setTeam(next);
  toast(`${c.displayName} joined the team.`);
  return "added";
}

// Drag and drop: a picker card onto a slot, or one slot onto another.
function dropOnSlot({ id, from, to }) {
  const c = findCharacter(id);
  if (!c) return;
  const next = [...team];
  if (from !== null) {
    if (from === to) return;
    [next[from], next[to]] = [next[to], next[from]];
    flashSlot = to;
    setTeam(next);
    toast(next[from] ? "Swapped places." : `Moved ${c.displayName} to slot ${to + 1}.`);
    return;
  }
  const at = team.indexOf(id);
  if (at !== -1) {
    // Already in the team: dropping on another slot moves them there.
    if (at === to) return;
    [next[at], next[to]] = [next[to], next[at]];
    flashSlot = to;
    setTeam(next);
    toast(`Moved ${c.displayName} to slot ${to + 1}.`);
    return;
  }
  const twin = team.findIndex((tid) => tid && findCharacter(tid)?.name === c.name);
  if (twin !== -1 && twin !== to) {
    toast(`Only one ${c.name} can be in a team.`);
    return;
  }
  const replaced = team[to] ? findCharacter(team[to]) : null;
  next[to] = id;
  armedSlot = null;
  flashSlot = to;
  setTeam(next);
  toast(replaced ? `${c.displayName} replaced ${replaced.displayName}.` : `${c.displayName} joined the team.`);
}

function removeFromTeam(i) {
  const c = findCharacter(team[i]);
  const next = [...team];
  next[i] = null;
  setTeam(next);
  if (c) toast(`${c.displayName} left the team.`);
}

function renderSlots() {
  const ms = members();
  ui.slots.innerHTML = ms
    .map((c, i) =>
      c
        ? `<li class="slot filled r${c.rarity}${flashSlot === i ? " flash" : ""}" data-el="${esc(c.element)}" data-drop-slot="${i}" data-drag-slot="${i}" data-drag-character="${c.id}">
            <a class="slot-art" href="#/c/${c.id}" aria-label="${esc(c.displayName)} details" draggable="false">
              <img src="${asset(c.preview)}" alt="" draggable="false">
            </a>
            <div class="slot-info">
              <span class="name">${esc(c.displayName)}</span>
              <span class="tags">${icons(c)}<span class="role role-${ROLE[c.path] ?? "support"}">${ROLE_LABEL[ROLE[c.path] ?? "support"]}</span></span>
            </div>
            <button type="button" class="slot-remove" data-slot="${i}" aria-label="Remove ${esc(c.displayName)}">×</button>
          </li>`
        : `<li class="slot empty${armedSlot === i ? " armed" : ""}" data-drop-slot="${i}">
            <button type="button" class="slot-add" data-slot="${i}" aria-pressed="${armedSlot === i}">
              <span class="plus" aria-hidden="true">+</span><span>${armedSlot === i ? "Pick someone" : `Slot ${i + 1}`}</span>
            </button>
          </li>`
    )
    .join("");
  flashSlot = null;
}

function renderPicker() {
  const list = roster.characters.filter((c) => matches(c, ui.tq.value));
  ui.pickGrid.innerHTML = list
    .map((c) => {
      const chosen = team.includes(c.id);
      return `<li>
        <button type="button" class="card pick r${c.rarity}${chosen ? " chosen" : ""}" data-id="${c.id}" data-drag-id="${c.id}" data-el="${esc(c.element)}" aria-pressed="${chosen}"
          title="${chosen ? "Remove from" : "Add to"} team (or drag onto a slot)">
          <img src="${asset(c.icon)}" alt="" loading="lazy" width="80" height="80" draggable="false">
          <span class="name">${esc(c.displayName)}</span>
          <span class="tags">${icons(c)}</span>
          ${chosen ? '<span class="check" aria-hidden="true">✓</span>' : ""}
        </button>
      </li>`;
    })
    .join("") || '<li class="status">No characters match.</li>';
}

function renderCheck() {
  const ms = members().filter(Boolean);
  const { roles, elements, tips } = analyse(ms);
  $("#roles").innerHTML = Object.entries(ROLE_LABEL)
    .map(([k, label]) => `
      <div class="role-meter role-${k}">
        <span>${label}</span>
        <span class="pips" aria-label="${roles[k]} of ${SIZE}">${Array.from({ length: SIZE }, (_, i) => `<i class="${i < roles[k] ? "on" : ""}"></i>`).join("")}</span>
      </div>`)
    .join("");
  $("#elements").innerHTML = Object.keys(roster.elements)
    .map((id) => {
      const on = elements.has(id);
      return `<span class="el-dot${on ? " on" : ""}" data-el="${esc(id)}" title="${esc(roster.elements[id].name)}${on ? "" : " (not covered)"}">
        <img src="${asset(roster.elements[id].icon)}" alt="${esc(roster.elements[id].name)}" width="22" height="22"></span>`;
    })
    .join("");
  $("#tips").innerHTML = ms.length
    ? tips.map((t) => `<li class="tip ${t.level}">${esc(t.text)}</li>`).join("")
    : '<li class="tip info">Drag characters onto the slots, or tap one to add it. On a phone, press and hold to drag.</li>';
}

function renderSaved() {
  const saved = getSavedTeams();
  $("#saved").innerHTML = saved
    .map((t) => {
      const faces = t.slots
        .map((id) => findCharacter(id ?? ""))
        .map((c) => (c ? `<img src="${asset(c.icon)}" alt="${esc(c.displayName)}" title="${esc(c.displayName)}" width="32" height="32" loading="lazy">` : '<span class="ghost-face"></span>'))
        .join("");
      return `<li>
        <button type="button" class="saved-load" data-name="${esc(t.name)}" title="Load this team">
          <span class="faces">${faces}</span><span class="saved-name">${esc(t.name)}</span>
        </button>
        <button type="button" class="saved-del" data-name="${esc(t.name)}" aria-label="Delete ${esc(t.name)}">×</button>
      </li>`;
    })
    .join("");
}

let teamMats = null; // cached total for the current team, cleared when it changes

function renderTeamMats() {
  const list = $("#team-mats");
  const btn = $("#team-mats-btn");
  const hasMembers = team.some(Boolean);
  btn.disabled = !hasMembers;
  if (!teamMats) {
    list.innerHTML = "";
    btn.hidden = false;
    return;
  }
  btn.hidden = true;
  list.innerHTML = teamMats
    .map((m) => `
      <li class="r${m.rarity}">
        <img src="${m.icon}" alt="" width="40" height="40" loading="lazy">
        <span>${esc(m.name)}</span><b>×${m.num.toLocaleString()}</b>
      </li>`)
    .join("");
}

async function showTeamMats() {
  const btn = $("#team-mats-btn");
  const ms = members().filter(Boolean);
  if (!ms.length) return;
  btn.disabled = true;
  btn.textContent = "Loading…";
  try {
    const all = await Promise.all(ms.map(loadDetails));
    const totals = new Map();
    for (const d of all) {
      for (const m of d.materials) {
        const prev = totals.get(m.id);
        totals.set(m.id, prev ? { ...prev, num: prev.num + m.num } : { ...m });
      }
    }
    // Credits first, then rarest first.
    teamMats = [...totals.values()].sort((a, b) => (a.id === "2" ? -1 : b.id === "2" ? 1 : b.rarity - a.rarity || a.name.localeCompare(b.name)));
  } catch (err) {
    console.error(err);
    toast("Could not load materials. Check your connection and try again.");
  }
  btn.textContent = "Show materials";
  renderTeamMats();
}

function renderTeam() {
  if (!roster) return;
  renderSlots();
  renderPicker();
  renderCheck();
  renderSaved();
  renderTeamMats();
  if (ui.dialog.open) syncTeamButton($("#d-team").dataset.id);
}

// ---------- detail ----------

let detailToken = 0;

async function openDetail(id) {
  const c = findCharacter(id);
  if (!c) {
    location.hash = `#/${lastListView}`;
    return;
  }
  const token = ++detailToken;
  $("#d-name").textContent = c.displayName;
  $("#d-stars").textContent = "★".repeat(c.rarity);
  $("#d-stars").className = `stars r${c.rarity}`;
  $("#d-meta").innerHTML = `
    <span class="chip"><img src="${asset(roster.elements[c.element]?.icon)}" alt="" width="20" height="20">${esc(c.elementName)}</span>
    <span class="chip"><img src="${asset(roster.paths[c.path]?.icon_small)}" alt="" width="20" height="20">${esc(c.pathName)}</span>
    <span class="chip role role-${ROLE[c.path] ?? "support"}">${ROLE_LABEL[ROLE[c.path] ?? "support"]}</span>`;
  ui.dialog.dataset.el = c.element;
  const img = $("#d-img");
  img.src = asset(c.preview);
  img.alt = c.displayName;
  syncFavButton(c.id);
  syncTeamButton(c.id);
  $("#d-info").innerHTML = '<p class="status">Loading details…</p>';
  if (!ui.dialog.open) ui.dialog.showModal();

  try {
    const d = await loadDetails(c);
    if (token !== detailToken) return; // another character was opened meanwhile
    $("#d-info").innerHTML = detailHtml(d);
  } catch (err) {
    if (token !== detailToken) return;
    console.error(err);
    $("#d-info").innerHTML = '<p class="status">Could not load details. Check your connection and reopen.</p>';
  }
}

const detailHtml = ({ stats, materials, kit }) => `
  ${stats ? `
  <h3>Level 80 base stats</h3>
  <dl class="stats">
    <div><dt>HP</dt><dd>${stats.hp}</dd></div>
    <div><dt>ATK</dt><dd>${stats.atk}</dd></div>
    <div><dt>DEF</dt><dd>${stats.def}</dd></div>
    <div><dt>SPD</dt><dd>${stats.spd}</dd></div>
  </dl>` : ""}
  ${materials.length ? `
  <h3>Ascension materials (Lv 20 → 80)</h3>
  <ul class="mats">
    ${materials.map((m) => `
      <li class="r${m.rarity}">
        <img src="${m.icon}" alt="" width="40" height="40" loading="lazy">
        <span>${esc(m.name)}</span><b>×${m.num.toLocaleString()}</b>
      </li>`).join("")}
  </ul>` : ""}
  ${kit.length ? `
  <h3>Kit</h3>
  <ul class="kit">
    ${kit.map((s) => `
      <li>
        <img src="${s.icon}" alt="" width="36" height="36" loading="lazy">
        <div><b>${esc(s.name)}</b> <small>${esc(s.type)}</small><p>${esc(s.desc)}</p></div>
      </li>`).join("")}
  </ul>` : ""}`;

function syncFavButton(id) {
  const fav = isFavorite(id);
  const btn = $("#d-fav");
  btn.textContent = fav ? "♥ Favorited" : "♡ Favorite";
  btn.setAttribute("aria-pressed", String(fav));
  btn.dataset.id = id;
}

function syncTeamButton(id) {
  const btn = $("#d-team");
  const there = team.includes(id);
  btn.textContent = there ? "✓ In team" : "+ Add to team";
  btn.setAttribute("aria-pressed", String(there));
  btn.dataset.id = id;
}

// ---------- routing ----------

let lastListView = "team";
const VIEWS = ["team", "characters", "favorites", "about"];

function route() {
  const [, view = "team", arg] = location.hash.split("/");
  const listView = view === "c" ? lastListView : view;
  const active = VIEWS.includes(listView) ? listView : "team";
  lastListView = active;

  for (const v of VIEWS) $(`#view-${v}`).hidden = v !== active;
  document.querySelectorAll(".tabs a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.tab === active));

  if (active === "favorites") renderFavorites();

  // A shared link (#/team/1309,1005,...) replaces the current team.
  if (view === "team" && arg !== undefined && roster) {
    const seen = new Set();
    const next = teamFromHash(arg).map((id) => {
      const c = id && findCharacter(id);
      if (!c || seen.has(c.name)) return null;
      seen.add(c.name);
      return id;
    });
    if (next.join() !== team.join()) {
      setTeam(next, { silentUrl: true });
      toast("Loaded a shared team.");
    }
  }
  if (active === "team" && roster && view !== "c") {
    history.replaceState(null, "", team.some(Boolean) ? teamToHash(team) : "#/team");
  }

  if (view === "c" && arg) {
    if (roster) openDetail(arg); // before data loads, init() calls route() again
  } else if (ui.dialog.open) ui.dialog.close();
}

// ---------- events ----------

for (const el of [ui.q, ui.path, ui.element, ui.rarity]) el.addEventListener("input", renderGrid);
ui.tq.addEventListener("input", renderPicker);

ui.pickGrid.addEventListener("click", (e) => {
  const btn = e.target.closest(".pick");
  if (!btn) return;
  addToTeam(findCharacter(btn.dataset.id));
});

ui.slots.addEventListener("click", (e) => {
  const rm = e.target.closest(".slot-remove");
  if (rm) return removeFromTeam(Number(rm.dataset.slot));
  const add = e.target.closest(".slot-add");
  if (add) {
    const i = Number(add.dataset.slot);
    armedSlot = armedSlot === i ? null : i;
    renderSlots();
    if (armedSlot !== null) toast(`Pick a character for slot ${i + 1}.`);
  }
});

$("#d-fav").addEventListener("click", (e) => {
  toggleFavorite(e.currentTarget.dataset.id);
  syncFavButton(e.currentTarget.dataset.id);
  renderGrid();
  renderFavorites();
});

$("#d-team").addEventListener("click", (e) => {
  const c = findCharacter(e.currentTarget.dataset.id);
  const result = addToTeam(c);
  syncTeamButton(c.id);
  if (result === "full" || result === "blocked") {
    // The toast lives on the Team page; show the reason on the button too.
    const btn = e.currentTarget;
    btn.textContent = result === "full" ? "Team is full" : `${c.name} is already in`;
    setTimeout(() => syncTeamButton(c.id), 1800);
  }
});

$("#clear-favs").addEventListener("click", () => {
  if (!confirm("Remove all favorites from this device?")) return;
  clearFavorites();
  renderFavorites();
  renderGrid();
});

$("#save-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("#team-name").value.trim();
  if (!name) return;
  if (!team.some(Boolean)) return toast("Add someone to the team before saving it.");
  saveNamedTeam(name, team);
  $("#team-name").value = "";
  renderSaved();
  toast(`Saved “${name}”.`);
});

$("#saved").addEventListener("click", (e) => {
  const load = e.target.closest(".saved-load");
  const del = e.target.closest(".saved-del");
  if (load) {
    const t = getSavedTeams().find((x) => x.name === load.dataset.name);
    if (t) {
      setTeam(t.slots);
      toast(`Loaded “${t.name}”.`);
    }
  } else if (del) {
    if (!confirm(`Delete the saved team “${del.dataset.name}”?`)) return;
    deleteSavedTeam(del.dataset.name);
    renderSaved();
  }
});

$("#copy-link").addEventListener("click", async () => {
  if (!team.some(Boolean)) return toast("Add someone to the team first.");
  const url = new URL(teamToHash(team), location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    toast("Share link copied.");
  } catch {
    prompt("Copy this link:", url);
  }
});

$("#clear-team").addEventListener("click", () => {
  if (!team.some(Boolean)) return;
  setTeam(Array(SIZE).fill(null));
  toast("Team cleared.");
});

$("#team-mats-btn").addEventListener("click", showTeamMats);
$("#jump-check").addEventListener("click", () => $("#team-panel").scrollIntoView({ behavior: "smooth", block: "start" }));

const leaveDetail = () => {
  if (location.hash.startsWith("#/c/")) location.hash = lastListView === "team" && team.some(Boolean) ? teamToHash(team) : `#/${lastListView}`;
};
$("#d-close").addEventListener("click", () => ui.dialog.close());
ui.dialog.addEventListener("close", leaveDetail);
ui.dialog.addEventListener("click", (e) => {
  if (e.target === ui.dialog) ui.dialog.close(); // click on the backdrop
});

window.addEventListener("hashchange", route);

enableDrag({
  root: $("#view-team"),
  slotsEl: ui.slots,
  onDrop: dropOnSlot,
  onRemove: removeFromTeam,
  canStart: () => !!roster,
});

// ---------- start ----------

(async function init() {
  renderFavCount();
  route();
  try {
    roster = await loadRoster();
  } catch (err) {
    console.error(err);
    ui.status.textContent = "Could not load character data. Check your connection and refresh.";
    $("#tips").innerHTML = '<li class="tip warn">Could not load character data. Check your connection and refresh.</li>';
    return;
  }
  // Drop saved ids the dataset no longer has.
  team = team.map((id) => (id && findCharacter(id) ? id : null));

  const opts = (obj, ids) => ids.map((id) => `<option value="${esc(id)}">${esc(obj[id]?.name ?? id)}</option>`).join("");
  const used = (key) => [...new Set(roster.characters.map((c) => c[key]))];
  ui.path.insertAdjacentHTML("beforeend", opts(roster.paths, used("path").sort((a, b) => roster.paths[a].name.localeCompare(roster.paths[b].name))));
  ui.element.insertAdjacentHTML("beforeend", opts(roster.elements, used("element").sort()));

  // Short "all" labels on narrow screens so the three selects fit one row.
  const narrow = matchMedia("(max-width: 640px)");
  const setAllLabels = () => {
    for (const [sel, word] of [[ui.path, "Path"], [ui.element, "Element"], [ui.rarity, "Rarity"]]) {
      sel.options[0].textContent = narrow.matches ? word : `${word}: all`;
    }
  };
  narrow.addEventListener("change", setAllLabels);
  setAllLabels();

  renderGrid();
  renderTeam();
  route();
})();
