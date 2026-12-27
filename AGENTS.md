# AGENTS.md — tweb (Telegram Web K)

Canonical instructions for **every** coding agent working in this repo (Claude
Code, Codex, Cursor, Zed, …). `CLAUDE.md` is only a pointer that imports this
file — edit AGENTS.md, never CLAUDE.md.

## Fork maintenance (read first)

Work on `my`. Keep `master` a fast-forward-only upstream mirror. Before syncing,
read [docs/fork-sync.md](docs/fork-sync.md) and use `bash scripts/sync-upstream.sh`
after fetching the verified upstream. In the maintainer checkout `upstream` is TelegramOrg and `fork` is
public. Never publish private work there. Keep release bundles out of `public/`.
Use `pnpm build` for releases. Leave Docker builds out of scope.
Serve the retained public files with `dist/` overlaid. Preserve local pnpm,
media TTL and sponsored-message changes when resolving conflicts.

Read the relevant sections of [the agent reference](docs/agent-reference.md)
before working on sandboxes, memory, hotReloadGuard, media devices, calls,
object URLs, highlighting, animations, settings search, layer imports or tests.
For every UI change follow its accessibility and RTL sections. For user-facing
changes also read its changelog rules. For private changes on `my`, leave
`CHANGELOG.md` and `CHANGELOG_ru.md` untouched unless explicitly requested.
Keep upstream changelog updates when syncing.

Never import top-level app singletons
from lower-level code. Read them through hotReloadGuard at call time.
Keep this entry file under 32,768 bytes. Move long topic notes into docs/.

## Project Overview

**tweb** is a full-featured Telegram web client (https://web.telegram.org/k/) built with Solid.js and TypeScript. It implements Telegram's MTProto protocol directly in the browser (no third-party API wrappers). The codebase is large (~100k+ lines excluding vendor), mature, and highly performance-oriented.

Author: Eduard Kuzmenko. License: GPL v3.

## Tech Stack

| Layer | Technology |
|---|---|
| UI Framework | Solid.js (custom fork in `src/vendor/solid/`) |
| Language | TypeScript 5.7 |
| Build | Vite 5 |
| CSS | SCSS (sass) |
| Testing | Vitest |
| Package Manager | pnpm 12 |
| Protocol | MTProto (custom implementation) |
| Storage | IndexedDB + CacheStorage + localStorage |
| Workers | SharedWorker + ServiceWorker |

## Development

```bash
pnpm install
pnpm start          # Dev server on :8080
pnpm build          # Production build → dist/
pnpm test           # Run tests (Vitest)
pnpm lint           # oxlint on the whole repo (config: .oxlintrc.json)
pnpm lint:fix       # Same, with auto-fix
```

Debug query params: `?test=1` (test DCs), `?debug=1` (verbose logging), `?noSharedWorker=1` (disable shared worker), `?noPfs=1` (turns off Perfect Forward Secrecy — temporary auth keys, `src/lib/mtproto/tempAuthKeys.ts`; on by default), `?a11y=1` (the keyboard and screen-reader layer — see "Accessibility"; off by default), `?rtl=1` (lays the app out right to left in whatever language is loaded — see "Right-to-left"), `?memoryWatch=1` (keeps a memory history of the tab — see "Memory").

**Settings → Experimental** (a click on the version line at the bottom of Settings) switches the same flags without
editing a URL, and keeps them on for the whole site: `localStorage['experimental_flags']`, read by `@config/modes`
as the page starts and handed to the workers in their URLs (`makeWorkerURL`). Most apply after a restart, which
reloads every tab of the site; `?test=1` stays the URL's, since the test servers have storage of their own (a page
on them says "Test DC" in its bottom-right corner, `mountTestDcBadge` in `src/index.ts`). The
tab also collects logs without the rest of debug mode (`Modes.logs`), and sends them to a chat, shares or downloads
them (`@lib/debug/exportLogs`). A new flag goes into `KEPT_FLAGS` and gets a row there.

### Preview

Launch an authorized local preview with `bash scripts/start-preview.sh` (never
plain `vite`) — it mints a fresh per-preview auth + picks a free port. Flags and
details: see the script header. `.claude/launch.json` wires it into Claude
Code's preview pane; other agents run the script directly and open the printed
URL with their own browser tooling.

