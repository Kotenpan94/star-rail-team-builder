// Favorites saved on this device. Fixes the original's bugs: it kept only the
// last favorite, crashed when nothing was saved yet, and "Clear all" left a
// blank entry behind.

const KEY = "srtb-favorites-v1";

const read = () => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(value) ? value.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
};

const write = (ids) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Storage full or blocked (private mode): favorites just won't persist.
  }
};

export const getFavorites = () => read();
export const isFavorite = (id) => read().includes(id);

export const toggleFavorite = (id) => {
  const ids = read();
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  write(next);
  return next.includes(id);
};

export const clearFavorites = () => write([]);
