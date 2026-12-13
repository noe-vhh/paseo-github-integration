# Changelog

Notable changes to this plugin.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the version numbers
follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The Paseo registry pins one tag
at a time and is updated by hand for each release, so it can trail the newest version here;
`paseo plugin add git:…` follows a branch unless you pin `--ref <tag>`. Either way a version is a tag
to pin and a line to read before you move.

## [Unreleased]

## [1.3.0] — 2026-12-13

### Changed
- A bare word in the board's search box now also matches the author and the labels, as the
  Projects search already did. `@name`, `/repo` and `#123` stay narrow, and `#` stays exact.
- The listing text now lives in `OVERVIEW.md`, so the registry shows what this repository says.
- README leads with `paseo plugin add noe-vhh/github-integration` and explains the refusal a user
  of the earlier `alysnnix/github-integration` sees, since both use one plugin id.

### Internal
- GitHub's GraphQL answers are read through one helper instead of a cast at each of six call
  sites; a reply that is not JSON now says so.
- One term matcher serves the board and Projects search boxes; one dropdown serves the repository
  and owner filters; the board's filter state passes as groups instead of about 25 loose names.
- `shared/board.ts` is split into `board`, `launch` and `item`, and the `project-*` modules sit
  with the Projects UI in `client/projects/`.
- Every GitHub Action in the workflows is pinned to a commit, and Dependabot keeps them current.

## [1.2.1] — 2026-12-13

### Changed

- **The release tarball no longer includes the test files.** It carried 35 of them, and nothing the
  plugin runs imports them.

### Fixed

- **The README's install command did not work.** `paseo plugin add owner/repo` is read as a registry
  id and is refused; the form that installs from GitHub is `git:owner/repo`.
- **The README said the plugin never handles a token.** The image proxy reads it with
  `gh auth token` and sends it to two GitHub hosts; the README now says so.

## [1.2.0] — 2026-12-13

### Security

- **The GitHub token is sent to fewer hosts.** The image proxy attached it to every
  `*.githubusercontent.com` hop, though the code's own comment said it never did. It now goes only
  to `github.com/user-attachments/` and `raw.githubusercontent.com`, the two that answer 404 without
  it. Signed and public hosts (`private-user-images`, `user-images`, `camo`) and anything that is
  not GitHub are fetched without it. If a private-repository image stops loading, this is the
  place to look.

### Fixed

- **A `#143` search on the board is exact.** It also matched issue 1430; the Projects search already
  matched exactly. A bare `143` still matches inside a longer number, like any plain word.
- **A save that threw stopped all later saves.** The Projects tab's write queue now treats a throwing
  save as a dropped write and carries on, instead of skipping every write for the rest of the session.
- **The cache files no longer grow forever.** An entry older than the longest TTL its cache has been
  asked for can never be served again and is dropped on the next write.
- **The image cache is bounded by size, and evicts the least recently used image.** It held up to
  about 130 MiB and evicted in insertion order.

### Changed

- **The app UI now comes from `@getpaseo/plugin/client/ui`.** The SDK deprecated the
  `client/react-native` entry this plugin imported in 20 files and removes it after 2027-04-20. Only
  the import path changes; the components are the same.
- **The manifest now requires Paseo 0.21.2 or newer** (it said 0.8.0), the version this plugin is
  built and tested against, so an older host is refused at install instead of failing at run time.
- The licence names this repository's maintainer next to the original author, and the README credits
  all three authors in order.

## [1.1.0] — 2026-12-13

### Changed

- **The Paseo SDK moves from 0.8.0-beta.1 to 0.21.2.** `@getpaseo/plugin`, `@getpaseo/client` and
  `@getpaseo/protocol` move together (the plugin peer-depends on the exact versions of the other two),
  and `zod` is pinned to 4.6.7 for the same reason. Typecheck, lint and tests pass, and the plugin was
  checked by hand on a Paseo 0.21.2 host. Older Paseo versions are no longer tested.
- **Projects no longer assume a field called Status.** Built-in fields are read by their type, so a
  renamed Milestone field still works.
- The project cache file is now `project-v4.json`, because the answer's shape changed (items carry
  their fields and a comment count, and the Status columns are gone). The older `project.json`,
  `project-v2.json` and `project-v3.json` are no longer read and can be deleted.

### Fixed