**One preview per checkout, shared through leases.** An agent runs
`bash scripts/start-preview.sh --detach` (outside Claude Code's Bash sandbox —
inside it the script refuses, since no other process or port is visible there).
When a preview of the same checkout — so of the same branch — already runs in
the same mode, it hands back that preview's URL instead of starting a second
one; either way it returns once the preview answers. Use the URL it prints, even
if it is not the port you asked for. The caller holds a lease on what it got —
inside Claude Code the session does; an agent whose shell lives for one command
sets `TWEB_PREVIEW_HOLDER=<its name>` — and `--stop` (on `--port`, or on
everything you hold) drops yours and stops the server only when nobody else
holds it; `--list` shows what runs and for whom.
**Never stop a preview any other way** — not by pid, port, `pkill vite` or a tmux
session: another session may be using it. A separate preview (another account,
a clean origin) takes its own `--id`.

**Name it by the task.** Pass `--label '<a word or two>'` saying what the
checkout works on — not the branch name, in the language you talk to the user
in. Several previews run at once, and the label is how the user tells them
apart: the tab title starts with it, and a badge in the preview's bottom-left
corner lists every running preview by label, as does `/_previews` on any of
them. The label belongs to the checkout (`tmp/preview-label`) and outlives a
restart; pass it again to rename.

## Directory Structure

```
src/
├── components/       # Solid.js UI components (.tsx)
│   ├── chat/         # Chat bubbles, topbar, sidebars
│   ├── popups/       # Modal/popup components
│   ├── mediaEditor/  # Media editing UI
│   └── ...           # 200+ feature folders
├── lib/
│   ├── appManagers/  # 55+ domain managers (chats, users, messages, etc.)
│   ├── mtproto/      # MTProto protocol implementation
│   ├── storages/     # IndexedDB/localStorage wrappers
│   ├── rootScope.ts  # Global event emitter & app context
│   └── mainWorker/   # Background worker logic
├── stores/           # Solid.js reactive stores (13 stores)
├── helpers/          # 145+ utility functions
├── hooks/            # Solid.js hooks
├── pages/            # Auth pages (login, signup, etc.)
├── config/           # App constants, state schema, emoji, currencies
├── environment/      # Browser feature detection (39 modules)
├── scss/             # Global stylesheets
├── vendor/           # Third-party forks (solid, solid-transition-group)
├── scripts/          # Build & codegen scripts
└── tests/            # Test files
```

## Path Aliases

Always use these aliases instead of relative paths:

```typescript
@components/*   → src/components/
@helpers/*      → src/helpers/
@hooks/*        → src/hooks/
@stores/*       → src/stores/
@lib/*          → src/lib/
@appManagers/*  → src/lib/appManagers/
@environment/*  → src/environment/
@config/*       → src/config/
@vendor/*       → src/vendor/
@layer          → src/layer.d.ts    (MTProto API types)
@types          → src/types.d.ts    (utility types)
@/*             → src/

// Solid.js resolves to the custom fork:
solid-js        → src/vendor/solid
solid-js/web    → src/vendor/solid/web
solid-js/store  → src/vendor/solid/store
```

## Code Style (all oxlint-enforced)

Non-obvious rules — these differ from common defaults:

- **No space after keywords**: `if(cond)`, `for(...)`, `while(...)`, `switch`, `catch` — not `if (cond)`
- **No space inside `{}` / `[]`**: `{a: 1}` and `[1, 2]` — not `{ a: 1 }`
- **No trailing comma** anywhere
- **No space before function paren**: `function foo()`
- **`return await` required inside try/catch** (`typescript/return-await` in
  `error-handling-correctness-only` mode); elsewhere return the promise
  directly (convention, not linted)

Standard defaults, also enforced: single quotes, LF + final newline, no trailing whitespace, no tabs, max 2 blank lines, `prefer-const`. 2-space indent comes from `.editorconfig` (the linter only bans tabs).

## TypeScript Notes

- `strict: true` but `strictNullChecks: false` and `strictPropertyInitialization: false`
- `useDefineForClassFields: false` — important for class field behavior
- `jsxImportSource: solid-js` — JSX is Solid.js, not React
- MTProto types live in `src/layer.d.ts` (664KB, auto-generated); import from `@layer`
- Utility types (AuthState, WorkerTask, etc.) live in `src/types.d.ts`; import from `@types`
- Global types available everywhere: `PeerId`, `UserId`, `ChatId`, `BotId`, `DocId`, `Long`, `Icon`, `ApiError`, `ErrorType`, `MaybePromise<T>`. Defined in `src/global.d.ts`.

