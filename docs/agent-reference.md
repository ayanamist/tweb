# tweb agent reference

Detailed instructions moved from AGENTS.md on 2026-12-25 (upstream 9d427e76a). See [AGENTS.md](../AGENTS.md) for the workflow.

### Popup sandbox

Every popup, opened by click with mock data and **no Telegram traffic**. Two ways in:

- `?popups=1` on any dev/preview build (`.claude/launch.json` has a
  `tweb-popups` server for it — a plain vite server is enough, no auth needed).
  `src/index.ts` hands over before the session is restored, so nothing but the
  sandbox ever runs.
- `showPopupSandbox()` from the console of a running app, signed in or not, or
  Settings → Experimental → Popup Sandbox (a dev server, and the bundle a preview
  builds for a remote device; a production build has neither sandbox). The
  panel opens over the app and closing it (×) puts the real managers back. The
  fixture peers/messages are merged into the mirrors key by key rather than
  replacing them, so a live session's own cache survives. While it is open, an
  edit a story module takes reloads the page (`?popups=1` reloads for every
  edit); the app's own edits stay hot.

Signed in, the panel offers a second data source — **My data** — which builds the
stories out of the session's own dialogs, messages and gifts instead of the
fixtures, and runs them against the real managers. Writes are held back by a
name heuristic that fails closed (`liveManagers.ts`): only `get`/`is`/`has`/`can`
… reach the real manager, everything else resolves to `undefined` and is listed
in the panel. **Let popups write** removes that guard, and then a confirm button
does the real thing — deletes, leaves, pays. Stories with no live equivalent (a
payment form, a gift code) are marked `fixtureOnly` and stay on fixtures.

Either way every `rootScope.managers` call is answered from
`src/components/popupSandbox/`.

- A **story** is one popup in one state — arguments plus the manager answers it
  needs. They live in `src/components/popupSandbox/stories/`; add a file there
  and import it from that folder's `index.ts`. Import the popup module *inside*
  `open()`, never at the top (the popup graph has import cycles).
- A story asks `open(ctx)` for a peer by KIND (`ctx.peer('channel')`), a message
  (`ctx.message()`), a chat (`ctx.chat()`) or a gift — never for a fixture by
  name. That indirection is what lets the same story render from fixtures or from
  a real account; a story that reaches into `fixtures.ts` directly cannot go live.
- Anything a story does not answer resolves to `undefined` and is listed under
  "Unanswered manager calls" in the panel — that list is the to-do for making a
  half-rendered popup complete.
- The panel's theme select switches between `system` and every shipped theme
  (`day` / `night` / `light` / `tinted`) and survives a reload — the mock
  managers discard settings writes, so it is kept in `localStorage` instead.
  The direction select beside it (`ltr` / `rtl`) is kept the same way and lays
  every story out right to left; `?rtl=1` in the URL does the same.
- Going through 200+ stories takes more than one sitting, so each row has a
  checkbox for "I have looked at this one" and the list can be sliced by it —
  **All / Unchecked / Checked**, counted within whatever the search box is
  showing. Both the marks and the chosen slice live in `localStorage`
  (`checkedStories.ts`), so the reload an edit triggers does not restart the pass.
- `window.popupSandbox` (`ready` / `show` / `hide` / `list` / `open` /
  `closePopups` / `calls` / `unhandled`) drives the same registry from a script;
  `calls` and `unhandled` follow the active data source.
  `pnpm test:popups` runs the `e2e/popupSandbox*.spec.ts` suites in headless
  Chromium (~50 s): `popupSandbox.spec.ts` opens every story and fails on one
  that throws, never becomes visible or never leaves — twice, with full and
  with reduced animations; the others drive the composer's popups.
  `pnpm test:popups:full` adds Firefox and WebKit (~3 min).
- `src/tests/popupSandboxCoverage.test.ts` fails when a module under
  `components/popups/` can open a popup and no story imports it, so a new popup
  cannot land without one. It also fails when a story builds its popup out of a
  fixture without being marked `fixtureOnly` — that mark is what keeps live mode
  from quietly showing made-up data.

### Widget sandbox