- **A pull request merged on the board now shows as merged in Projects.** The merge patched only the
  board's cache, so a project row kept its open glyph until Refresh or five minutes. It now patches
  the client's cached projects and the daemon's `project-v4` entries, so a refetch does not read the
  old state back.
- **A project with more than 100 items lost the rest.** `board.project` asked for `items(first: 100)`
  once and never followed `endCursor`, so a larger project showed its first hundred cards and said
  nothing. It now pages through every item, up to 1000. A later page that fails is retried once, and
  if it fails again the reason is written to the plugin log, not swallowed.

### Added

- **How many items each list fetches is a setting.** Settings → Plugins → GitHub board has an "Items
  per list" box, from 1 to 100 (it was fixed at 30; GitHub's search and the checks query both stop at
  100). The board shows the most recently updated items, so a bigger number reaches further back at the
  cost of a heavier refresh. Changing it refetches the board, and a label edit or merge patches the
  board on screen: the client's board query key now includes the limit.
- **Reorder a project's view tabs.** Drag a tab to a new place; or use the Reorder menu, which moves
  the selected tab one place left or right and puts GitHub's order back (what a phone or a keyboard
  uses); each tab also offers Move left / Move right as screen-reader actions. The order is the
  plugin's own, kept per project and never written to GitHub; a view added on GitHub since joins at the
  end, and a deleted one drops out.
- **The Projects tab reopens where you left it.** Switch to another tab or workspace and back, and it
  opens the project you were on, on the view you were on, instead of the list. Back to the list forgets
  the project (but not which view each project was last on). The 50 most recently opened projects are
  remembered. This lives in its own settings document, `projects`.
- **Group and sort the open view for now.** Two menus beside the search box, Group (Swimlanes on a
  board) and Sort, choose from the project's own fields, with an ascending/descending toggle and a
  Reset. A changed control is outlined so it is clear it no longer matches the saved view. It only
  changes what the plugin shows: it is kept per tab while the project is open, dropped when it is
  closed, and nothing is saved or written to GitHub. A board's columns stay its own.
- **Load more for a project cut short.** A project past 1000 items shows "Showing N of M items" with a
  "Load 1000 more" button, up to 5000 (the ceiling keeps one project from being a minute of work). The
  items already shown stay while the bigger load runs. A load that the GitHub budget cannot take is
  refused up front, naming the points it needs and when the budget resets, instead of failing halfway.
- **A search box over a project's list.** It narrows the open view as you type: a plain word matches
  the title, number, labels, people (author and assignees), milestone or repository; `/repo`, `#123`
  and `@person` narrow to one of those (`#143` is issue 143, not 1430). Matching ignores case and
  separators, the tab counts follow the search, and it works in the list, the kanban and the phone
  layout. It is not saved.
- **Pressing a project item opens it in the detail panel**, the one the board's cards open: the body,
  the comments (with their real count), Send to chat and Open on GitHub, with the open row or card
  outlined. It is read-only: Approve and Merge are not offered from Projects, and a draft note, which
  has no page, stays inert. An item with nothing for the panel to show still opens on GitHub.
- **A project's saved views as tabs.** Each tab runs the view's own filter through GitHub
  (`items(query:)`), so it matches github.com exactly and the plugin parses no filter syntax. A tab
  shows its filter text and an item count; a filter GitHub could not run shows every item with a
  note, and a roadmap view is shown as a list with a link to it on GitHub.
- **Board views as a kanban.** The view's column field gives the columns (every option of a single
  select, empty ones included, as GitHub draws them), cards follow the view's sort, and the view's row
  field gives collapsible swimlanes. A card shows the issue number, the title and the view's other
  fields. A cell shows 20 cards and a Show more button. On a phone it is one column at a time behind
  chips. It is read-only: no dragging or editing.
- **Each view's own grouping and sort.** A tab groups and sorts as its saved view does, from the
  project's own fields: a single select in option order, a milestone by due date then title, a
  parent issue, an assignee, a date, a number. Groups fold, and the "No <field>" group is shown. On a
  wide window the view's visible fields (labels, milestone, status, sub-issue progress…) are columns
  on each row; on a compact one the row stays a title with a few label chips. Long lists are
  virtualised, so a thousand items scroll like a short list.
- **Refresh on a project's board**, and a client cache for it: reopening a project within five
  minutes renders at once instead of fetching again, the same as the main board.
- **A notice when a project is cut short**: "Showing N of M items", for a project past the 1000-item
  cap or one whose later pages failed. A partial result is never cached.

## [1.0.1] — 2026-09-12