## Key Patterns

### Solid.js Components

Components are in `.tsx` files. Props typed inline. Use `classNames()` helper for class composition:

```typescript
import {JSX} from 'solid-js';
import classNames from '@helpers/string/classNames';

export default function MyComponent(props: {
  class?: string,
  children: JSX.Element
}) {
  return (
    <div class={classNames('my-class', props.class)}>
      {props.children}
    </div>
  );
}
```

### CSS Modules

Scoped styles use `.module.scss` files. Import as `styles`:

```typescript
import styles from '@components/chat/bubbles/service.module.scss';
// Usage: <div class={styles.wrap}>
```

### Solid.js Stores

Stores in `src/stores/` use `createRoot` + `createSignal` and export a hook:

```typescript
import {createRoot, createSignal} from 'solid-js';
import rootScope from '@lib/rootScope';

const [value, setValue] = createRoot(() => createSignal(initialValue));
rootScope.addEventListener('some_event', setValue);

export default function useValue() {
  return value;
}
```

### App Managers

Business logic lives in `AppManager` subclasses in `src/lib/appManagers/`. They communicate via `rootScope` events and are accessed via `rootScope.managers`:

```typescript
import {AppManager} from '@appManagers/manager';

export class AppSomethingManager extends AppManager {
  protected after() {
    // Initialization after state loaded
    this.apiUpdatesManager.addMultipleEventsListeners({...});
  }
}
```

All interaction with MTProto MUST go through the app managers. Managers wrap the raw APIs with a nicer interface, a caching layer, and the side-effect handling (saving peers, dispatching updates) the rest of the app expects. Managers are the source of truth.

**Strict rule — never call `apiManager.invokeApi*` directly from UI / component code.** Even though `rootScope.managers.apiManager.invokeApi(...)` runs in the worker (it goes through the manager proxy), it bypasses every wrapper: no caching, no `saveApiPeers`, no `processUpdateMessage`, no dedup with the rest of the app. If a component needs MTProto data, add (or extend) a method on the relevant `app*Manager` and call THAT from the UI:

```typescript
// ❌ wrong — UI making a raw MTProto call
const result = await rootScope.managers.apiManager.invokeApi('messages.getSearchResultsCalendar', {...});

// ✅ right — manager method wraps the call, UI invokes by domain intent
const result = await rootScope.managers.appMessagesManager.getSearchResultsCalendar({peerId, filter, offsetDate});
```

Invoking MTProto methods (inside a manager) is done via:

```typescript
// invoke normally
await this.apiManager.invokeApi('payments.checkCanSendGift', {gift_id: gift.id})
// invoke with deduplication
await this.apiManager.invokeApiSingle('payments.checkCanSendGift', {gift_id: gift.id})
// invoke and do something with the result (only available inside managers)
return this.apiManager.invokeApiSingleProcess({
  method: 'some.method',
  params: {...},
  processResult: (result) => {
    // when the result type has {chats, users} fields, use this method to save them
    this.appPeersManager.saveApiPeers(result);
    // when the result is `Updates`, use this method to handle them
    this.apiUpdatesManager.processUpdateMessage(result);
  }
});
```

### rootScope

Global event bus and context. Available everywhere:

```typescript
import rootScope from '@lib/rootScope';

rootScope.addEventListener('premium_toggle', handler);
rootScope.managers.appChatsManager.getChat(chatId);
```

IMPORTANT: `rootScope.managers.*` are asynchronous proxies to a shared worker. Every manager method returns a `Promise`, even if the manager's own methods seem synchronous.

### Managers belong to an account session

The tab switches between signed-in accounts in place (`@lib/accounts/switchAccount`), so the account a
flow started on may not be the one shown when its `await` returns.

- `rootScope.managers` (`TabManagers`) follow whichever account the tab shows, read at call time. Only
  what lives as long as the tab keeps them (the sidebars, the chat list, `appImManager`).
- Anything else holds managers bound to an account session (`AppManagers`):
  `bindManagersToSession(rootScope.managers)`. They reach the account they were taken in, and once the
  tab has switched away they send nothing and drop what comes back — an action the switch interrupted
  is not carried on. Tabs, popups and the media viewer get them from their base classes; a chat and a
  call have their own, tied to their account for good.
