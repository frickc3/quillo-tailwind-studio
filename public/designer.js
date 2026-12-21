(() => {
  "use strict";

  const allowed = new Set([
    "div", "section", "header", "footer", "main", "nav", "article", "aside", "dialog",
    "h1", "h2", "h3", "p", "span", "a", "button", "img", "ul", "ol", "li",
    "form", "input", "select", "label",
    "table", "thead", "tbody", "tr", "th", "td"
  ]);

  const newId = () => (globalThis.crypto?.randomUUID?.() ||
    "node-" + Math.random().toString(36).slice(2, 11));

  const reservedOptionalParams = new Set([
    "class", "id", "href", "src", "alt", "action", "method", "type",
    "name", "placeholder", "value", "for", "options", "data-element",
    "data-node-id", "data-theme-toggle", "draggable", "key"
  ]);

  // `tag` is the element being edited/imported: buttons may carry an inline
  // onClick handler, the one on* attribute accepted. Names arrive here
  // already lowercased (HTML parsing is case-insensitive for attribute names).
  function optionalParamError(name, tag = "") {
    if (!/^[a-z_:][a-z0-9:_.-]*$/.test(name)) {
      return `"${name}" is not a valid lowercase HTML attribute name.`;
    }
    if (name.startsWith("on")) {
      if (tag === "button" && name === "onclick") return "";
      return "Event-handler attributes are not allowed (buttons may use onClick).";
    }
    if (reservedOptionalParams.has(name)) {
      return `"${name}" has a dedicated field or is reserved by the editor.`;
    }
    return "";
  }

  function importedOptionalParams(element, tag) {
    const params = {};
    for (const attr of element.attributes) {
      const name = attr.name.toLowerCase();
      if (!optionalParamError(name, tag)) params[name] = attr.value;
    }
    return params;
  }

  // Parse HTML-style attributes without inserting the result into the page.
  // Returning strings for every value also preserves boolean attributes: their
  // empty value is serialized as name="", which has the same HTML semantics.
  function parseOptionalParams(source, tag = "") {
    const template = document.createElement("template");
    template.innerHTML = `<div ${source}></div>`;
    const element = template.content.firstElementChild;
    const content = [...template.content.childNodes].filter(node =>
      node.nodeType !== Node.TEXT_NODE || node.textContent.trim());
    if (!element || element.tagName !== "DIV" || content.length !== 1 || content[0] !== element) {
      return { attributes: {}, error: "Enter attributes only, for example: required data-testid=\"name\"." };
    }
    const attributes = {};
    for (const attr of element.attributes) {
      const name = attr.name.toLowerCase();
      const error = optionalParamError(name, tag);
      if (error) return { attributes: {}, error };
      attributes[name] = attr.value;
    }
    return { attributes, error: "" };
  }

  function downloadText(filename, text, mime = "text/plain") {
    const blob = new Blob([text], { type: mime + ";charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function readFileText(file) {
    return file.text();
  }

  function confirmDelete(name) {
    return globalThis.confirm(`Delete "${name}"? This cannot be undone.`);
  }

  // The Blank page button clears the current design; there is no undo, so
  // it asks first.
  function confirmBlankPage() {
    return globalThis.confirm("Start a blank page? The current design is discarded — this cannot be undone.");
  }

  function fromElement(element) {
    const tag = allowed.has(element.tagName.toLowerCase())
      ? element.tagName.toLowerCase()
      : "div";
    // The HTML id imports as its own field; the node's editor id stays a
    // fresh uuid either way, so duplicate ids in the source no longer
    // collide in the editor tree.
    const htmlId = element.getAttribute("id") || "";
    // A select's <option> children import into its options list (the
    // editor's field for them) rather than becoming child nodes; any other
    // children pass through as usual.
    let options;
    let childElements = [...element.children];
    if (tag === "select") {
      const isOption = el => el.tagName.toLowerCase() === "option";
      options = childElements
        .filter(isOption)
        .map(el => el.textContent.trim())
        .filter(Boolean);
      childElements = childElements.filter(el => !isOption(el));
    }
    const attrs = {};
    for (const name of ["href", "src", "alt", "action", "method", "type", "name", "placeholder", "value", "for"]) {
      const value = element.getAttribute(name);
      if (value) attrs[name === "for" ? "htmlFor" : name] = value;
    }
    const directText = [...element.childNodes]
      .filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.textContent.trim())
      .filter(Boolean)
      .join(" ");
    return {
      id: newId(),
      ...(htmlId ? { htmlId } : {}),
      ...(options ? { options } : {}),
      tag,
      classes: element.getAttribute("class") || "",
      text: directText,
      params: importedOptionalParams(element, tag),
      ...attrs,
      children: childElements.map(fromElement)
    };
  }

  function htmlToJson(source) {
    const doc = new DOMParser().parseFromString(source, "text/html");
    return JSON.stringify([...doc.body.children].map(fromElement));
  }

  const containerTags = new Set([
    "div", "section", "header", "footer", "main", "nav", "article", "aside", "dialog", "ul", "ol", "li", "form", "table", "thead", "tbody", "tr"
  ]);

  let storedDragId = null;
  let draggedEl = null;
  let hintEl = null;
  let hintShadow = "";

  function startDrag(event, id) {
    event.dataTransfer.setData("text/plain", id);
    event.dataTransfer.effectAllowed = "move";
    storedDragId = id;
    draggedEl = event.currentTarget;
    if (draggedEl) draggedEl.style.opacity = "0.45";
  }

  function getDrag(event) {
    const fromEvent = event.dataTransfer ? event.dataTransfer.getData("text/plain") : "";
    return fromEvent || storedDragId || null;
  }

  // Palette drags carry the block kind instead of a node id; drop handlers
  // turn "palette:<kind>" into an add-at-position action.
  function startPaletteDrag(event, kind) {
    const payload = "palette:" + kind;
    if (event.dataTransfer) {
      event.dataTransfer.setData("text/plain", payload);
      // copyMove (not just copy): the canvas dragover handlers negotiate
      // dropEffect per target, and a copy-only source combined with a
      // "move" dropEffect makes the browser refuse the drop entirely.
      event.dataTransfer.effectAllowed = "copyMove";
    }
    storedDragId = payload;
    draggedEl = event.currentTarget;
    if (draggedEl) draggedEl.style.opacity = "0.45";
  }

  // Node elements whose nearest node ancestor is `el` (component islands
  // sit between a node and its parent node in the DOM).
  function directNodeChildren(el) {
    return [...el.querySelectorAll("[data-node-id]")].filter(child => {
      let p = child.parentElement;
      while (p) {
        if (p === el) return true;
        if (p.dataset && p.dataset.nodeId) return false;
        p = p.parentElement;
      }
      return false;
    });
  }

  // Resolves a drop to { mode, el, id }: "before" / "after" a sibling, or
  // "inside" a container when the pointer is over its middle band. When the
  // pointer is in the top/bottom band of the nearest container enclosing
  // the drop target (and the dragged element does not already live in
  // that container), the drop means before/after that container even if
  // the pointer itself is over one of its children (aiming for the top
  // of a section normally lands on its first child, not its padding).
  // That outside resolution only applies to the single nearest enclosing
  // container, and never when the drop target is itself a container:
  // dropping onto a container's own surface (its padding or a gap
  // between its children) inserts inside it at that position — e.g.
  // onto the top padding of a wrapper div puts the element inside as
  // its first child, rather than before the wrapper. Escalating the
  // edge-band check to outer ancestors would hijack every drop on a
  // section that sits in the top/bottom quartile of a wrapper div to
  // before/after the div, making the section impossible to insert into.
  // The insertion point in that case is resolved among the container's
  // children by pointer Y, so elements can also be reordered between a
  // section's children at that position.
  function dropTarget(event) {
    const el = event.currentTarget;
    if (!el) return { mode: "root", el: null, id: "" };
    const rect = el.getBoundingClientRect();
    const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;

    if (draggedEl && !containerTags.has(el.dataset.element)) {
      let a = el.parentElement;
      while (a && a !== document.body) {
        if (a.dataset && a.dataset.nodeId && containerTags.has(a.dataset.element)) {
          if (!a.contains(draggedEl)) {
            const r = a.getBoundingClientRect();
            if (r.height > 0) {
              const ar = (event.clientY - r.top) / r.height;
              if (ar < 0.25) return { mode: "before", el: a, id: a.dataset.nodeId };
              if (ar > 0.75) return { mode: "after", el: a, id: a.dataset.nodeId };
            }
          }
          break;
        }
        a = a.parentElement;
      }
    }

    if (containerTags.has(el.dataset.element)) {
      const kids = directNodeChildren(el);
      if (kids.length === 0) return { mode: "inside", el, id: el.dataset.nodeId || "" };
      for (const kid of kids) {
        const kr = kid.getBoundingClientRect();
        if (event.clientY < kr.top + kr.height / 2) {
          return { mode: "before", el: kid, id: kid.dataset.nodeId };
        }
      }
      const last = kids[kids.length - 1];
      return { mode: "after", el: last, id: last.dataset.nodeId };
    }

    const mode = ratio < 0.5 ? "before" : "after";
    return { mode, el, id: el.dataset.nodeId || "" };
  }

  // Same midpoint resolution at page level for drops on the canvas itself
  // (padding/gaps between root elements): before the first root whose
  // midpoint is below the pointer, else append at the root end.
  function rootDropTarget(event) {
    const el = event.currentTarget;
    if (!el) return { mode: "root", el: null, id: "" };
    const roots = directNodeChildren(el);
    for (const kid of roots) {
      const r = kid.getBoundingClientRect();
      if (event.clientY < r.top + r.height / 2) {
        return { mode: "before", el: kid, id: kid.dataset.nodeId };
      }
    }
    const last = roots.length ? roots[roots.length - 1] : null;
    return { mode: "root", el: last, id: "" };
  }

  function canvasDropSpec(event) {
    const target = rootDropTarget(event);
    return target.mode + "|" + target.id;
  }

  function canvasDragOver(event) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = storedDragId && storedDragId.startsWith("palette:") ? "copy" : "move";
    const target = rootDropTarget(event);
    const el = target.el;
    if (!el) {
      clearDropHint();
      return;
    }
    const shadow =
      target.mode === "before" ? "inset 0 4px 0 0 #6366f1" : "inset 0 -4px 0 0 #6366f1";
    if (hintEl === el && el.style.boxShadow === shadow) return;
    clearDropHint();
    hintEl = el;
    hintShadow = el.style.boxShadow;
    el.style.boxShadow = shadow;
  }

  function dropMode(event) {
    return dropTarget(event).mode;
  }

  function dropSpec(event) {
    const target = dropTarget(event);
    return target.mode + "|" + target.id;
  }

  // --- Tree panel drops -------------------------------------------------------
  // Tree rows are uniform-height list items, so drops resolve by pointer Y
  // within the row: the top band inserts before, the bottom band after, and
  // the middle band nests inside — but only for container rows, whose hint
  // must never promise a drop move_node would refuse. Leaf rows fall back
  // to the before/after midline. (The canvas dropTarget cannot be reused
  // here: it resolves containers through their DOM descendants, and tree
  // child rows live beside, not inside, the parent's row.)
  function treeDropTarget(event) {
    const el = event.currentTarget;
    if (!el) return { mode: "before", id: "" };
    const rect = el.getBoundingClientRect();
    const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
    const mode =
      containerTags.has(el.dataset.element) && ratio >= 0.25 && ratio <= 0.75
        ? "inside"
        : ratio < 0.5 ? "before" : "after";
    return { mode, id: el.dataset.nodeId || "" };
  }

  function treeDropSpec(event) {
    const target = treeDropTarget(event);
    return target.mode + "|" + target.id;
  }

  // Row-scaled siblings of the canvas drop hints: a thin edge line means
  // insert before/after, a thin ring means nest inside.
  function treeDragOver(event) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = storedDragId && storedDragId.startsWith("palette:") ? "copy" : "move";
    const el = event.currentTarget;
    const mode = treeDropTarget(event).mode;
    const shadow =
      mode === "inside" ? "inset 0 0 0 2px #6366f1" :
      mode === "before" ? "inset 0 2px 0 0 #6366f1" :
      "inset 0 -2px 0 0 #6366f1";
    if (hintEl === el && el.style.boxShadow === shadow) return;
    clearDropHint();
    hintEl = el;
    hintShadow = el.style.boxShadow;
    el.style.boxShadow = shadow;
  }

  function clearDropHint() {
    if (hintEl) {
      hintEl.style.boxShadow = hintShadow;
      hintEl = null;
      hintShadow = "";
    }
  }

  function dragOver(event) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = storedDragId && storedDragId.startsWith("palette:") ? "copy" : "move";
    const target = dropTarget(event);
    const el = target.el;
    if (!el) return;
    const mode = target.mode;
    const shadow =
      mode === "inside" ? "inset 0 0 0 3px #6366f1" :
      mode === "before" ? "inset 0 4px 0 0 #6366f1" :
      "inset 0 -4px 0 0 #6366f1";
    if (hintEl === el && el.style.boxShadow === shadow) return;
    clearDropHint();
    hintEl = el;
    hintShadow = el.style.boxShadow;
    el.style.boxShadow = shadow;
  }

  function dragLeave(event) {
    const el = event.currentTarget;
    if (el && event.relatedTarget && el.contains(event.relatedTarget)) return;
    clearDropHint();
  }

  function endDrag() {
    if (draggedEl) {
      draggedEl.style.opacity = "";
      draggedEl = null;
    }
    storedDragId = null;
    clearDropHint();
  }

  // --- Resize / position geometry -------------------------------------------
  // Pointer drags on the selected node's handles. Moves only restyle the
  // node inline (no framework state change, so the drag cannot be broken by
  // a re-render); on pointerup (captured first, window capture phase) the
  // drag's raw result is stashed as JSON for the component's pointerup
  // handler to pick up via takePendingGeometry() — the Quillo side then
  // turns the numbers into Tailwind classes (with_size_classes /
  // with_position_classes in main.qwe) and commits them to the model.

  let geomDrag = null;
  let pendingGeometry = null;

  const clampNum = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function usedOffset(el, prop) {
    const v = parseFloat(getComputedStyle(el)[prop]);
    return Number.isFinite(v) ? v : 0;
  }

  function startGeometryDrag(event, id, origClasses, kind, dir) {
    const handle = event.currentTarget;
    const el = handle && handle.closest("[data-node-id]");
    if (!el) return;
    try { handle.setPointerCapture(event.pointerId); } catch (e) { /* older engines */ }
    const rect = el.getBoundingClientRect();
    geomDrag = {
      kind, id, dir: dir || "", el, origClasses: origClasses || "",
      startX: event.clientX, startY: event.clientY,
      startW: rect.width, startH: rect.height,
      baseLeft: usedOffset(el, "left"), baseTop: usedOffset(el, "top"),
      origInline: {
        width: el.style.width, height: el.style.height,
        left: el.style.left, top: el.style.top, position: el.style.position,
      },
      move: null, up: null, cancel: null,
    };
    const restorePreview = () => {
      el.style.width = geomDrag.origInline.width;
      el.style.height = geomDrag.origInline.height;
      el.style.left = geomDrag.origInline.left;
      el.style.top = geomDrag.origInline.top;
      el.style.position = geomDrag.origInline.position;
    };
    geomDrag.move = (e) => {
      if (!geomDrag) return;
      const dx = e.clientX - geomDrag.startX;
      const dy = e.clientY - geomDrag.startY;
      if (kind === "resize") {
        if (dir.includes("e")) el.style.width = clampNum(geomDrag.startW + dx, 24, 1600) + "px";
        if (dir.includes("w")) el.style.width = clampNum(geomDrag.startW - dx, 24, 1600) + "px";
        if (dir.includes("s")) el.style.height = clampNum(geomDrag.startH + dy, 16, 1200) + "px";
        if (dir.includes("n")) el.style.height = clampNum(geomDrag.startH - dy, 16, 1200) + "px";
      } else {
        if (getComputedStyle(el).position === "static") el.style.position = "relative";
        el.style.left = (geomDrag.baseLeft + dx) + "px";
        el.style.top = (geomDrag.baseTop + dy) + "px";
      }
    };
    geomDrag.up = (e) => {
      if (!geomDrag) return;
      const dx = e.clientX - geomDrag.startX;
      const dy = e.clientY - geomDrag.startY;
      // Stash the raw drag numbers (origClasses included); the Quillo side
      // computes the resulting Tailwind classes from them.
      if (kind === "resize") {
        const w = dir.includes("e") ? clampNum(geomDrag.startW + dx, 24, 1600) :
          dir.includes("w") ? clampNum(geomDrag.startW - dx, 24, 1600) : null;
        const h = dir.includes("s") ? clampNum(geomDrag.startH + dy, 16, 1200) :
          dir.includes("n") ? clampNum(geomDrag.startH - dy, 16, 1200) : null;
        pendingGeometry = { kind: "resize", id: geomDrag.id, classes: geomDrag.origClasses, w, h };
      } else {
        pendingGeometry = {
          kind: "position", id: geomDrag.id, classes: geomDrag.origClasses,
          left: geomDrag.baseLeft + dx, top: geomDrag.baseTop + dy
        };
      }
      restorePreview();
      window.removeEventListener("pointermove", geomDrag.move);
      window.removeEventListener("pointerup", geomDrag.up, true);
      window.removeEventListener("pointercancel", geomDrag.cancel, true);
      const finishedHandle = handle;
      const finishedPointer = e;
      geomDrag = null;
      // Rescue: if the component's pointerup handler missed the real
      // pointerup (capture/delegation differences), redeliver it shortly
      // after so the pending geometry still gets committed exactly once.
      setTimeout(() => {
        if (pendingGeometry && finishedHandle.isConnected) {
          finishedHandle.dispatchEvent(new PointerEvent("pointerup", {
            bubbles: true, cancelable: true,
            pointerId: finishedPointer.pointerId,
            clientX: finishedPointer.clientX, clientY: finishedPointer.clientY,
          }));
        }
      }, 60);
    };
    geomDrag.cancel = () => {
      if (!geomDrag) return;
      restorePreview();
      pendingGeometry = null;
      window.removeEventListener("pointermove", geomDrag.move);
      window.removeEventListener("pointerup", geomDrag.up, true);
      window.removeEventListener("pointercancel", geomDrag.cancel, true);
      geomDrag = null;
    };
    window.addEventListener("pointermove", geomDrag.move);
    window.addEventListener("pointerup", geomDrag.up, true);
    window.addEventListener("pointercancel", geomDrag.cancel, true);
  }

  function startResize(event, id, origClasses, dir) {
    startGeometryDrag(event, id, origClasses, "resize", dir);
  }

  function startPosition(event, id, origClasses) {
    startGeometryDrag(event, id, origClasses, "position", "");
  }

  function takePendingGeometry() {
    if (!pendingGeometry) return null;
    const p = pendingGeometry;
    pendingGeometry = null;
    // Raw drag numbers as JSON; the component computes the final Tailwind
    // classes on the Quillo side (see the "geometry|" branch of choose).
    return JSON.stringify(p);
  }

  // Page-tree operations (move/remove/duplicate/neighbor lookup) and the
  // size/position class math now live in main.qwe as Quillo functions next
  // to the serializers; this file keeps only browser-API code: drag and
  // drop, pointer geometry, DOM import, files, dialogs and downloads.
  // newId stays internal (htmlToJson's fromElement mints ids for imported
  // nodes); the editor itself uses uuid() on the Quillo side.

  globalThis.Designer = {
    downloadText,
    readFileText,
    confirmDelete,
    confirmBlankPage,
    htmlToJson,
    parseOptionalParams,
    startDrag,
    startPaletteDrag,
    getDrag,
    dropSpec,
    canvasDropSpec,
    canvasDragOver,
    dragOver,
    dragLeave,
    clearDropHint,
    endDrag,
    treeDragOver,
    treeDropSpec,
    startResize,
    startPosition,
    takePendingGeometry
  };
})();