### Changed

- Screenshots moved to `images/`, which is where plugin directories look for them, and the README
  gained a **Limitations** section: what the plugin needs (`gh` authenticated on the daemon, the
  `read:project` scope for Projects), what it deliberately does not do (load images hosted outside
  GitHub, search closed work), and where GitHub's own search caps apply.

## [1.0.0] — 2026-09-12

First release of this repository, and the first under the id `github-integration`. The versions
below it were released as `github-board`, one folder of the fork this started from; their entries
are kept because the code they describe is still here.

### Changed

- **The plugin is now its own repository, and its id is `github-integration`.** It used to be one
  folder of a fork carrying two other people's plugins, one of which only ran on macOS. The
  repository root is now the plugin root, so `paseo plugin add alysnnix/paseo-github-integration`
  needs no path suffix. Your saved login and launch defaults are read from the old
  `plugins/github-board/settings.json` when the new path has none, so the rename costs you nothing;
  the filters, watched owners and prompt templates live in Paseo's own settings store and were
  never affected. A Nix install must point at the new attribute and the new config key.
- **The two files that were the whole plugin are now feature modules.** `client/board.tsx` (5146
  lines) and `server/board.ts` (2410) became `client/{board,detail,launch,projects,settings,theme,
  lib}` and `server/{github,board,items,projects,cache}`, with nothing over 400 lines. Nothing a
  user sees changed.
- **One cache instead of nine.** The five module globals on the daemon and the four in the app are
  gone. The daemon has a single cache with a TTL per entry, single-flight so two clients asking at
  once cost one sweep, and persistence to disk so a plugin reload or a daemon restart no longer
  re-sweeps GitHub from scratch. The app uses the query cache Paseo already owns. Both mattered for
  the same reason: the surface unmounts on every workspace switch, and the old design spent GitHub
  rate limit re-answering questions it had just answered.
- **The GraphQL budget is now watched.** Every query asks GitHub what it cost and what is left, the
  cost is logged, and a sweep is refused with the reset time when the remaining budget falls below
  a floor, instead of failing with GitHub's own error at the worst moment.

### Security

An audit was run against this code before the repository was published; every finding below is
fixed here rather than shipped.

- **The GitHub token no longer touches the disk.** Memoising `gh auth token` in the persistent
  cache wrote the credential to `~/.local/state/paseo-github-integration/cache/github-token.json`
  at mode 0644, where `gh` itself keeps the same token at 0600. It is now held in memory for the
  life of the process and nowhere else.
- **Cache files are private.** Everything the daemon caches — the titles, bodies and comment
  threads of private issues and pull requests, and the absolute path of every project on the
  machine — was written world-readable. Files are now created 0600 inside a 0700 directory, and a
  file an older build left at 0644 is hardened on the first write.
- **The image proxy is pinned to attachments.** The allowlist bound the host but not the path, so
  a comment author could choose which `github.com` URL the daemon fetched with the user's token
  attached. `github.com` is now accepted only under `/user-attachments/`, and redirects are
  followed manually with the host re-checked before the credential travels another hop.
- **A comment can no longer crash the board.** The Markdown and HTML renderers recursed once per
  nesting level with no cap, so a body of 65,000 `>` characters — which anyone able to comment on
  a watched issue could write — overflowed the stack during render, with no error boundary to
  contain it. Nesting is capped at 20 levels and the remainder renders as plain text. Two regexes
  that backtracked quadratically on hostile input were rewritten to scan linearly.
- **Images hosted outside GitHub are no longer loaded automatically.** They reported the reader's
  IP address and user agent to whatever host the comment author picked, which is the exact reason
  GitHub proxies them through Camo. They render as a link you choose to open.
- **The watched-owner list is bounded** and each entry must look like a GitHub login, which also
  closes the search-qualifier smuggling that an arbitrary string allowed.

### Internal

- Tests (vitest) over the logic that is pure: search parsing, the orderings, prompt templates, the
  relation merge, and the cache. CI runs typecheck, lint, tests and the Nix build.
- The project's own rules are enforced by zero-dependency scripts rather than a linter plugin tree:
  lowercase kebab-case filenames, 400 code lines per file, no duplicated function bodies, the SDK
  import boundaries, and version agreement across `package.json`, `nix/plugin.nix` and this file.
- Releases are cut from a signed tag, with notes taken verbatim from this file, a `SHA256SUMS`
  beside the tarball, and GitHub build provenance to verify with `gh attestation verify`.