- A function that waits reads its managers once, before the first await, bound, and uses that after.
  `tweb/managers-before-await` (`scripts/oxlint/twebPlugin.mjs`) reports a read after an await or in a
  callback that runs later, and managers kept unbound; `TabManagers` is not assignable to `AppManagers`,
  so handing them to what keeps them asks for the binding (what only reads takes `ReadingManagers`).
- A save on a screen's way out that reads before it writes binds to the account for good
  (`bindManagersToAccount(managers, getCurrentAccount())`): the switch waits for closing screens a while only.
- A tab, a popup, the media editor or a picker asked for by a session that is over or on its way out is
  not opened (`isSessionLeaving`); hand the opener's managers on so the check knows whose it is.

## CSS / SCSS

- Global styles in `src/scss/`
- Component-scoped styles in `.module.scss` next to component files
- BEM-like class naming convention
- CSS variables used for theming

## Important Files

| File | Purpose |
|---|---|
| `src/index.ts` | App entry point, account/auth init |
| `src/lang.ts` | All i18n strings (232KB) |
| `src/layer.d.ts` | MTProto API types (auto-generated, 664KB) |
| `src/types.d.ts` | Utility/app types |
| `src/global.d.ts` | Global interface augmentations |
| `src/config/state.ts` | Application state schema |
| `src/config/app.ts` | App constants |
| `src/lib/rootScope.ts` | Global event emitter |
| `vite.config.ts` | Build configuration |
| `.oxlintrc.json` | oxlint config (style rules via `@stylistic/eslint-plugin` jsPlugin) |

## Agent Workflow

- **Never duplicate code.** Before adding logic, helpers, components, styles, or
  constants, search the codebase for an existing implementation and reuse or
  extend it. Every final review must explicitly check the completed change for
  duplicated code and remove any duplication found. `scripts/codex-review.sh`
  makes that check a Codex pass of its own, run beside the first round of the
  review.
- **A fix is as small and as local as what it is for.** A one-off need — one
  item, one case, one rename — never goes into a mechanism shared by everything
  (a loop over every item, a global stylesheet, a shared helper): there it is
  paid on every pass and drags guards in after it. If it fits nowhere else, say
  where it belongs (the server, a config) and ask.
- **Every final review also checks the change's performance** — above all
  animations and anything that touches style or layout:
  - A forced synchronous layout — reading `offsetWidth`, `clientWidth`,
    `getBoundingClientRect()` or `getComputedStyle()` after a DOM write, or
    `void el.offsetLeft` to restart a transition — is fine for a one-off heavy
    animation: a popup opening, a page switching, once per user action. It is
    not on a hot path — a chat-list row, an incoming update, the unread counter —
    nor in an animation that stands in many places and fires often: there every
    read goes before any write (`sequentialDom.measure` → `mutate`), and what
    has to be styled before its transition waits a frame instead of reflowing.
    Read only inside `measure(cb)` and write only inside `mutate(cb)`; their
    promise says no more than "done" — code after `await measure()` is not
    held to the read phase, and one more `await` puts it after the writes.
  - Animate `transform` and `opacity`. A layout property (`width`, `height`,
    `max-width`, `top`…) relays out on every frame — keep it to the one element
    that needs it.
  - What every row of a list wears is paid per row: mount the animation's DOM
    only while it moves, and skip what is out of sight, in a hidden tab, or
    with animations off (`liteMode`).
  - Measure rather than guess: CDP `Performance.getMetrics` (`LayoutCount`,
    `RecalcStyleCount` and their durations) around the change, with and without
    it, and with many items changing at once. A cost that matters gets a
    regression check (e.g. `e2e/dialogUnreadCounter.spec.ts` counts the
    layouts read while the counts of many rows change).
- **Every final review also checks the change in RTL** — mirrored, next to
  LTR, as "Right-to-left (RTL)" below describes. A screen that only works
  left to right is not finished.
- **After every context compaction, reread this entire `AGENTS.md` before
  continuing work.** A compacted context or summary does not replace the
  canonical instructions in this file.
