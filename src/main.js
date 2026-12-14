import { loadRoster, loadDetails, findCharacter, asset } from "./api.js";
import { getFavorites, isFavorite, toggleFavorite, clearFavorites } from "./store.js";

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
};

let roster = null;

// ---------- cards ----------

const card = (c) => `
  <li>
    <a class="card r${c.rarity}" href="#/c/${c.id}" data-el="${esc(c.element)}">
      <img src="${asset(c.icon)}" alt="" loading="lazy" width="96" height="96">
      <span class="name">${esc(c.displayName)}</span>
      <span class="tags">
        <img src="${asset(roster.elements[c.element]?.icon)}" alt="${esc(c.elementName)}" title="${esc(c.elementName)}" width="18" height="18">
        <img src="${asset(roster.paths[c.path]?.icon_small)}" alt="${esc(c.pathName)}" title="${esc(c.pathName)}" width="18" height="18">
        ${isFavorite(c.id) ? '<span class="heart" title="Favorite">♥</span>' : ""}
      </span>
    </a>
  </li>`;

function renderGrid() {
  if (!roster) return;
  const q = ui.q.value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const list = roster.characters.filter(
    (c) =>
      (!ui.path.value || c.path === ui.path.value) &&
      (!ui.element.value || c.element === ui.element.value) &&
      (!ui.rarity.value || String(c.rarity) === ui.rarity.value) &&
      words.every((w) => c.search.includes(w))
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

// ---------- detail ----------

let detailToken = 0;

async function openDetail(id) {
  const c = findCharacter(id);
  if (!c) {
    location.hash = "#/characters";
    return;
  }
  const token = ++detailToken;
  $("#d-name").textContent = c.displayName;
  $("#d-stars").textContent = "★".repeat(c.rarity);
  $("#d-stars").className = `stars r${c.rarity}`;
  $("#d-meta").innerHTML = `
    <span class="chip"><img src="${asset(roster.elements[c.element]?.icon)}" alt="" width="20" height="20">${esc(c.elementName)}</span>
    <span class="chip"><img src="${asset(roster.paths[c.path]?.icon_small)}" alt="" width="20" height="20">${esc(c.pathName)}</span>`;
  ui.dialog.dataset.el = c.element;
  const img = $("#d-img");
  img.src = asset(c.preview);
  img.alt = c.displayName;
  syncFavButton(c.id);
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

// ---------- routing ----------

let lastListView = "characters";

function route() {
  const [, view = "characters", arg] = location.hash.split("/");
  const listView = view === "c" ? lastListView : view;
  const known = ["characters", "favorites", "about"];
  const active = known.includes(listView) ? listView : "characters";
  lastListView = active;

  for (const v of known) $(`#view-${v}`).hidden = v !== active;
  document.querySelectorAll(".tabs a").forEach((a) =>
    a.toggleAttribute("aria-current", a.dataset.tab === active)
  );

  if (active === "favorites") renderFavorites();

  if (view === "c" && arg) {
    if (roster) openDetail(arg); // before data loads, init() calls route() again
  } else if (ui.dialog.open) ui.dialog.close();
}

// ---------- events ----------

for (const el of [ui.q, ui.path, ui.element, ui.rarity]) el.addEventListener("input", renderGrid);

$("#d-fav").addEventListener("click", (e) => {
  toggleFavorite(e.currentTarget.dataset.id);
  syncFavButton(e.currentTarget.dataset.id);
  renderGrid();
  renderFavorites();
});

$("#clear-favs").addEventListener("click", () => {
  if (!confirm("Remove all favorites from this device?")) return;
  clearFavorites();
  renderFavorites();
  renderGrid();
});

const leaveDetail = () => {
  if (location.hash.startsWith("#/c/")) location.hash = `#/${lastListView}`;
};
$("#d-close").addEventListener("click", () => ui.dialog.close());
ui.dialog.addEventListener("close", leaveDetail);
ui.dialog.addEventListener("click", (e) => {
  if (e.target === ui.dialog) ui.dialog.close(); // click on the backdrop
});

window.addEventListener("hashchange", route);

// ---------- start ----------

(async function init() {
  renderFavCount();
  route();
  try {
    roster = await loadRoster();
  } catch (err) {
    console.error(err);
    ui.status.textContent = "Could not load character data. Check your connection and refresh.";
    return;
  }
  const opts = (obj, ids) =>
    ids.map((id) => `<option value="${esc(id)}">${esc(obj[id]?.name ?? id)}</option>`).join("");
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
  route();
})();
