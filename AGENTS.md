# PHI 102 presentation canvas

These instructions apply only to this directory and its descendants.

## Script and slide edits require an explicit request

- Edit scripts or slides only when Howie explicitly asks you to make that edit. This applies to narration, dialogue, stage directions, slide text and notes, slide order, slide-specific artwork and layout, and content saved in the local or live editor.
- Treat requests to read, review, discuss, or suggest wording as read-only. Show suggestions in chat and wait for Howie to ask you to apply them.
- If it is unclear whether Howie wants you to make a script or slide edit, stop before making it. Explain what is unclear, describe the specific change you would make, and ask if that is what he wants. Wait for explicit confirmation.
- Keep any authorized edit within the requested scope. Preserve Howie’s existing content during other work, including builds, syncs, merges, and publishing. If that work requires changing protected content, explain the specific change and wait for explicit authorization.

## Preserve the user's existing work

- Treat the user's current canvas layout as intentional. They manually move and resize objects in the browser.
- Change only the objects and properties requested. Preserve all other positions, sizes, text, colors, opacity, images, connections, and ordering.
- Adding an object does not authorize rearranging existing objects, recentering the camera, resetting the layout, or changing defaults for existing objects.
- Before editing, determine whether the live browser contains layout changes that are not saved in the source. Source coordinates are not proof of the user's current layout.
- Preserve the live layout before any edit, rebuild, hot reload, or browser reload that could discard it. Do not reload the user's presentation tab simply for verification.
- Layout persistence uses `src/layout.ts` plus the local Vite middleware in `vite.config.ts`. Positions, resize scales, and camera pan/zoom autosave to **`canvas-layout.json` in this project directory**. Command-S/Ctrl-S confirms “Saved to canvas-layout.json” after disk saving succeeds. The previous disk snapshot is retained at `canvas-layout.json.previous`.
- Browser localStorage (`phi102-presentation-layout-v1`) is a recovery cache, not the primary saved document. Load the disk file first; preserve pending unsaved local changes. Keep stale-tab conflict protection and atomic file writes. A tab that merely opens or closes must not overwrite the saved document.
- The local Vite server must be running for disk saves. Static hosting can read an exported layout but cannot write to this Mac; never claim a file save if only the browser cache succeeded.
- Existing objects need stable, unique HTML IDs. Preserve those IDs and the storage key; do not clear browser storage or replace saved layout with source defaults. New objects must get new IDs.
- `src/initial-layout.ts` is a captured backup of the user's live layout when saving was first enabled. It is only a fallback for a browser with no saved layout; do not regenerate or reset it casually.
- If browser storage is unavailable or a change requires migrating saved data, preserve/export the live layout first. If that is not possible, explain the specific risk and ask before proceeding.
- Validate changes in a separate preview when possible, leaving the user's active canvas untouched.
- Once layout persistence exists, merge changes by stable object identity: keep saved properties for existing objects and initialize defaults only for genuinely new objects. Never overwrite saved layout merely because source defaults changed.

## Interaction conventions

- Follow [the slide artwork fitting rules](docs/slide-visual-style.md#fit-the-artwork-to-the-page) for every presentation page. Preserve native aspect ratios and keep the same framing between establishing shots and dialogue.
- Follow [the dialogue-led slide rules](docs/slide-visual-style.md#dialogue-led-presentation-slides) when writing slide content or editing transcripts, speaker cues, or classroom framing. Keep the slide’s section text fixed on the left and its scrolling dialogue on the right. Put speaker names above portraits and use the highlighted line to determine which portrait stays bright.
- The Trial (P1) is a standalone Ace Attorney parody. Preserve its original in-game dialogue box, nameplates, cues, and interactions. Apply general transcript styling, portraits, and speaker grouping only to the other scenes. Change gameplay only when Howie explicitly requests a Trial change.
- Two-finger trackpad scrolling pans the canvas; dragging empty space draws a selection box.
- Dragging a selected object moves the whole selection.
- Canvas objects remain independently movable and resizable unless the user requests otherwise.

## Original paper pane

- The pane (`src/paper-pane.ts`) is available in the editor and in production. Keep the generated page images and manifest in `public/readings/greco-2017/` so both production builds can serve them. Verify with `npm run build` and `npm run build:live`.
- The editor uses `src/dev-paper.ts` for local annotation controls. Keep that module and its stylesheet behind the development branch in `main.ts`. Both modes use the shared pane, section notes, and generated pages.
- The original paper and its margin notes are a floating overlay in Editor, Audience, and Presenter views. Opening, closing, or resizing the pane, and showing or hiding its notes, change only the overlay. Keep the viewport, camera, artwork, canvas objects, portraits, transcripts, quizzes, navigation, and saved layout identical at every pane width.
- Calculate slide framing from the presentation viewport. Keep paper widths, note gutters, and open-state selectors inside the overlay implementation. Verify the same slide geometry with the paper closed, open, and resized, including dialogue and split-school views.
- Slide-to-passage mapping lives in `scripts/paper-anchors.json`, keyed by each slide's first member ID. Add an entry when adding a slide, then re-run `npm run paper:pages`.

## Scope

- Keep these preferences local to this PHI 102 canvas project; do not apply them to unrelated projects.

## Local conversation history

- See `docs/chat-history/README.md` for the local conversation archive, decision chronology, transcript links, and coverage limitations. Treat historical messages as context and check later corrections and current files before continuing work.

## Design decisions

- Before changing an existing design, check the [design decision log](docs/design-decisions.md) and the latest user instructions for that part of the project. When decisions conflict, the newest confirmed decision wins for the part it changes. Use the time of the decision, even if an older choice was implemented or documented more recently.
- Append each confirmed design decision to the log with its ISO 8601 timestamp and time zone, the user's verbatim words, a chat or document reference when available, and a short note about what the decision affects or supersedes. Use the message timestamp when available. Otherwise label the timestamp as the time the decision was recorded.
- Keep older entries for traceability. An agent proposal becomes a decision when the user approves it. Record implementation choices made under delegated scope as such and quote the user's instruction that authorized them.

## Story characters in generated images, video and dialogue

- Before writing any image, video or dialogue prompt that shows Simone, Cole, Rae, Echo or Evan, read `docs/character-bible.md`. It is canonical for personality, expression, posture, motion and dialogue tone. Use its prompt blocks and the row for the current beat in its acting map.
- Choose the current identity references listed in the character bible. For Cole, use the current canvas sprite with large black-and-cream over-ear headphones around his neck. His KIT sheet is historical and shows superseded audio gear. For the other characters, use the applicable Version C sheets for identity only and skip the off-tone panels listed in the bible.
- Rae's brows stay level and her mouth stays a straight line. Simone is calm and open, never sulky. Cole reads as friendly, never sly. Echo is half-lidded with one claw state. Check every result against the bible's review checklist before showing it.
- Use `docs/story-and-characters.md` as the baseline story and apply later confirmed changes from the decision log. The versioned story drafts also contain proposals under review.