- **Heavy test suites belong to the final review only — and only those the
  change touches.** `test:a11y`, `test:focus`, the Playwright e2e configs and a
  full `vitest run` take a minute or more each — never run them after every
  small change. While iterating, check the change live in the preview, or run
  the one test file that covers it (plus `tsc` when types changed). At the
  final review (task wrap-up, or a review is asked for) run a suite only if it
  can observe what changed: `test:popups` / `test:a11y` /
  `test:focus` cover the popup sandbox and the sign-in screens, their `:app`
  variants the signed-in client, `test:editor:e2e` the composer, `test:peek:app`
  the hold-to-peek on photos (`components/mediaPeek`), `test:idle:app` the profile
  column (`components/sidebarRight`), `test:viewer:app` the
  media viewer's paging (`components/mediaViewer`), `test:send:app` a message
  flying out of the composer (`components/chat/sendFlights`), `test:edit:app` a
  message changing where it stands as it is edited or reacted to, and the list keeping up with a streamed answer (`components/chat/bubbleTransitions`,
  and the shape it shares with the flight, `components/chat/bubbleShape`, the bubble
  sandbox, `components/bubbleSandbox`, and the outgoing gradient drawn once for the list,
  `components/chat/outgoingGradientUnion`), `test:react:app` a reaction chosen in a
  message's menu flying to its place (`components/chat/reactionFlight`), `test:theme:app` a chat's
  theme picker (`components/chat/themeChooser`), `test:calls` the calls'
  noise suppressor (`lib/calls/noiseSuppression`) and Opus DRED (`lib/calls/opusDred`; its call
  between two peer connections needs the machine's network interfaces), `test:memory:app` what a long
  session leaves in memory (caches, players, registries, the workers), `test:hot:app` (with `test:popups`, and
  `test:calls`, whose worklet runs the registry) the dev server's hot updates (`scripts/hot-*.mjs`,
  `@helpers/hotRegistry`, `@helpers/hotModule`). A change none
  of them exercises (chat-only styling, a manager fix) skips them. Report what
  ran, and what was skipped and why.
- **Heavy runs wait their turn on a shared machine.** Every Playwright run and a
  full `vitest run` take their workers from one budget for the whole machine —
  90% of the CPUs, shared by every checkout and worktree
  (`scripts/test-queue.sh`) — so suites from parallel sessions run one after
  another instead of starving each other into timeouts. A run may print
  `[test-queue] … waits for its turn` and sit there: start suites in the
  background, never kill a waiting run to retry it, and see who is ahead with
  `bash scripts/test-queue.sh`. A Playwright run narrowed to some files or
  tests gets at most 4 workers unless `--workers` says otherwise, so a few of
  them share the machine; vitest on a few files does not queue at all.
  Such a small run may also start out of turn, beside the budget, while the
  run at the head of the queue could not start anyway and the machine is
  measured idle — CPUs and memory alike: a full run holds its workers for its
  whole life, and most of it leaves them idle. The head still starts as soon as
  the runs in the budget leave it room, beside the small ones
  (`TWEB_TEST_QUEUE_BACKFILL=0` keeps a run in its turn).
  Trying the queue itself out goes on a queue of its own
  (`TWEB_TEST_QUEUE_DIR`), never on the machine's.
  The full run of a release build (`node build.js`) goes ahead of every
  waiting run, though never ahead of a running one
  (`TWEB_TEST_QUEUE_PRIORITY=1` — that build's alone, never set it for a
  suite of your own). `TWEB_TEST_QUEUE=0` runs without the queue; CI never
  queues.
- **A code review goes to Codex first.** Asked to review a change, an agent
  other than Codex does not review its own work: it hands the change, and what
  it is for, to Codex (GPT) with `scripts/codex-review.sh`, then checks each
  finding against the code before fixing or reporting it — the `codex-review`
  skill (`.claude/skills/codex-review/SKILL.md`) has the steps. Only when Codex
  is unavailable (the script exits 3: not installed, signed out, every model
  refused) does the agent review the change itself, and its report says so.
- **"Финализируй" (`/finalize`) means review, fix and commit.** It is the
  explicit request to commit that the rule under "What NOT to Do" waits for,
  and it covers only the change at hand: review it as above, fix what the review
  confirms, run the tests the final review calls for, and commit it as one
  commit of only that change — never pushed. A fix the code and the rules
  already settle is made without asking; a question only the user can answer
  holds the commit until they have answered and said to commit. The steps are in
  `.claude/skills/finalize/SKILL.md`.

