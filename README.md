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
- Component palette: heading, text, button, section, div, component (a user-named Quillo component invocation: clicking the palette button — or dropping it on the canvas/tree — prompts for a name such as `pi_help_modal` and inserts the bare invocation `<pi_help_modal></pi_help_modal>` right where it landed, nesting children like any container; cancelling the prompt or entering an invalid name adds nothing, the name stays editable in the inspector's Component name field, and a blank or invalid name there keeps the generic `<component>` tag — a name registered in `lib/studio_components.qwe` resolves: the canvas renders the registered HTML live at the invocation point via `raw()`, and the HTML export writes it in place of the tag, while the Quillo export keeps the invocation for the app where the component is defined; unregistered names keep the bare tag and a placeholder box on the canvas), navbar (brand link, hamburger toggle collapsing the link list on small screens, and a sun/moon light/dark toggle — components carry `dark:` variants and exported pages toggle a `.dark` class on `<html>`, persisted in localStorage with system-preference detection), footer (copyright line and link list), form (labelled name/email/password fields and submit button), input, label, image, grid (2×2 cell container), table (header/body rows), anchor (in-page `<a>` target with id), link, ul, li.
- Default-classes presets, edited in a modal opened from the **Default classes** header button (next to Reset): edit the Tailwind classes used for each palette block's main element when it is added, per block type (inner elements of compound blocks keep their built-in classes). A blank preset falls back to the built-in default defined in `default_block_classes()`. Presets are saved with the project (SQLite and JSON export/import) and restored on load; projects saved before presets existed load with the built-in defaults. The modal's **Save changes** button saves the current page and presets to the named SQLite project and closes the modal. A reset button in the modal restores the built-in defaults; the modal also closes via its Close button, backdrop click, or Escape.
- Canvas selection and drag-and-drop moving: drop above/below or between elements to reorder them (including between a section's children), onto an empty container to nest inside it, or on the empty canvas below the last element to move it to the end of the page. Alt+ArrowUp/ArrowDown moves the selected element among its siblings. Blocks can also be dragged straight from the Add elements palette onto (or into) canvas elements; clicking a palette block still appends it at the end of the page. The selected element also shows resize handles (drag edges/corners to set exact pixel width/height) and a move grip (drag to set left/top offsets; width, height and offsets can also be typed in the inspector) — all committed as Tailwind classes so exports carry them.
- Tailwind class and text editing, plus duplicating the selected element from the inspector (a deep copy with fresh ids — internal label/`htmlFor` and in-page anchor references remapped to the copy — inserted immediately after the original) and deleting it.
- Optional HTML parameters in the Element properties inspector, using HTML attribute syntax such as `required`, `data-testid="name"`, or `aria-label="Name"`. Parameters are applied to the canvas and HTML/Quillo exports and preserved by project saves and HTML import; attributes with dedicated fields, editor-reserved attributes, and inline event handlers are excluded — except `onClick` on button elements, the one event handler accepted: it serializes into the HTML/Quillo exports (the canvas keeps its own selection click handling and never runs the handler).
- Right-hand **Tree** view showing the full page hierarchy; clicking a tree item selects that element on the canvas and in the Design inspector. Parent elements can be collapsed and expanded with **−** and **+** controls. Tree rows are also drag targets: drop on a row's top or bottom band to insert before/after it, or on a container row's middle band to nest inside it — a collapsed target row auto-expands to reveal the dropped element. A dashed zone under the tree moves an element to the end of the page, palette blocks can be dropped straight into tree positions, and canvas and tree drags are interchangeable (drag on one surface, drop on the other).
- HTML source editor with import back into the JSON model, plus a **Quillo source** modal (opened from a header button next to HTML source) that displays just the page's elements as Quillo markup statements — no program wrapper, head or body, so it is not runnable on its own — in a scrollable code block with a copy-to-clipboard button; it closes via its Close button, a backdrop click, or Escape.
- HTML export, human-readable Quillo export with four-space indentation (a runnable `.qwe` route serving the design) and editable JSON export/import.
- SQLite project save/load using Quillo `db` and `server fn`. One saved project can be marked as the default startup project (**Save as default startup project**, next to the Save button; the project must be saved first, and the current choice is shown under the button): it is stored by name in a `settings` table and opened automatically — page, presets and project name — whenever the editor starts, surviving both page reloads and server restarts. Deleting that project clears the mark; with no mark (or a missing project) the editor starts from the starter page.
- Responsive canvas width presets; Tailwind responsive variants in the preview follow the selected canvas width rather than the browser window, while exports retain the original viewport-based classes.

## Architecture

```text
Quillo route
  └── Studio component (resumable in browser)
       ├── Palette and project list
       ├── CanvasNode components
       ├── Properties inspector
       └── HTML source editor

lib/json_to_quillo.qwe — reusable JSON→Quillo module (allowed_tags, escaping,
optional-attribute helpers, node_quillo_at / node_quillo / page_quillo_body /
page_quillo), imported by main.qwe with `use lib/json_to_quillo`; other
programs can use it the same way (copy the file or point the use path at it).

lib/studio_components.qwe — the named-component library: component_html(name)
gives a registered Quillo component's rendered HTML, which the canvas renders
at its invocation points (via raw()) and the HTML export writes in place of
the tag; register a component by adding a branch with the HTML your app's
`component name() { ... }` renders. The Quillo export always keeps the
invocation itself.

JSON page tree
  ├── Reactive editor state
  ├── HTML serializer → page.html
  ├── JSON serializer → page-design.json
  ├── Quillo serializer (lib/json_to_quillo.qwe) → page.qwe
  └── SQLite projects table
```

The JSON page tree is the source of truth. The canvas is a view of that tree; exports are generated from the tree, not scraped from the editor DOM.

## Notes and production hardening

- The starter uses Tailwind's browser CDN for quick local iteration. For production, run Tailwind CLI/PostCSS as part of the build and include all utility classes used by saved designs in the generated stylesheet. Quillo's `classes()` and `style_with()` can help with statically authored component styles, but user-entered class strings in saved JSON need a deliberate safelist/content-generation strategy.
- HTML import is intentionally constrained to a small tag and attribute allowlist. Add URL validation for `href` and `src` before allowing untrusted users to import markup.
- The HTML source parser preserves common layout tags, direct text, classes, links, images and child structure; it is not a full-fidelity HTML round-trip parser. Unknown lowercase-identifier tags import as component invocations — the same markup the exports emit for named components.
- Add server-side ownership and authorization before exposing saved projects to multiple users. The example database is a local single-user project store.
- Add richer component blocks, asset uploads, autosave, schema migrations and export tests before production use.
- `quillo check` is the first validation step. Review any diagnostics against your installed Quillo release, since Quillo's syntax and checker evolve with releases.

## Useful Quillo documentation

- Components and resumability: https://quillolang.org/docs/components/
- Reactivity: https://quillolang.org/docs/reactivity/
- Database and SQLite: https://quillolang.org/docs/database/
- Server functions: https://quillolang.org/docs/routes/
- Browser JavaScript interop: https://quillolang.org/docs/reference/js/