### Added

- **Approve and merge a pull request from its panel.** Until now every write the board
  offered was a label: a pull request you had already read here still had to be finished on
  GitHub. **Approve** submits an approving review, and reads **Approved** once your own
  latest review is one, or **Your pull request** on your own work, which GitHub refuses to
  let you approve. **Merge** opens the repository's allowed methods, one button each, and
  the press that picks is the press that merges, because there is nothing to confirm twice.
  A button nobody can press names its blocker instead: **Draft**, **Conflicts**, **No merge
  access**, or **Checking...** while GitHub computes the test merge. A merged pull request
  leaves the board with the merge, since the columns are a `state:open` search, and the open
  panel stays behind reading **Merged**.

- **The board now sweeps every pull request and issue you are attached to, not only the ones
  you wrote.** It searches review requests, mentions, assignments and authorship, and unions
  the results, so a pull request waiting on your review is on the board even though someone
  else opened it. Each card carries every relationship it matched, and a row of chips filters
  by one: **Needs my review**, **Mentions me**, **Assigned to me**, **Mine**, and **Other**,
  each with the count it would leave. The chips are scoped to what the list can mean, so
  **Needs my review** is offered on pull requests and nowhere else, and a choice the current
  list cannot honour falls back to **All** without being forgotten.
- **Watched owners.** Settings takes a list of users and organisations, and the board sweeps
  each one whole rather than waiting for something to name you. That is how a team's open work
  shows up on a board of your own.
- **One list at a time, with a switcher.** **Pull requests**, **Issues**, **Discussions** and
  **Projects** replace the four side-by-side columns, which never fit a narrow window. Drafts
  and open pull requests are one chronological list.
- **Projects.** The new tab lists the Projects v2 boards the login and the watched owners own,
  and opens one grouped by its Status column. Projects need a scope `gh auth login` does not
  grant, so a token without it gets the command to run and a button to copy it rather than an
  error.
- **Owner and repository filters, and a search box that reads sigils.** Both pickers filter
  their own list, so a long list of repositories is typed at rather than scrolled. In the
  search box a plain word still matches a title, a repository or a number, and three sigils
  narrow it: `/name` searches repositories, `#123` searches numbers, and `@login` searches
  authors. Words are combined, so `@dependabot /trunk` is "opened by dependabot, in a trunk
  repository". Separators are ignored on both sides, which is what was breaking before:
  `checkout frontend` and `octo-org/` both find `octo-org/checkout-frontend`, where a
  literal match found nothing unless the hyphens were typed exactly.
- **Three orderings, beside the filters.** The list was always newest-updated first, which a
  comment is enough to disturb. **Recently created** orders by the date the issue or pull
  request was opened, and **Last commit** by the head commit's date, which is the one that
  answers "what has actually moved". Each card's date follows the ordering — *opened*,
  *committed*, *updated* — so the order a list is in is readable from the rows themselves,
  and a pull request GitHub reports no commit for falls back to its update date and sorts
  last instead of to the top. **Last commit** is offered on pull requests only, since nothing
  else has commits, and the choice is remembered between sessions.

## [0.5.0] — 2026-09-08

### Added

- **An agent you start from a card now opens with the issue or pull request at the top of its
  conversation** — the repository and number, the title, who opened it, and its labels, as a card
  you can click to open the original on GitHub. Before this, the only trace of where the work came
  from was whatever your prompt template happened to mention, so a template that did not name the
  issue left the conversation with no way back to it. The card is saved with the conversation, so
  it is still there tomorrow, on your other devices, and after a restart. Agents you started before
  this release are unchanged.

## [0.4.0] — 2026-09-08

### Changed

- **Now requires Paseo 0.8.0 or newer**, on the computer running the daemon *and* on whatever you
  are looking at the board on. Paseo 0.8 changed how plugins are built, and this is the version
  that follows it. On an older Paseo the board reports itself as incompatible rather than half
  working.
- **Your prompt templates, your repository filter and the width of the detail panel are now kept by
  Paseo itself.** They were already saved; what is new is that a change on one device shows up on
  your others without a reload, and that the board no longer has to fetch them before it can draw.
  Your existing settings move across automatically the first time you open the board — you should
  not have to set anything up again. If you had already changed something on this version before
  the move happened, what you changed is kept.