## What NOT to Do

(Style rules are in "Code Style"; the import-alias, `invokeApi`-from-UI, and
`getUserMedia`-via-`getStream` rules are in "Path Aliases", "App Managers", and
"Key Patterns → Media devices" — not repeated here.)

- **Never commit on your own initiative — only when explicitly asked.**
  Iterating on a feature must not produce a trail of commits: keep the work in
  the working tree, and when asked to commit, fold the whole feature into ONE
  commit (on my) unless told otherwise.
- Do not add `oxlint-disable` (or legacy `eslint-disable`) comments without a reason
- Never hand-edit or manually run `format-lang` to regenerate `src/scripts/out/langPack.strings` — it is auto-generated from `lang.ts`/`langSign.ts` by the Vite-wired lang watcher (`watch-lang.js`) on dev-server start, on every `lang.ts` change, and on build. Edit the lang `.ts` source only.
- Never hand-edit `src/lib/settingsSearch/generated.ts` — it is the settings-search index, generated from the tabs (see "Settings tabs are indexed for search"). Change what the tabs render, or the extractor, and let it regenerate.
- Do not import from `react` or use React patterns — this is Solid.js
- Do not use heavy CSS selectors (deep descendant chains, universal `*`, expensive attribute matchers, `:not()` with complex arguments) — prefer a dedicated class on the target element
- **Never add a blocking MTProto request on the chat-open path.** `ChatInput.finishPeerChange` (and any sibling `finishPeerChange` in the chat stack) awaits a `Promise.all` before unfreezing the input — every entry there is paid in chat-open latency. Do NOT add `appPrivacyManager.getGlobalPrivacySettings`, `appProfileManager.getProfile` for unrelated peers, fresh `account.*` fetches, or any new uncached round-trip into that batch. If a feature needs server data, either: (a) read it from a manager-side cache that's already kept warm (e.g. `apiManagerProxy.getAppConfig`, `getPrivacy` after preload, cached userFull), (b) fetch it lazily AFTER the chat renders and reconcile via an event (`peer_full_update`, `privacy_update`, custom dispatched event) + a `update*` helper, or (c) preload at app startup and gate via `rootScope.premium`-style cached flags. The same rule holds for `appImManager.setPeer` listeners and `setChatListeners` — keep them event-driven, never `await managers.*` for a per-peer hot-path render.

## Agents & shared tooling

Skills and commands live **in the repo** as the single source; per-agent
integration only points at them:

- **Skills** — `.claude/skills/*/SKILL.md` (standard Agent Skills format:
  `name` + `description` frontmatter, optional bundled scripts). Claude Code
  discovers them automatically. Codex discovers them via symlinks in
  `~/.codex/skills/` pointing at these directories. An agent without skill
  auto-discovery should still open the matching SKILL.md and follow it when a
  task fits its description. Paths inside skills are relative to the repo root.
- **Commands / prompts** — `.claude/commands/*.md` are slash-command prompt
  files (`$ARGUMENTS`-style placeholders); Codex reads them via symlinks in
  `~/.codex/prompts/`. Exception: `forge.md` is Claude-Code-only — it depends
  on a Claude statusline usage gate and will not work elsewhere.
- **Tool-name mapping** — skill/command texts may name Claude Code tools.
  Substitute your agent's equivalent: "Agent tool" / "subagent" / `Explore`
  → spawn a sub-task or do the search inline; browser-pane `preview_start`
  → run `bash scripts/start-preview.sh --detach` and open the printed URL;
  `AskUserQuestion` → ask in chat.
- `.claude/launch.json` (preview servers) and `.claude/settings.local.json`
  (permissions) are Claude-Code-specific; the Codex counterpart is
  `~/.codex/config.toml`.

Re-create the Codex symlinks on a new machine (run from the repo root):

```bash
mkdir -p ~/.codex/skills ~/.codex/prompts
for s in changelog graphify run-build tg-port-feature tweb-bugs tweb-mtproto-debug; do
  ln -sfn "$(pwd)/.claude/skills/$s" ~/.codex/skills/$s
done
for c in planner task refactor-popup-procedural; do
  ln -sfn "$(pwd)/.claude/commands/$c.md" ~/.codex/prompts/$c.md
done
```
