# Contributing Content AI layouts and themes

## Authoring

Use the existing two-column Content AI Search block table. For example:

| Key | Value |
| --- | --- |
| Layout | answer-first |
| Theme | clean |
| Results Layout | list |
| Placeholder | Ask a question… |
| Disclaimer Text | Verify information with the sources. |

`default` layout preserves Search Results / AI Mode tabs. `answer-first` displays the AI answer
above results, with sources disclosure/count and a Copy answer action. `Results Layout` remains
cards/list, not overall structure. `default` theme retains site typography and existing link/background
variables; `clean` uses neutral surfaces and system typography. Both initial themes support both layouts.

Omitted, malformed, or unavailable option IDs resolve safely to registered defaults. A theme that is
incompatible with the effective layout uses that layout's declared default, ultimately the baseline
`default` theme. A missing theme setting selects the baseline `default` theme. Option IDs are stable,
trimmed, lowercase kebab-case strings, not module paths or remote URLs.

Existing service/source, placeholder, AI enablement, retry visibility, disclaimer, size, ID, and
cards/list settings remain supported. Omitting `base-url` deliberately retains the bundled
`mock-results.json` / `mock-answer.json` fallback. A configured failing service shows an error instead.
The new playground scenarios require explicit local playground activation and cannot be enabled by
adding query parameters to an ordinary production page.

## Choose the right extension

- **Layout:** changes DOM composition and presentation-local interaction patterns.
- **Theme:** changes visual tokens and scoped styling; never search behavior or the host page.
- **Integration:** handles service contracts and site-specific metadata; does not choose layouts.

The answer-first design is inspired by Tech Council, not a port of its API adapter, recording filters,
homepage launcher, URL-query startup, or global page styling. Those are outside this release.
There is no word-by-word answer animation in the default design.

## Folder and registration checklist

1. Add `blocks/content-ai-search/layouts/<id>/` containing `index.js`, `layout.css`, `metadata.json`,
   `README.md`, and a synthetic `preview.png`; or `themes/<id>/` with `theme.css` and the same metadata/docs/preview files.
2. Add an explicit entry in the corresponding `layouts/registry.js` or `themes/registry.js` array.
   Entries contain `id`, absolute `metadataUrl` and `cssUrl` created with `new URL(..., import.meta.url)`.
   Layout entries also contain a literal import function such as `load: () => import('./my-layout/index.js')`.
   Never construct import paths from author-supplied values, scan directories, or load remote plugins.
3. Keep IDs unique and identical to metadata IDs. Include `displayName`, `description`, `maintainer`,
   `contractVersion: 1`, and `preview: 'preview.png'`. Layouts additionally declare `defaultTheme`;
   themes declare `supportedLayouts: '*'` or an explicit array of registered layout IDs.
4. Every layout must support the baseline `default` theme. Its declared default theme must exist and
   support that layout. Keep both metadata and CSS genuinely compatible when using `'*'`.
5. Add behavior and compatibility tests, capture the preview with synthetic data, and document any
   layout-local interaction differences. No credentials, real customer answers, or private screenshots.

There is no production build step. Only selected/fallback metadata, layout modules, and styles load at
runtime. All committed files may otherwise be served by EDS: `.hlxignore` excludes development tests,
the playground, configuration, and human documentation; keep runtime metadata/JS/CSS/PNG and both
legacy mock JSON files available.

## Layout contract (version 1)

Export the named synchronous function `mount(context)`, returning `{ update(state), destroy() }`.
The context contains:

| Field | Contract |
| --- | --- |
| `root` | This instance's block element; own only its descendants and explicitly cleaned-up attributes |
| `config` | Normalized authoring configuration (IDs, presentation, service/source settings, size, AI/retry flags, labels/disclaimer) |
| `state` | Initial immutable state snapshot |
| `actions` | Shared actions described below; never make layout-owned API requests |
| `signal` | Mount-attempt AbortSignal; pass it to event listeners |
| `onCleanup(fn)` | Register cleanup immediately after acquiring resources, including resources created before mount can return |

The runtime calls `update` from one controller subscription. Do not subscribe independently. Shared
actions are fenced until mounting and the initial update succeed; abandoned/destroyed mount contexts
cannot dispatch actions later. Hosts that want an initial query must submit it after awaiting
`mountSearchBlock`, not from a layout's initializer. Preserve
input drafts/selection/focus, active tab, and source disclosure on unrelated updates. Update keyed result
DOM rather than replacing focused controls. `destroy` and registered callbacks must be safe to run
during initialization failure as well as normal teardown. An initial mount failure gets one default-layout
fallback; later update failures dispose the presentation and show an accessible unavailable message.

