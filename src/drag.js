// Drag and drop for the team slots, for mouse and touch.
//
// Mouse: press and move a few pixels to pick a card up.
// Touch: press and hold briefly to pick it up, so a normal swipe still
// scrolls the list.
//
// Sources: picker cards ([data-drag-id]) and filled slots ([data-drag-slot]).
// Targets: slots ([data-drop-slot]). Dropping a slot's character anywhere
// outside the slots takes them out of the team.

const MOUSE_THRESHOLD = 6; // px moved before a mouse press becomes a drag
const HOLD_MS = 220; // touch hold before a drag starts
const TOUCH_SLOP = 10; // px a finger may wander during the hold

export function enableDrag({ root, slotsEl, onDrop, onRemove, canStart = () => true }) {
  let pending = null; // { source, x, y, timer, kind }
  let drag = null; // { source, ghost, overSlot }
  let suppressClick = false;

  const sourceOf = (el) => {
    const node = el.closest?.("[data-drag-id], [data-drag-slot]");
    if (!node || !root.contains(node)) return null;
    return node.dataset.dragId
      ? { kind: "pick", id: node.dataset.dragId, node }
      : { kind: "slot", slot: Number(node.dataset.dragSlot), id: node.dataset.dragCharacter, node };
  };

  const slotAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const slot = el?.closest?.("[data-drop-slot]");
    return slot && slotsEl.contains(slot) ? slot : null;
  };

  function begin(source, x, y) {
    if (!canStart(source)) return;
    const img = source.node.querySelector("img");
    const ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.setAttribute("aria-hidden", "true");
    if (img) ghost.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
    if (source.node.dataset.el) ghost.dataset.el = source.node.dataset.el;
    document.body.appendChild(ghost);
    drag = { source, ghost, overSlot: null };
    source.node.classList.add("is-dragging");
    document.documentElement.classList.add("dragging");
    slotsEl.classList.add("drop-ready");
    navigator.vibrate?.(12);
    move(x, y);
  }

  function move(x, y) {
    if (!drag) return;
    drag.ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -60%) rotate(-4deg)`;
    const over = slotAt(x, y);
    if (over !== drag.overSlot) {
      drag.overSlot?.classList.remove("drop-hover");
      over?.classList.add("drop-hover");
      drag.overSlot = over;
    }
    // Dragging a member out of the team: show that letting go removes them.
    if (drag.source.kind === "slot") drag.ghost.classList.toggle("will-remove", !over && !slotsEl.contains(document.elementFromPoint(x, y)));
  }

  function end(x, y, cancelled = false) {
    if (!drag) return;
    const { source, ghost, overSlot } = drag;
    overSlot?.classList.remove("drop-hover");
    source.node.classList.remove("is-dragging");
    document.documentElement.classList.remove("dragging");
    slotsEl.classList.remove("drop-ready");
    drag = null;
    suppressClick = true; // the click that follows a drag isn't a tap
    setTimeout(() => (suppressClick = false), 0);

    if (cancelled) {
      ghost.remove();
      return;
    }
    if (overSlot) {
      const to = Number(overSlot.dataset.dropSlot);
      ghost.classList.add("dropped");
      setTimeout(() => ghost.remove(), 180);
      onDrop({ id: source.id, from: source.kind === "slot" ? source.slot : null, to });
    } else {
      ghost.classList.add("fly-back");
      setTimeout(() => ghost.remove(), 180);
      const inSlots = slotsEl.contains(document.elementFromPoint(x, y));
      if (source.kind === "slot" && !inSlots) onRemove(source.slot);
    }
  }

  function clearPending() {
    if (pending?.timer) clearTimeout(pending.timer);
    pending = null;
  }

  // ---------- mouse and pen (pointer events) ----------
  root.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.button !== 0) return;
    if (e.target.closest("button.slot-remove, input, select")) return;
    const source = sourceOf(e.target);
    if (!source) return;
    pending = { source, x: e.clientX, y: e.clientY, kind: "mouse" };
  });
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (drag) {
      e.preventDefault();
      move(e.clientX, e.clientY);
    } else if (pending?.kind === "mouse" && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > MOUSE_THRESHOLD) {
      const { source } = pending;
      clearPending();
      begin(source, e.clientX, e.clientY);
    }
  });
  window.addEventListener("pointerup", (e) => {
    if (e.pointerType === "touch") return;
    clearPending();
    end(e.clientX, e.clientY);
  });
  window.addEventListener("pointercancel", (e) => {
    if (e.pointerType === "touch") return;
    clearPending();
    end(e.clientX, e.clientY, true);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drag) end(0, 0, true);
  });

  // ---------- touch (hold, then drag) ----------
  root.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) return clearPending();
      if (e.target.closest("button.slot-remove, input, select")) return;
      const source = sourceOf(e.target);
      if (!source) return;
      const t = e.touches[0];
      pending = {
        source,
        x: t.clientX,
        y: t.clientY,
        kind: "touch",
        timer: setTimeout(() => {
          const p = pending;
          pending = null;
          if (p) begin(p.source, p.lastX ?? p.x, p.lastY ?? p.y);
        }, HOLD_MS),
      };
    },
    { passive: true }
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      const t = e.touches[0];
      if (!t) return;
      if (drag) {
        e.preventDefault(); // stop the list from scrolling while dragging
        move(t.clientX, t.clientY);
      } else if (pending?.kind === "touch") {
        pending.lastX = t.clientX;
        pending.lastY = t.clientY;
        if (Math.hypot(t.clientX - pending.x, t.clientY - pending.y) > TOUCH_SLOP) clearPending(); // it's a scroll
      }
    },
    { passive: false }
  );
  window.addEventListener("touchend", (e) => {
    if (pending?.kind === "touch") clearPending();
    if (drag) {
      e.preventDefault(); // no synthetic click after a drop
      const t = e.changedTouches[0];
      end(t.clientX, t.clientY);
    }
  });
  window.addEventListener("touchcancel", () => {
    clearPending();
    end(0, 0, true);
  });

  // Long-press menus ("Open link", "Save image") would fight the hold-to-drag.
  root.addEventListener("contextmenu", (e) => {
    if (sourceOf(e.target)) e.preventDefault();
  });

  // Swallow the click the browser sends after a mouse drag.
  root.addEventListener(
    "click",
    (e) => {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );
}