HTML widgets — messages whose media is `messageMediaWidget` (layer 233), a zlib stream of
the widget's source — run on widget-sandbox v0.6.5, vendored in `src/vendor/widget-sandbox`
(its `UPSTREAM.md` lists tweb's own changes, with the measurements behind them). In every
browser the engine runs **off the page's thread** (the `worker` transport): one engine
worker per page runs every widget, each in a copy of a QuickJS VM (wasm) warmed once there
(a few milliseconds and ~5 MB a widget), with its validator beside it; the page only applies
what the widget draws to a shadow root and answers its layout queries. The widget's code
waits for those answers without knowing — JSPI where the engine has it (Chromium, Safari),
an asyncify build of the same QuickJS elsewhere (Firefox;
`src/vendor/widget-sandbox-quickjs/scripts/asyncify.mjs`). Nothing of a widget's own code
may run on the page's thread: keep new work for it in the engine worker. The engine in the
page (`inline`, also what a page without workers gets), a worker per widget (`sab`) and
the engine in an iframe (`frame`) are debug switches; `sab` needs a cross-origin isolated
page, which the dev server gives Chromium for a page opened with `?isolate=1`
(`Document-Isolation-Policy`).

**The time over a widget.** With no caption below the widget (none, or one shown above it) the message's time is
drawn over the widget's bottom corner, as over a photo, and the widget is told the band and the corner the time takes
(the content safe area: `env(safe-area-inset-*)` and `TelegramWidget.contentSafeAreaInset` in the widget,
`lib/widgetSandbox/safeArea.ts` here); the widget sandbox's Time switch draws it the same way.

**A widget enters its bubble drawn.** While the bubble is built the widget runs its first
task in a hidden copy of the bubble — the same classes and inline styles from the chat's
bubbles column down, laid out at the column's width (`components/widgetSandbox/staging.ts`)
— and the chat waits for that (the bubble's `loadPromises`; the start waits until the chat
waits, by when the classes that set the bubble's width are on it). The frame moves into the
bubble in the moment it enters (a custom element's `connectedCallback`), so the chat lays
the bubble out — and keeps its scroll — with the widget's content and height already in
it. That holds for the widgets in sight; the chat waits for no other. An opening chat counts
its first screen with each widget's height known in advance (`lib/widgetSandbox/sizing.ts`:
the bot's, else the one it reported when it last ran at this width and text size, kept per
message on the account's disk beside the widgets' storage (`lib/widgetSandbox/heights.ts`), else the lowest a
widget is), counts again as the widgets it
waits for report theirs, and lets go of one whose message falls out of sight; a bubble that
goes in out of sight (the rest of the page, history loaded by scrolling) keeps the widget's
place at that height and the widget starts a screen before it comes into view
(`WidgetBlock`'s `lazy`). A height change above the screen keeps what is on screen in
place: the chat's scroller does not anchor its content by itself. A widget that starts
again where its picture is (shown after it was parked, new HTML) starts hidden over the
picture and takes its place once it has drawn. Past
`MAX_LIVE_WIDGETS` the widgets hidden the longest keep their last picture without an
engine (`WidgetHost.suspend()`) and come back to life when shown.

The client side follows upstream's `docs/client-checklist.md`: the bubble
(`components/chat/bubbles.ts`, `components/widgetSandbox/widgetBlock.tsx`) sizes the
widget from the bot's `width` / `height` (200 px minimum width, heights in 50…600,
clipped), passes the bubble's colours as the theme (an outgoing bubble of a gradient that
holds a widget is of one colour, the one the gradient shows most: `.bubble.is-out.widget-message`,
`--message-out-gradient-solid-color`), confirms every external link with
the whole URL (`lib/widgetSandbox/actions.ts`) and keeps each message's Web Storage on
disk (`appWidgetsManager`, deleted with the message, the history, the account and on
Clear cache). Rendering is on unless the server's app config says `web_widgets_disabled`
(`isWidgetRenderingEnabled`); `localStorage['tweb-widgets'] = '0'` turns it off in a browser.

A widget is fixed code plus changeable state. The bubble hands it the message's chat
state and shared state and the server's flags as they are (`lib/widgetSandbox/messageWidget.ts`);
the bot's edits of the state (`updateMessageWidgetData`, or an edit of a supergroup's post)
reach the running widget through the bubble's edit path (`WidgetHost.setData`, nothing
restarts); its requests go out like a callback button's press
(`appWidgetsManager.getBotWidgetQueryAnswer`); a shared widget (`widget_id`) that watches its
shared state is polled while in view, through one message per `widget_id` at the server's
period (`lib/widgetSandbox/publicData.ts`); and a message with `can_query` shows the network
marker in its time, which explains itself on a tap or hover. A height change on screen
keeps the edge the widget chose (`setResizeAnchor`) where it is. Widgets get no Gram Wallet
yet, so the client passes no `context.wallet`: `TelegramWidget.wallet` is null and the
framework refuses wallet calls and requests for the wallet (`onWallet`, the wallet window
and `with_wallet` come with the wallet's side of it).

A widget's DOM lives in the app's page, so `index.html` carries a Content-Security-Policy
that keeps markup from reaching the network (images, media, fonts and style sheets only
from the app, `data:` and `blob:`; no form submissions, no plugins). Frames, scripts and
connections are not restricted: mini apps, games and payment forms are third-party
frames. A new feature that loads an image, a font or a media file from another host
has to go through the app (as Telegram's files do, by MTProto into `blob:`) or widen the
policy deliberately. Instant View's HTML embeds are written into `public/embed.html`
(a sandboxed frame without `allow-same-origin`), not a `srcdoc` frame, which would
inherit the policy.

They have a sandbox of their own on the popup sandbox's panel and mock environment:
`?widgets=1` on a dev or preview build (the preview's built bundle included), or over a
running app: Settings → Experimental → Widget Sandbox, `(await widgetSandbox()).show()`.
It lists every fixture widget (`src/lib/widgetSandbox/fixtures/`, a copy of part of
upstream's corpus, all of its attack corpus and its conformance set, and tweb's bench
widgets and two attacks of its own) and shows the one picked
— or, in the **All in a row** view, every listed widget one after another, scrolled
(filter first: each one starts). The engine (worker / inline / sab / frame), sab's
renderer and the worker's suspension (JSPI / asyncify) and number of engine workers switch
live; what widgets ask the client for (a link, a t.me link, a haptic) is listed in the
panel instead of done, and their storage lives in memory. A mock bot answers their
requests, and a mock Gram Wallet their wallet calls (the Wallet switch: none, or a window
the user confirms or declines, or a wallet that refuses). The **Bench** view measures
every engine this browser can run against the others on the same widgets
(`lib/widgetSandbox/bench.ts`: starts, a batch, animations, script work, layout queries,
a large DOM, memory where the browser tells it) and gives the table as Markdown.
`window.widgetSandbox()` drives it from a script (`open`, `setView`, `setRenderer`,
`setTransport`, `setSuspend`, `setEngines`, `setWidth`, `setTheme`, `actions`, `bench`),
and also puts fixture widgets into the open chat as messages nobody sent (`inject()`: all
of them; `inject(name, {width, height})` with the bot's size). It is
covered by `e2e/popupSandboxWidgets.spec.ts`, part of `pnpm test:popups`, which also runs
the whole attack corpus against a canary on a port of the checkout's own
(`e2e/widgetCanary.mts`, started by the popups config, whose servers aim the corpus,
written for 127.0.0.1:9999, at it).

### Bubble sandbox

A bubble of the open chat put in any state by click, as many times as it takes
to watch the change between two states: `showBubbleSandbox()` from the console
of a signed-in dev server or preview bundle, or Settings → Experimental → Bubble
Sandbox, with the chat open first (switching chats closes it). Its panel
(`src/components/bubbleSandbox/`) acts on the last bubble in view, or on the
ones picked (Pick, then a click; Shift adds). A state is the message as it is
with parts of it changed, axis by axis (`states.ts`: text of every kind, media
of the chat's own, edited, views, a pin, a forward, a reply (a quoting one, one
whose quote comes late), buttons, reactions (their counts, custom emoji, stars),
a voice message's text — a change of a new kind is a new axis or option there),
and showing one hands the chat the events the worker would hand it for that
change, in that tab only (`dispatchEventSingle`): nothing reaches Telegram.
Stream has a bot's answer come in pieces at the chat's end the same way, and go
when pressed again. After every
change it says whether the chat changed the bubble in place or rendered it
anew, and for what. Shuffle and Auto go through the ticked axes, Back returns
to the state before (Space on a focused button repeats it); the animation
level, the speed every WAAPI animation plays at, the direction and how an edit
shows in the time are switched there too. Closing it, or leaving the chat, puts
everything back. `window.bubbleSandbox` drives it from a script while it is open.

### Memory

What a tab costs, and where it went. Chrome charges a tab for every SharedWorker
it hosts (MTProto, the crypto and lottie pools) and for memory no JS heap shows,
so `performance.memory` alone says little.

- `await memoryReport()` in the console: this thread's structures plus a round
  trip to every worker of the tab, and the records those workers set.
- `?memoryWatch=1` (off otherwise — a developer's own tab, never every user's):
  a sample every 15 minutes into localStorage, with what the tab was doing
  (`ctx.*`) and the records kept beside them, for as long as the URL carries the
  flag (a reload and a restored tab keep it). `memoryWatch()` in the console
  does the same until `memoryWatchStop()`. Read it with `memoryWatchSummary()`,
  `downloadMemoryWatch()`, or inside `downloadLogs()` in line with the logs.
- A worker remembers the moment a holder of its sets a record, with what it held
  then (`createPeakRecorder` in `@lib/debug/memoryStats`; the lottie heap uses it).
- From outside the page, `MemoryProbe` (`e2e/memory.helpers.ts`) reads what the
  page cannot: every isolate's heap, the renderer by allocator (a memory-infra
  dump) and the DOM's counters. `test:memory:app` is built on it.

### The app's top level: `hotReloadGuard`

**Strict rule — code below the app's top level never imports it.** The top level is the singletons
(`appImManager`, `appDialogsManager`, `appSidebarLeft`/`Right`, `internalLinkProcessor`), the tab registry
(`solidJsTabs/tabs`) and the popups and viewers they open (`showPremiumPopup`, `showStarsPopup`, `showForwardPopup`,
the stories viewer, `AppMediaViewer`, …). A component, popup, wrapper or tab reads them at call time from the
registry instead — never while modules are still being evaluated:

```typescript
// ❌ wrong — the whole app becomes part of this module's import graph
import appImManager from '@lib/appImManager';
import {AppSettingsTab} from '@components/solidJsTabs/tabs';

// ✅ right
import {hotReloadGuard} from '@lib/solidjs/hotReloadGuardProvider';
hotReloadGuard.appImManager.setInnerPeer({peerId});
slider.createTab(hotReloadGuard.tabs.AppSettingsTab).open();
// in a Solid component, from the context:
const {appImManager} = useHotReloadGuard();
```

An import from the top level puts the whole app into the importer's graph: every test of it reruns on any edit
(`vitest --changed`), and a hot update through it re-runs the importer with fresh copies of the singletons — a
second `appImManager` while the log says "hmr update" and the page looks fine. The singletons register themselves
where they are made; everything else is registered by `@lib/solidjs/hotReloadGuardValue`, which only the app's root
imports. A new entry: its type in `hotReloadGuard.ts`, its value in `hotReloadGuardValue.ts`. A test that mocks a
top-level module hands the mock over with `registerHotReloadGuard({...})`. A value or helper that low-level code
needs from a top-level module (a constant, a pure function, a small component) moves out into a module of its own
(`@lib/appColumns`, `@components/dialogElement`, `@components/stars/starsAmount`).

`src/tests/importGraphBudget.test.ts` is the ratchet: it fails when the largest import cycle, the modules whose edit
reloads the page, or the hot updates that make a second instance of a singleton grow past
`scripts/import-graph.budget.json`. `node scripts/import-graph.mjs` (`hmr`, `why <file>`, `hazards`, `funnels`,
`tests`, `cycle` — see its header) shows what an edit reloads and why, and which import closed a cycle; lower the
budget with `check --update` when the numbers shrink.

**A module's top-level state survives a hot update by itself, in dev.** Vite re-stamps every importer of an edited
module, so a boundary that runs again runs the modules under it again too. The dev server rewrites every app module
it serves (`scripts/hot-reload-plugin.mjs` → `scripts/hot-module-transform.mjs`, kept by `@helpers/hotRegistry`) so
that the next evaluation keeps what the previous one made — nothing in the sources asks for it, and the build is
untouched:

- a top-level `const` whose value is state — anything but literal data, functions, another name for something, data
  the module changes, or what `defineSolidElement` makes (it takes the update itself) — a top-level `let` a function
  uses, and a static field made with a call are made once per page.
  An edit of the code that makes one, or of a function, table or class's static method it is made from (in any
  module), reloads the page;
- every top-level class: the first evaluation's class stays the one the instances and `instanceof` hold, and each
  later evaluation copies its methods onto it. What a live instance cannot take reloads: a constructor or field
  initializer, a method the constructor calls, a method it holds as a value (`this.x.bind(this)`, a listener), a custom
  element's lifecycle callback, a function or another class's static method its construction calls, or a factory whose
  product a method stores on it — the markup of JSX among them, which Solid hoists out of the code;
  and private members (`#x`), which another evaluation's methods cannot read — a class with them reloads whenever its
  module runs again;
- a TypeScript namespace that holds state (`I18n`) cannot be kept without its code: its module reloads when it runs
  again;
- a module that accepts its own updates (`import.meta.hot.accept()`, or solid-refresh's for components): an export its
  importers hold — a function, a table, a re-export — that changed reloads.

A closure made before the update — a listener added inside a method, a callback handed to another module — keeps the
code it captured until a reload (but for a dynamic `import()`, which always loads the latest version), and what a method that already ran built (DOM, an instance's state) stays as built —
construction included past the constructor's own code and the methods it calls directly: what those call in turn
runs at other times too (`ChatBubbles.constructBubbles` reaches `renderMessage`), and an edit of it applies from its
next call. A module an edit leaves with no importer is dropped, and its `hotEffect`s are undone.
`e2e/popupSandboxHotRerun.spec.ts` (in `test:popups`) and `test:hot:app` run every module the sandbox, or a signed-in
boot, loads once more with the same code, as a hot update does, and fail on a reload none of these rules asks for.

What a module *does* at its top level runs again with it, and is left to the module: a listener goes through
`hotListen(import.meta.hot, rootScope, 'event', onEvent)`, any other setup with a cleanup (an interval, a window
listener with options, a root with effects) through `hotEffect(import.meta.hot, () => cleanup)` (`@helpers/hotModule`),
so the new one replaces the old. A top-level statement that acts on kept state (`promise.resolve()`,
`Tab.prototype.init = ...`, `if(...) set.add(...)`, `Object.assign(state, ...)`) is kept with it, and so is a table it reads: it runs once per
page, and an edit, an addition or a removal of one reloads. A custom element: `define` behind `if(!customElements.get(TAG))`, instances built by
`new (customElements.get(TAG) as typeof X)()` (a `static create()`), since a re-run module's class is unregistered.

A reload the page asks for goes through the dev server, so the log says "page reload <file> (<reason>)" —
`import.meta.hot.invalidate()` does not reload, it re-runs the importers. A module a worker imports never mentions
`import.meta.hot` (it would pull Vite's client into the worker), and `@helpers/hotRegistry`, which every module
imports, neither does nor imports anything, nor needs timers: an AudioWorklet, which has none, runs it too.

### Media devices (camera / microphone)

**Strict rule — never call `navigator.mediaDevices.getUserMedia` directly when you need a camera or microphone. Use `getStream` from `@lib/calls/helpers/getStream`.** It is the single chokepoint for every `getUserMedia` in the app (calls, voice notes, round-video notes), so two things happen for free:

- It honours the device the user picked in **Settings → Speakers and Camera** (`appSettings.callDevices.cameraId` / `microphoneId`).
- It self-heals a stale selection: if the saved device is gone it strips the `deviceId`, clears the now-dead `callDevices.*` entry, and retries on the OS default — incrementally, so a still-valid device survives when only the other one is stale.

```typescript
import getStream from '@lib/calls/helpers/getStream';

// ❌ wrong — ignores the chosen device, no fallback
const stream = await navigator.mediaDevices.getUserMedia({video: true, audio: true});

// ✅ right — selected device + self-healing fallback
const stream = await getStream({video, audio});
```

For the standard call-tuned video/audio constraints (which already inject the selected device), build them with `getVideoConstraints()` / `getAudioConstraints()` from the same folder; otherwise pass your own constraints and `getStream` handles acquisition + device fallback.

### Opus DRED in calls

Calls carry Opus DRED (Deep REDundancy) as Telegram for iOS does, through frame transforms
(`src/lib/calls/opusDred`; libopus 1.6.1 with DRED and its weights in `src/vendor/opus-dred`, built
by `scripts/vendor-opus-dred/build.sh`). The browser's encoder knows nothing of DRED: the call's
microphone sender re-encodes each of its packets with DRED (`dredSender.ts`), and each incoming
audio receiver rebuilds lost packets from the DRED of the next one, playing them late in the packets
that follow (`dredReceiver.ts` — a browser takes no packets from a transform but those it received).
A voice chat's transforms run in `opusDred.worker.ts`, a conference's in its encryption worker, on
the plaintext. So a transform goes on a call's audio sender and receivers where the e2e one does:
before the first frame (`OpusDredCall.attachSend` / `attachReceive`), and a new place that creates
an audio sender or receiver needs it too. The switches are the server's (`opusDredSettings.ts`);
the call log has a line of what DRED did every 30 s.

### Object URLs (`blob:`)

Shared blob URLs (thumbnails, avatars, backgrounds — anything minted by the
worker) are revocable: the worker's LRU may evict and revoke them at any time
(30 s grace after eviction). The rule is not enforced by types or lint, and
getting it wrong fails rarely and unreproducibly — so pick the right case
consciously:

- **Rendering an image** (`<img>`, canvas, one-shot CSS): just use the URL
  from the manager (`downloadMediaURL` / `cacheContext.url`). No bookkeeping —
  a decoded bitmap survives revocation, and a later re-render simply
  re-requests a fresh URL.
- **Handing the URL to something that will RESOLVE it later** — a playing or
  looping media element (seek/loop re-read the blob), MediaSession artwork,
  long-lived CSS background: take `pinObjectURL(url)` from `@helpers/objectUrl`
  and call the returned unpin in the consumer's cleanup (usually
  `middleware.onClean`). A missing pin breaks playback only after the URL is
  evicted — i.e. almost never in testing, occasionally in production.
- **Tab-local one-off URL** (editor previews, probes, worklet scripts): create
  it through an `ObjectURLScope` and dispose the scope. Never pass a tab-minted
  blob URL to the worker (`setSharedObjectURL` accepts worker-minted URLs
  only — a tab's URL dies with the tab).

### Highlighting text in rendered DOM

**Strict rule — never wrap matched text in `<span>`/`<mark>` or synthesize
`messageEntityHighlight` entities to point at a piece of rendered text. Use
`highlightText()` from `@helpers/dom/textHighlight`** (options and modes are
documented in the file; styles in `scss/partials/_textHighlight.scss`).

### Animation levels

Interface animations have three levels (`liteMode.getAnimationLevel()`): **0**
off, **1** reduced, **2** full. Reduced is "Interface Animations" on with
"Motion Effects" off in Power Saving, or the OS reduce-motion preference under
`?a11y=1` (`liteMode.isMotionHeldBySystem()`; level 0 stays the switch that
turns everything off). It follows the platforms' Reduce Motion: control feedback
(colour, toggle knob, checkbox tick, the press highlight — a ripple that does not
spread, only fades), fades and spinners stay, and so does something growing or
shrinking where it stands (a block entering or leaving the flow, a section
expanding, a field following its content) — a fade at a size that changes at
once opens a hole before it or leaves one after. Slides and zooms become
crossfades; what travels (a position, a reorder, a flight to a new place),
scrolling and the window's own layout (columns, sidebars) change at once, and
changing digits are replaced in place rather than rolled; decorative effects
(shake, shimmer, pops, hover zooms, looping waves) go. One shift is kept on
purpose: the bubbles stepping aside for the selection checkboxes — short, the
user's own doing, and worse as a jump.

- **JS:** `isAvailable('animations')` is level 1 and up, `isAvailable('motion')`
  level 2. Gate movement on `motion`, growth on `animations`. Code that waits
  for a `transitionend` or `animationend` must be gated on the same level as the
  CSS that fires it — an event that never comes leaves things stuck at level 1.
- **SCSS:** the body carries `animation-level-0`, or every level up to the
  current one, so `@include animation-level(1)` is reduced and full, `(2)` full
  only, `(0)` off only, `animation-level-below(2)` off and reduced,
  `animation-level-only(1)` reduced alone. A fade or a size goes under `(1)`,
  movement under `(2)`. A transition list that does both is written once, with
  `animation-level-transition(...)`, which hands reduced the part that does not
  move (fades, colours, sizes and margins; transforms, positions, padding and
  font size move); an icon swapped in a button uses `animation-level-icon-in` /
  `-out`. The mixin does not touch the states: where a hidden state is an offset
  or a scale, neutralise it below level 2 (`transform: none`), or hiding makes it
  jump before it fades — but only where something else (`visibility`,
  `pointer-events`, `display`) keeps the hidden element from being clicked; one
  that `scale(0)` alone hides is better gone at once. In a `.module.scss` use
  the `-global` mixins (`$global: true` for the transition one): a plain
  `animation-level(...)` gets its body class hashed and never matches.
- **Durations:** a fade has no distance for the eye to follow, so at level 1 it
  is short — 150–200 ms, going quicker than coming. The shared timings
  (`--transition-standard-*`, `--ripple-duration`) shorten themselves there
  (`base.scss`), for the growth they time as well; a fade that stands for a
  movement keeps to that range rather than inheriting the movement's length
  (an ambient fade of its own, a background settling, may take longer).
- **Shared pieces already follow the levels:** `TransitionSlider` (every type
  crossfades at level 1), `fastSmoothScroll`, `smoothScrollBehavior()`,
  `AnimationList` (keyframes without what moves, by `reducedKeyframes`),
  `HeightTransition`, `crossfadeContent`, the popup and menu CSS.

### Settings tabs are indexed for search

Settings has a search over every screen and row, and its index is **generated
from the tabs themselves** (`src/scripts/generate_settings_search.js` →
`src/lib/settingsSearch/generated.ts`, rebuilt by the Vite plugin on build and on
every settings-tab edit). A new tab or row is picked up with no bookkeeping —
*if* it follows the conventions the extractor reads. When adding to Settings,
check the things it cannot guess:

- **Declare the tab in `solidJsTabs/tabs.ts`** — `scaffoldSolidJSTab({title: 'LangKey', getComponentModule: () => import(...)})`. The export name becomes the section id and `title` its heading; a tab declared elsewhere, or without a title key, never appears in results.
- **It has to be reachable.** The tree is built from the tab constructors an indexed tab references in a row that opens them (`makeSubTabConfig(icon, 'Key', Tab, tab)`, `addRow(..., () => createTab(Tab))`). A tab nothing opens is dropped.
- **A tab that needs a payload needs an opener.** The search opens a section directly, passing the class's `getInitArgs` when it declares one; anything else `open()` requires goes in `SECTION_OPENERS` (`@lib/settingsSearch/openers.ts`), or the result opens an empty screen. A tab that only makes sense inside a flow (wizard steps, detail views) belongs in `NON_NAVIGABLE_SECTIONS` in the same file — it and everything under it leave the results.
- **Rows come from the labels a tab renders**: `<Row.Title>{i18n('K')}</Row.Title>`, `<Section name="K">`, title-ish props and option lists, `ButtonMenuToggle` items. Titles computed at runtime, and labels that exist only in a row's context menu, are not indexed. Captions, notices and input labels are excluded by the generator's deny lists — extend those there instead of contorting a tab.

Two things travel with a new setting:

- **Synonyms are language-pack strings, never build-time text** — add `'<TitleKey>.SearchKeywords'` (comma-separated) to `lang.ts` so every language gets its own from the server.
- **Deep links** live in `src/scripts/in/settings-links.csv`, the `tg://settings/...` table shared with the other clients. A link points at its control instead of performing the action, the way tdesktop does (`edit/log-out` opens the header menu and flashes the item); where another client's behaviour differs, follow that client. Paths the index cannot address are cases in `internalLinkProcessor`.

`src/tests/settingsSearchIndex.test.ts` fails if the checked-in index is stale, holds anything but identifiers, or drops a link from the table — run it after touching a settings tab.

### Imports from `@layer`

All MTProto types come from `@layer`:

```typescript
import {Message, Chat, User, InputPeer} from '@layer';
```

## Accessibility (a11y) is part of every UI feature

**Every new or changed interface must include accessibility in its design,
implementation, and review.** Apply the requirements below to the affected flow
before calling the feature complete.

**The layer is off by default and on with `?a11y=1` (`Modes.a11y`)** until it
settles. With the flag off the client must look and behave as it did before the
layer; with it on, as described below. So every addition that someone without
assistive technology can notice goes behind `Modes.a11y`, read at call or render
time: tab stops, `.focus()` and focus restoration, focus traps, key handlers and
key routing, `inert`, element swaps to `<button>`, reduced motion, and focus
rings (scope CSS with `:where(.a11y)` / `:global(:where(.a11y))`, which keeps
specificity). ARIA names, roles and `.sr-only` text stay on either way. The shared
helpers (`createFocusTrap`, `buttonKeyDown`, `ensureButtonSemantics`,
`attachTabList`, `attachPickerGrid`, `handleMenuKeyDown`,
`updateScrollRegionFocusable`, `attachClickEvent`'s keyboard click) already check
the flag, and a control that becomes a native `<button>` only with the layer is
an `A11yButton` (`@components/a11yButton`; imperatively `Button(..., {asDiv:
!Modes.a11y})`). The a11y and focus suites open their pages with `?a11y=1`, and a
unit test of the layer imports `@/tests/helpers/a11yLayer`.

- **Start with native semantics.** Use buttons for actions, links for navigation,
  and native form controls where possible. Preserve label/control associations;
  never nest interactive controls. Expose names, values, errors, and states
  (disabled, expanded, selected, checked, loading) through native attributes or
  appropriate ARIA. Reuse visible labels and localized strings from `lang.ts`;
  give icon-only controls meaningful names and hide decorative icons from AT.
- **Preserve established presentation and behavior.** Reuse native caret and
  existing field-focus styling instead of adding a second outline. Avoid blanket
  restyling, tab stops on layout wrappers, and live regions around long content.
  Opt into focusable reading/scrolling regions deliberately; keep contrast
  enhancements behind the user's setting. Check that keyboard guards preserve
  existing editor shortcuts as well as protecting other focused controls.
- **Reuse the shared interaction layer.** Search for existing button, row, input,
  menu, tab, navigation, and focus helpers before adding behavior. Extend those
  helpers when needed. Do not copy Enter/Space handlers into individual controls
  or implement separate business logic for keyboard activation. Native buttons
  already handle keyboard activation; custom widgets should share their
  navigation logic. Global shortcuts must respect focused controls and editors.
- **Make every action usable with a keyboard.** Keep a logical focus order and
  visible focus indicators. Follow the relevant widget's arrow/Home/End behavior
  through shared helpers; avoid positive `tabindex`. Inactive or hidden panels
  must not leave controls in the tab order or accessibility tree; use the
  existing visibility/`inert` mechanism, not `aria-hidden` alone.
- **Handle focus across the full lifecycle.** Dialogs need appropriate initial
  focus, modal containment, and restoration on close. Menus and dismissible
  overlays need consistent Escape behavior, including nested overlays and an
  opener that has been removed. Reuse the existing overlay/focus lifecycle.
  For UI that can move into Document PiP, use the owning/active document for
  creation, listeners, focus, and cleanup; support moving back to the main tab.
- **Preserve visual accessibility.** Check text, controls, and focus contrast in
  the shipped themes, support zoom and narrow layouts, avoid color-only cues,
  and respect reduced-motion preferences.
- **Verify the affected flow in the browser preview.** Exercise opening,
  changing, submitting/cancelling, and closing with Tab/Shift+Tab, Enter/Space,
  arrows, and Escape as applicable; check focus restoration and pointer/touch
  behavior too. Run the relevant existing accessibility checks (in the final
  review — see Agent Workflow) and add focused regression coverage for shared
  or complex interaction changes. Include
  responsive/PiP states when the feature supports them.
- **Report what was actually verified.** Distinguish automated checks (including
  Axe), fixture tests, authenticated UI checks, and screen-reader testing.
  Check screen-reader names, roles, states, and announcements for affected
  custom interactions when available, and explicitly record untested cases.
  Passing Axe or source review alone does not establish full accessibility.

## Right-to-left (RTL) is part of every UI feature

Arabic, Persian, Hebrew and the other right-to-left languages lay the whole
client out mirrored. **Every new or changed interface must work right to left**:
design it, build it and check it that way before calling it done — the same as
accessibility, never a follow-up. What mirrors and what does not follows the
common bidirectional guidelines (Material Design's Bidirectionality, Apple's
Right to left, the W3C's internationalization notes) — never another Telegram
client, whose RTL support is incomplete.

- **How the direction is set.** `I18n.applyDirection()` (`@lib/langPack`) puts
  `dir`, `lang` and `.is-rtl` on `<html>` on every language apply, by the
  server's word on the language (`langPackLanguage.rtl`, kept with the pack as
  `rtl`), or by its code (`isRTLLangCode`) for a pack without it. A switch in Settings → Language flips the
  running app without a reload, so nothing may decide the direction once, at
  load or at construction: read `I18n.isRTL()` (a signal; `I18n.getIsRTL()`
  outside a reactive scope) when laying out. `?rtl=1` forces RTL in any
  language, `I18n.forceRTL(true | false | undefined)` flips it live from the
  console, and the popup sandbox has a direction switch next to its theme.
- **CSS is logical, not physical.** `margin-inline-*`, `padding-inline-*`,
  `inset-inline-*`, `border-inline-*`, `text-align: start | end`, logical corner
  radii (`border-start-start-radius` …). Physical `left` / `right` only for a
  coordinate that is physical: a position JS measured, `left: 50%` centring,
  full width. Movement along the line multiplies by `var(--reflect)` (`1` / `-1`):
  `translateX(calc(100% * var(--reflect)))`, gradient angles
  `calc(90deg * var(--reflect))`, a shimmer or loading sweep running from the
  inline start; origins use `--transform-origin-inline-start` / `-end`. Where nothing logical exists (`background-position`, `clip-path`,
  shadows), override under `.is-rtl &`. Never set a logical property and its
  physical twin for the same side in one block: production's lightningcss
  emits the lowered logical rule after the block with a higher specificity, and
  the physical one silently loses in the build only (logical radii become
  `:lang()` rules — one reason `<html lang>` must be right).
- **Icons.** Glyphs that point along the line (arrows, back, send, reply,
  forward, undo, list bullets) are listed in `src/iconsReverse.ts`; `Icon()` and
  `<IconTsx>` give them `.icon-mirror`, which the stylesheet flips in RTL (with
  `scale`, so it composes with a `transform` animation). A new directional icon
  goes into that list; a glyph that points along the line in one place only (the
  logo as a send plane) takes the class `icon-mirror` there — never a hand-made
  `scaleX(-1)`.
- **JS geometry and input.** `getBoundingClientRect()`, `clientX`, `offsetLeft`
  and `style.left` are physical: mirror whatever is measured from "the start" of
  a row, and prefer writing logical styles (`style.insetInlineStart`) or a CSS
  variable the stylesheet applies logically. `scrollLeft` is `0` at the start
  and negative toward the end in RTL. In a horizontal widget ArrowRight means
  "previous" and ArrowLeft "next" (`getInlineArrowKeys()`); horizontal swipes
  and drags (swipe-to-reply, swipe-back, tab swipes) flip their sign
  (`handleTabSwipe` already does).
- **Sequences page in reading order.** The media viewer, stories, the profile
  photo carousel, slideshows and any other gallery or carousel put the next item
  at the inline end — on the left in RTL: its arrow, the side a click goes on by,
  ArrowLeft, a swipe to the right and the slide all point that way, and a
  progress that counts steps (the stories strip) fills from the right. One
  inside content of its own direction (a page's or a rich message's slideshow)
  pages that way. Outgoing messages sit on the left.
- **Text.** Content whose direction is unknown — names, messages, captions —
  gets `dir="auto"` (`setDirection()` / `setInnerHTML()`); strings that are
  always left to right — phone numbers, codes, card numbers, URLs, standalone
  @usernames, signed amounts, code — get `dir="ltr"`; parts joined into one line
  are isolated (`unicode-bidi: isolate`) so one RTL part does not reorder its
  neighbours. A string an RTL pack lacks falls back to English, which `I18n`
  puts in a left-to-right isolate inside its element (`untranslatedKeys`), the
  spaces that join it to its neighbours left outside. The composer lays a draft
  out in the direction it is sent in (`editorDocumentRtl`, the first block with
  text), not the interface's.
- **What is not mirrored.** Media playback — seek and progress bars, voice
  waveforms, video timelines, play / rewind / forward — runs left to right: it
  follows the tape, not the reading direction. Put the attribute `dir="ltr"` on
  the control (icons inside a `[dir="ltr"]` island are not mirrored) and keep its
  geometry physical. Media content, stickers, illustrations, avatars, QR codes,
  maps, charts and graphs, clocks and anything that turns clockwise, check marks
  and digits stay as they are. Value sliders (volume, sizes, colours) do mirror;
  a native `<input type="range">` takes its arrow keys through
  `onRangeInlineArrowKey` (WebKit steps a right-to-left range by the keys'
  sides, not by its direction).
- **Verify it.** Look at the change in the preview with `?rtl=1` (or flip
  `I18n.forceRTL()` and back) side by side with LTR: layout, open/close and
  slide animations, menus and tooltips opening toward the right side, scrolling
  strips, keyboard and swipe directions. For an RTL language's own text, switch
  the language to Arabic or Persian in Settings — on the preview's built bundle
  (`?static=1`): the dev server lays the local English strings over the
  server's pack. The direction switch
  itself is covered by `src/tests/langDirection.test.ts`, and
  `e2e/popupSandboxRtl.spec.ts` (part of `test:popups`) opens every popup story
  in both directions and fails on a box that does not stand mirrored, and checks
  that a value slider runs from the right.

## The changelog is for the people who use the app

`CHANGELOG.md` (English) and `CHANGELOG_ru.md` (Russian) are read by people who
use Telegram, not by developers. A version's section is the post about it in
@WebK_en / @WebK_ru, a rich message with a clip under each feature. Its
headlines with their leads are the short message each account gets once, in its
"Telegram" chat, when its client updates to the version (`generate_changelog.js`
→ `public/changelogs/` → `apiUpdatesManager`); the section ends with a link to
the post. The version line in the main menu links to the file. It is not a
commit log:

- It says what people can do now and what works better for them, in the app's
  own names for things. No code, files, internals, protocol terms or bug links,
  and nothing that is off by default or that only developers see.
  `src/tests/changelog.test.ts` turns away the obvious technical words.
- What has not been announced yet waits under `### Unreleased` at the top of
  both files. Before a Build (`node build.js`), bring it up to date with the
  commits since its last update and commit it with the Build. A version bump
  (`node build.js <version>`) turns it into that version's section, and refuses
  to bump the version without it. Before that, `scripts/changelog-draft.mjs`
  sends it as a draft to a private channel for review; moving it to the public
  channels is the user's, never a session's. The shape, the style and the steps
  are in the `changelog` skill (`.claude/skills/changelog/SKILL.md`).
- `public/changelogs/` is generated from these files; never edit it by hand.

## Running Tests

```bash
pnpm test                  # all tests
pnpm test src/tests/foo    # specific test file
```

Vitest config: `threads: false`, `globals: true`, jsdom environment, setup in `src/tests/setup.ts`.

Browser suites (Playwright):

```bash
pnpm test:popups   # every sandbox story opens and becomes visible, composer popups (~50 s)
pnpm test:popups:full  # the same in Firefox and WebKit too (~3 min)
pnpm test:editor:e2e  # the composer in its fixture page: cursor, clipboard, uploads, rich blocks (~40 s)
pnpm test:editor:e2e:full  # the same in Firefox and WebKit too (~4 min)
pnpm test:a11y     # Axe matrix, keyboard interop, contrast, media editor, stories (~2 min)
pnpm test:a11y:full  # the same, with the story sweep in all four themes (~4 min; always on CI)
pnpm test:focus    # keyboard focus is VISIBLE — sandbox stories + the sign-in screens (~50 s)
pnpm test:focus:app  # the same, for the signed-in client (needs PLAYWRIGHT_BASE_URL of a test-DC preview; refuses any other)
pnpm test:a11y:app   # Axe past the login screen (needs PLAYWRIGHT_BASE_URL)
pnpm test:idle:app   # the profile sidebar goes idle once open, and slides in with its profile filled (needs PLAYWRIGHT_BASE_URL)
pnpm test:peek:app   # holding a photo peeks at it: chat, rich message, shared media (needs PLAYWRIGHT_BASE_URL)
pnpm test:viewer:app # the media viewer: its place and header, a step pressed mid-step, paging right to left, a dead picture URL, a video's stand-in (needs PLAYWRIGHT_BASE_URL)
pnpm test:edit:app   # an edited message changes where it stands: its background goes from its old box to its new one, the old text gives way to the new one (cut by the background as it shrinks), the messages it moves go there without a step, all moved by the compositor and nothing left after; at the reduced level the text only gives way where it stands; a message out of sight just changes; a streamed answer moves the list up a line at a time without a step; in a theme of a gradient the outgoing bubbles at rest are drawn by one piece of it for the chat, on the very pixels their own pieces draw and with no layer for each, one that changes has its own while it does, custom emoji are seen over either, and the bubbles a scroll down to a message coming at the end brings into sight are of the gradient at once; the bubble sandbox walks a message through every state it has — its reactions coming and going (none shown twice), their counts, a reply (a quoting one stretching with its mark, one whose quote comes late), buttons, a forward, media, a photo's caption going and coming and a pin shown changing too — and puts it back (sends to Saved Messages, edits and deletes; needs PLAYWRIGHT_BASE_URL)
pnpm test:react:app  # a reaction picked in a message's menu flies from where it was picked, up over it and down onto its sticker in the message (hidden till it lands), on the very box the sticker is drawn in, moved by the compositor and nothing left after; the reaction plays in its place only as it lands; a pick that takes it off and the reduced level fly nothing (in this tab only: the chat's sendReaction is replaced, nothing reaches Telegram; needs PLAYWRIGHT_BASE_URL)
pnpm test:send:app   # a sent message flies out of the composer and lands on its bubble, on the very pixels it is drawn on, moved by the compositor (nothing of it restyled while it flies) while the list makes room smoothly; its custom emoji fly with it, drawn where they stand; a sticker or a GIF from the panel and the big emoji fly themselves, held still on the frame they were chosen at; nothing flies at the reduced level (sends to Saved Messages and deletes; needs PLAYWRIGHT_BASE_URL)
pnpm test:theme:app  # a chat's theme picker previews a theme instead of the composer, Escape puts it back (needs PLAYWRIGHT_BASE_URL)
pnpm test:calls      # the calls' noise suppressor (RNNoise in its AudioWorklet) and Opus DRED on a call between two peer connections, in Chromium (~60 s)
pnpm test:memory:app # a session played several times: no isolate's heap, DOM or renderer allocator keeps growing, idle lottie heaps go back (needs PLAYWRIGHT_BASE_URL of a --static preview; ~7 min)
pnpm test:hot:app    # every module a signed-in boot loads, run again as a hot update does: no false reload (needs PLAYWRIGHT_BASE_URL)
```

`test:a11y` runs against a plain unauthenticated server, so everything past the
login screen is outside it — the chat list, a conversation, the profile sidebar,
settings. `test:a11y:app` is that half, and it needs an authorized preview for
the same reason `test:focus:app` does.

`test:a11y` runs in parallel and sweeps every popup story with Axe in one theme
(`day`): roles, names and keyboard wiring do not change with the theme, only
colour does. `test:a11y:full` (`A11Y_ALL_THEMES=1`, implied on CI) sweeps all
four — run it after touching colours or theme variables. `A11Y_THEMES=night,tinted`
picks themes, `A11Y_STORIES=a,b` picks stories, `A11Y_WORKERS` / `A11Y_STORY_PARTS`
tune the split, and `--project=chromium` drops the other engines (~70 s).
`test:popups` works the same way: parallel, the story sweep split into parts
(`POPUPS_WORKERS` / `POPUP_STORY_PARTS`), Chromium unless `POPUPS_ALL_ENGINES=1`
(`test:popups:full`, implied on CI); `RTL_STORIES=a,b` (or `wallet/*` for a prefix)
narrows its mirror sweep. So does `test:focus`, on the popup suite's
kind of server (`playwright.focus.config.ts`): a part per worker but one, which
the sign-in sweep takes (`FOCUS_WORKERS` / `FOCUS_STORY_PARTS`,
`FOCUS_STORIES=a,b` picks stories).
`test:editor:e2e` too: parallel (`EDITOR_E2E_WORKERS`), Chromium unless
`EDITOR_E2E_ALL_ENGINES=1` (`test:editor:e2e:full`, implied on CI); and since its
every test opens the fixture by navigating, a Chromium worker keeps one page and
navigates it again for each test (`samePage` in `e2e/workerContext.ts`) — a new
document in a warm renderer, three times faster to open than a new page.
Playwright suites run on `vite.e2e.config.ts` — the dev server without hot
reload, so an edit made while a suite runs no longer reloads the page under it.
Each suite's server listens on a port of its checkout's own (`e2e/ports.ts`), so
the suites of different checkouts and worktrees run side by side.
The sandbox suites (`test:popups`, `test:focus`, `test:a11y`) get the app as a
bundle instead (`vite.popups-e2e.config.ts`: Vite's Full Bundle Mode, built
once as the server starts, ~25 s). Each of their tests opens the sandbox anew,
and served module by module that is ~1800 requests a page — ~25 s each with a
full run's pages at once, against ~7 s bundled. A bundle has no module URLs, so
a test that reaches into the app — a store, `rootScope`, a popup to open, a
harness of `e2e/fixtures` — calls `window.e2eImport('/src/…')` in the page,
never `import('/src/…')`; it gives the app's own instance on either kind of
server. Write the path whole, as a string in the spec: the bundle can import
only the modules some spec under `e2e/` names that way (`vite.e2e.config.ts`
reads them out), and asked for another, `e2eImport` says so.
`TWEB_E2E_BUNDLED=0` serves the modules as they are (no build, the quicker for
one spec); `popupSandboxHotRerun.spec.ts`, which runs every module again by its
URL, always has a server of that kind beside the bundle.

`test:focus` answers a question the others cannot: not whether a control has a
name and a role, but whether a person pressing Tab can *see* where they are. It
photographs each control holding focus and again a moment after focus is
dropped, and a pair of frames that do not differ is a control with no visible
indicator. Reading computed styles instead does not work — a ring can live on a
pseudo-element or a sibling, and an outline on an `opacity: 0` overlay is
painted and invisible. It waits for nothing by the clock: each stop runs the
transitions it set off to their end and waits for the control to hold still.
Findings come with cropped before/after screenshots, so judge them by eye
rather than trusting the heuristic. The signed-in half needs
an authorized preview, and `test:focus:app` one of an account on the test
servers (a master seed with `"isTest": 1`, see `scripts/start-preview.sh`): it
opens every Settings screen and presses their rows, Privacy included, so on any
other page it refuses before it walks anything:

```bash
# test-seed.json: a master seed in tmp/ of an account on the test DCs; focus-test: an id no other account's preview had
TWEB_MASTER_SEED=test-seed.json bash scripts/start-preview.sh --detach --id focus-test    # prints the URL, say http://localhost:9005
PLAYWRIGHT_BASE_URL=http://localhost:9005 pnpm test:focus:app    # the URL it printed
bash scripts/start-preview.sh --detach    # prints the URL, say http://localhost:9001
PLAYWRIGHT_BASE_URL=http://localhost:9001 pnpm test:a11y:app
```