The state shape is `{ query, resultsLayout, results, answer, capabilities }`:

- `results`: `{ status, items, hasMore, isLoadingMore, error, loadMoreError }`.
- `answer`: `{ status, text, sources, error }`.
- Status values: `idle`, `loading`, `success`, `empty`, `error`. Search and answer settle independently.
- `capabilities`: `{ ai, retryAnswer }`.
- Result: `{ key, title, url, description, image, score, metadata }`; Source: `{ key, title, url }`.
  Optional fields may be empty; treat all content as untrusted. Do not mutate snapshots.

Actions: `search(query)`, `retryResults()`, `retryAnswer()`, and `loadMore()` return promises and represent
operational errors in state. `clear()` and `setResultsLayout('card'|'list')` are synchronous.
Presentation changes must not refetch. Clear/new search/destroy invalidates old asynchronous work.

Optional helpers in `ui/` provide safe answer/results/source rendering, search controls, and a results
panel. They are not mandatory fixed slots. Custom DOM must retain meaningful labels, keyboard behavior,
headings/region relationships, focus indicators, hidden states, attribution, and authored disclaimer.
Announce loading/completion without repeatedly announcing answer text. Never render raw answer HTML.
Shared helpers support paragraphs, unordered lists, bold, and links through DOM nodes rather than HTML
injection. Validate URLs; make executable/credential-bearing URLs inert; protect new-tab links.

## Theme contract (version 1)

Scope layout rules under `.content-ai-search[data-cai-layout='<id>']` and theme rules under
`.content-ai-search[data-cai-theme='<id>']`. Do not style `body`, page headings outside the block, or
another instance. Keep the shared hidden/focus invariants intact. Layout structure consumes tokens;
themes supply visual values. Block CSS loads in base → layout → theme order, with actual load readiness
shared across instances. Failed assets do not count as successfully cached styles.

| Token | Meaning / default theme behavior |
| --- | --- |
| `--cai-font-family` | Site body font, fallback sans-serif |
| `--cai-font-size` | Site body size, fallback 1rem |
| `--cai-text` | Site text color, fallback #222 |
| `--cai-muted` | Secondary text, #666 |
| `--cai-background` | Answer surface from site background, fallback #f4f2ef |
| `--cai-surface` | Card/control surface, #fff |
| `--cai-accent` | Site link color, fallback #5b2be0 |
| `--cai-border` | Subtle border, #e2e0dc |
| `--cai-radius` | Card corner radius, 10px |
| `--cai-space` | Base spacing unit, 1em |
| `--cai-focus-color` | Site link color, fallback #1473e6 |
| `--cai-input-border` | Site dark color, fallback #ccc |
| `--cai-error` | Error text, #a33532 |

A consuming site may intentionally map its brand variables to these tokens. Existing consumers do not
need a new mapping to keep the default design. Check contrast and focus visibility for every supported
combination. Custom themes that only work with specific layouts must declare that restriction.

## Local playground, tests, and lifecycle

Run `npm ci`, `npx playwright install chromium`, `npm run lint`, and `npm run test:browser`.
To run one suite, use `npm run test:browser -- test/themes.spec.mjs`. CI runs the complete credential-free
suite for pushes and pull requests; no environment variable may silently skip required coverage.

Run `node test/server.mjs`, then open http://127.0.0.1:4173/tools/content-ai-playground/ . The page lets
you select layout/theme/cards-list/scenario and share those selections in its URL. Only compatible themes
are offered. Scenarios cover initial/loading/success/empty/error/retry/pagination/long/missing-metadata/
AI-disabled/two-instance cases. Loading completes after a bounded simulated delay; select it again to
reinspect. Resize the browser for mobile inspection. Stop the manual server before Playwright starts.

The EDS default decorator awaits initialization. For client-side navigation or manual remounting,
import `destroySearchBlock` from `blocks/content-ai-search/core/runtime.js` and call it before removing
the block. Programmatic consumers can use `mountSearchBlock(block)` and retain its returned `destroy`
handle. Adapter/registry injection is a trusted programmatic interface used by the local playground,
not an authored configuration or public URL parameter.

## PR and adoption

Include synthetic preview images, test results, supported combinations, and a real existing-content
branch preview link matching `{branch}--content-ai-search-block--apoorv-r98.aem.page/{path}`. Verify it
after the user authorizes pushing the branch. A local playground URL is not a published EDS preview.
Do not publish content, migrate Tech Council, merge, or deploy as part of a design contribution without
separate authorization. Merging this repository's main branch ships code; content publication is separate.
