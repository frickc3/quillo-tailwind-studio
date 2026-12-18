# Tailwind Studio — Quillo edition

A Quillo-native hybrid visual page designer. It replaces the earlier Juris.js implementation with Quillo components, reactive state, server functions, and SQLite persistence.

## Requirements

- Quillo 0.9.4 or newer (the source targets the current 0.9.x syntax).
- Internet access for the Tailwind browser CDN used by this starter.

Install Quillo using the official instructions:
https://quillolang.org/docs/installing/

## Run

From this directory:

```bash
quillo check main.qwe
quillo run main.qwe --watch
```

Open http://127.0.0.1:8080.

Quillo creates and uses `data/designer.db`; the `data/` folder is included in this project.

## Included

- Quillo server-rendered page and resumable browser component.
- Reactive page model represented as JSON-compatible Quillo maps/lists.
- Component palette: heading, text, button, section, div, navbar (brand link, hamburger toggle collapsing the link list on small screens, and a sun/moon light/dark toggle — components carry `dark:` variants and exported pages toggle a `.dark` class on `<html>`, persisted in localStorage with system-preference detection), footer (copyright line and link list), form (labelled name/email/password fields and submit button), input, label, image, grid (2×2 cell container), table (header/body rows), anchor (in-page `<a>` target with id), link, ul, li.
- Canvas selection and drag-and-drop moving: drop above/below or between elements to reorder them (including between a section's children), onto an empty container to nest inside it, or on the empty canvas below the last element to move it to the end of the page. Alt+ArrowUp/ArrowDown moves the selected element among its siblings. Blocks can also be dragged straight from the Add elements palette onto (or into) canvas elements; clicking a palette block still appends it at the end of the page. The selected element also shows resize handles (drag edges/corners to set exact pixel width/height) and a move grip (drag to set left/top offsets; width, height and offsets can also be typed in the inspector) — all committed as Tailwind classes so exports carry them.
- Tailwind class and text editing.
- HTML source editor with import back into the JSON model.
- HTML export, Quillo export (a runnable `.qwe` route serving the design) and editable JSON export/import.
- SQLite project save/load using Quillo `db` and `server fn`.
- Responsive canvas width presets.

## Architecture

```text
Quillo route
  └── Studio component (resumable in browser)
       ├── Palette and project list
       ├── CanvasNode components
       ├── Properties inspector
       └── HTML source editor

JSON page tree
  ├── Reactive editor state
  ├── HTML serializer → page.html
  ├── JSON serializer → page-design.json
  └── SQLite projects table
```

The JSON page tree is the source of truth. The canvas is a view of that tree; exports are generated from the tree, not scraped from the editor DOM.

## Notes and production hardening

- The starter uses Tailwind's browser CDN for quick local iteration. For production, run Tailwind CLI/PostCSS as part of the build and include all utility classes used by saved designs in the generated stylesheet. Quillo's `classes()` and `style_with()` can help with statically authored component styles, but user-entered class strings in saved JSON need a deliberate safelist/content-generation strategy.
- HTML import is intentionally constrained to a small tag and attribute allowlist. Add URL validation for `href` and `src` before allowing untrusted users to import markup.
- The HTML source parser preserves common layout tags, direct text, classes, links, images and child structure; it is not a full-fidelity HTML round-trip parser.
- Add server-side ownership and authorization before exposing saved projects to multiple users. The example database is a local single-user project store.
- Add richer component blocks, asset uploads, autosave, schema migrations and export tests before production use.
- `quillo check` is the first validation step. Review any diagnostics against your installed Quillo release, since Quillo's syntax and checker evolve with releases.

## Useful Quillo documentation

- Components and resumability: https://quillolang.org/docs/components/
- Reactivity: https://quillolang.org/docs/reactivity/
- Database and SQLite: https://quillolang.org/docs/database/
- Server functions: https://quillolang.org/docs/routes/
- Browser JavaScript interop: https://quillolang.org/docs/reference/js/