- **The prompt and login settings also live under Settings → Plugins → GitHub board**, alongside
  everything else you configure in Paseo. The gear button on the board still opens the same
  editor; this is a second way in, not a replacement, and both show the same values.
- **The send dialog is now a proper sheet on a phone and a proper dialog on a desktop**, and the
  keyboard raises the message field instead of covering it. That last part never worked on Android
  before.
  - Tapping outside the dialog now closes it — but only if you have not edited the message. If you
    have, it stays put and points you at **Cancel**, so a stray tap cannot lose what you wrote.
- **Confirmations appear as brief messages rather than boxes you have to dismiss.** Creating a
  workspace no longer pops up a dialog while it is taking you to the new agent. Errors that need
  your attention — a board that would not load — still stay on screen.

### Removed

- **The fallback that opened a new chat by reloading the app.** Every Paseo that can run this
  version can be asked to navigate directly, so the reload is gone.

## [0.3.1] — 2026-09-03

### Fixed

- **Descriptions written in HTML now read the way they do on GitHub.** Dependabot's pull requests
  were the worst case: the panel showed the release notes as a wall of angle brackets. They now
  show as collapsible sections, closed by default like on GitHub, with the quoted changelog,
  headings, bullet lists, links and code inside them. The same goes for HTML anyone else pastes
  into a description or comment — line breaks, bold, links, images, quotes and tables.

## [0.3.0] — 2026-09-02

### Changed

- **Clicking a card opens it in a panel beside the board instead of in your browser.** The panel
  shows the title, who opened it, how many comments it has, its labels, whether it is still open
  or has since been closed or merged, who it is assigned to, and the full description, formatted
  the way GitHub shows it. A pull request also shows which branch it comes from and which it
  targets. **Open on GitHub** is in the panel next to **Send to chat**, so the browser is still one
  click away. The rest of the board dims and blurs while the panel is open; click it, or the
  close button, to go back.
- **The header buttons are icons now.** Refresh is an arrow, the prompt settings are a gear.

### Added

- **Load comments** at the bottom of the panel shows the conversation: the comments on an issue or
  pull request, or a discussion's comments with replies indented under them. The first 50 are
  shown, and the panel says if there are more.
- **Screenshots and other images** pasted into a description or a comment are shown in the panel,
  including on private repositories. Side-by-side image tables show as tables. Click an image to
  open the original.
- **The panel can be made wider or narrower** by dragging its left edge. The width you choose is
  kept, even after a restart, and scales with the window.
- **A refresh button in the panel** reloads the description and comments if they were edited on
  GitHub since you opened them.

## [0.2.0] — 2026-08-31

### Changed

- **Send to chat opens the new agent through the host, not a hand-built URL.** Paseo 0.7.0-beta.3
  ([getpaseo/paseo#3901](https://github.com/getpaseo/paseo/pull/3901)) gives plugin surfaces a
  `navigation` prop, so the board asks the app to open the agent instead of constructing the app's
  private route and forcing the client onto it. On web and the desktop renderer this removes a
  `history.pushState`, a synthesized `popstate`, a 600 ms settle timer and the full page reload that
  fired whenever the router ignored the push — the agent's tab now opens directly, keeping client
  state.
- `@getpaseo/plugin` and `@getpaseo/client` move to 0.7.0 together, as the former peer-depends on
  the exact version of the latter. The contracts are byte-identical to 0.7.0-beta.3, where the
  navigation prop landed, so 0.7.0-beta.3 remains the honest floor for it.

### Compatibility

- **The old route is still live, and the gate is the app's version rather than the daemon's.** The
  `navigation` prop is supplied client-side, so whether the board gets it depends on the app
  rendering the surface, and one daemon serves several. Measured against a single 0.7.0-beta.3
  daemon on 2026-08-31: desktop navigated through the new API while the phone, whose app ships on
  its own cadence, received no prop and took the deep link. Both paths reach the same screen, so
  there is nothing to configure — but do not read the fallback as dead code.
- Nothing else changes for hosts older than 0.7.0-beta.3, and the plugin's floor is still Paseo
  0.5.2 for `paseo.projects.list()`.

## [0.1.0]

Everything before the versions above: the board itself. Issues, pull requests and discussions in
four columns; issues folded into the pull requests that close them; CI status on open pull requests;
right-click label editing; per-column prompt templates; repository filtering; the two-layer cache in
front of `gh`; the phone and tablet layout; and **Send to chat**, which creates the workspace,
starts the agent and sends the first message. See the git history for how each arrived.
