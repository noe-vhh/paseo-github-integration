# paseo-github-integration

GitHub inside [Paseo](https://paseo.sh): the issues and pull requests you are attached to, the ones
waiting on your review, your Projects boards, and the review actions that finish a pull request —
without leaving the app, and with one click to hand any of them to a coding agent.

![The GitHub surface: the Pull requests / Issues / Discussions / Projects switcher, the relation
chips with their counts, the owner and repository pickers, the search box, and the list of pull
requests.](images/board.png)

## What it does

**Sweeps everything you are attached to, not just what you wrote.** The server runs one GitHub
search per relationship — review requested, mentioned, assigned, authored — plus one per watched
owner, and unions the results. A pull request someone else opened and asked you to review is on the
board; so is everything open under an organisation you watch.

**Filters it back down on the client.** Each card carries every relationship it matched, so the
chips (`Needs my review`, `Mentions me`, `Assigned to me`, `Mine`, `Other`) narrow the list with no
new request. Owner and repository pickers narrow it further, and both filter their own list, so a
long list of repositories is typed at rather than scrolled.

**Search with sigils.** A plain word matches a title, a repository or a number. `/name` restricts to
repositories, `#123` to numbers, `@login` to authors, and several terms are ANDed: `@dependabot
/trunk` is "opened by dependabot, in a trunk repository". Separators are ignored on both sides, so
`checkout frontend` finds `owner/checkout-frontend`.

**Three orderings.** Recently updated, recently created, and last commit — the last one being the
date that answers "what has actually moved". Each card reports the date the list is sorted on.

**Read and act without leaving.** Opening a card shows the body, the comments and the checks
rendered from Markdown, with images proxied through the daemon. From there: approve, merge with any
method the repository allows, edit labels, open on GitHub — or **send to chat**, which starts a
Paseo agent with a prompt template of your choosing, in a workspace of your choosing, with the
issue or pull request pinned to the top of the conversation.

![One pull request open in the detail panel: title, author, branches, checks, the Approve, Merge,
Send to chat and Open on GitHub actions, and the rendered body.](images/detail-panel.png)

**Projects.** The Projects v2 boards you and your watched owners own. A project opens on its saved
views as tabs, each filtered by GitHub as on github.com, and grouped, sorted and shown with the
fields the view is saved with. Pressing an item opens it in the detail panel, as a card on the board
does, and a search box narrows the open view. Group and Sort menus change how the open view is shown
for now, without touching the saved view on GitHub. The tab reopens on the project and view you left, and the view tabs can be reordered (the order is
the plugin's own and never changes GitHub). Projects need a scope `gh auth login` does not grant, so a token without it gets the
command to run and a button to copy it, rather than an error.

## Install

Needs the Paseo version declared in [`paseo-plugin.json`](paseo-plugin.json) or newer, on the daemon *and* on the app (Paseo checks it when you install), plus the
[`gh` CLI](https://cli.github.com/) authenticated on the daemon machine. Queries run through `gh`,
which holds the credentials.

```bash
paseo plugin add noe-vhh/github-integration
```

That installs the release listed in the [Paseo registry](https://github.com/getpaseo/plugins). The
registry pins one tag at a time and is updated by hand, so it can trail the newest release by a
little. To follow the default branch instead, or to pick a tag yourself:

```bash
paseo plugin add git:noe-vhh/paseo-github-integration            # default branch
paseo plugin add git:noe-vhh/paseo-github-integration --ref <tag>  # a release, see the releases page
```

The tags are on the [releases page](https://github.com/noe-vhh/paseo-github-integration/releases).
A bare `noe-vhh/paseo-github-integration` does not work: Paseo reads it as a registry id.

If you already have the earlier `alysnnix/github-integration` installed, Paseo refuses the second
install with `Plugin ID "github-integration" is already configured`, because both use that id.
Remove the old one first (`paseo plugin remove github-integration`), or give this one another id
with `--id`.

Then enable plugins on the daemon (Settings → Plugins) if they are not already on, and open
**GitHub** in the sidebar.

For Projects:

```bash
gh auth refresh -h github.com -s read:project
```

### With Nix

The flake packages the plugin as a source-only derivation, which pairs with a `directory` plugin
source so the installed version is pinned by your lock file rather than a branch that moves:

```nix
inputs.paseo-github.url = "github:noe-vhh/paseo-github-integration";
# services.paseo.settings.plugins.github-integration = {
#   source = "directory";
#   path = "${pkgs.paseo-github-integration}";
#   enabled = true;
# };
```

## Limitations

- **The `gh` CLI does the talking.** Every query is a `gh api graphql` subprocess on the daemon
  machine, so `gh` has to be installed and authenticated there. The plugin cannot log you in. The one
  place it touches your token is image loading: to show an image from a private repository, the
  daemon reads the token with `gh auth token`, keeps it in memory for a few minutes (never on disk),
  and sends it only to `github.com/user-attachments` and `raw.githubusercontent.com`.
- **Projects needs a scope `gh auth login` does not grant.** Without `read:project` the Projects
  tab shows the command to run instead of your boards.
- **Saved views are reproduced read-only.** A view's filter, grouping, sort, visible fields and its
  table or board layout are; a roadmap is shown as a list. Nothing can be dragged or edited, a
  board's option colours and per-view hidden columns are not shown, and a column field other than a
  single select shows only the values that have items. Grouping by labels, reviewers or progress is
  not reproduced. A view with more matches than were loaded shows the ones that were.
- **Projects are read-only.** An item opened from Projects has no Approve or Merge (do those from
  the board or on GitHub), and a draft note has no page to open.
- **A project board loads up to 1000 items, then asks.** It pages through them 100 at a time; past
  that, or if a later page fails, it says "Showing N of M items" and offers "Load 1000 more", up to
  5000 (about 5 GitHub points per 100 items). Open on GitHub has anything beyond that.
- **The board is a `state:open` search.** Closed issues and merged pull requests leave it; there is
  no archive view, and nothing here searches history.
- **GitHub search backs the sweep**, so its rules apply: results are capped per query (30 by default,
  up to 100 under Settings → Plugins → GitHub board), and a
  watched owner with thousands of open items shows the most recently updated slice rather than all
  of them.
- **One GitHub account at a time**, the one `gh` is authenticated as. There is no account switcher.
- **Images hosted outside GitHub are not loaded**, deliberately: they would report your IP address
  to whoever wrote the comment. They render as a link you can open yourself.

## Trust

Plugin code is **trusted and unsandboxed**: the server half runs beside the daemon with your files,
processes and credentials, including whatever `gh` is logged in as, and the client half runs inside
the Paseo app. That is true of every Paseo plugin, this one included. Read the code before you
install it.

Releases are verifiable: every release tag is signed, the published tarball ships with
`SHA256SUMS`, and the artifact carries GitHub build provenance.

```bash
git verify-tag vX.Y.Z
sha256sum -c SHA256SUMS
gh attestation verify paseo-github-integration-X.Y.Z.tar.gz --repo noe-vhh/paseo-github-integration
```

## Development

The repository *is* the plugin: its root holds `paseo-plugin.json` and the two runtime entries.

```bash
npm install
npm run typecheck
npm run lint
npm test
paseo plugin install "$PWD" --id github-integration-dev
paseo plugin reload github-integration-dev   # after every source change
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the module layout and the rules the linter enforces.

## Credits

Maintained by [noe-vhh](https://github.com/noe-vhh).

This plugin has three authors, in order:

- **[Gustavo Ambrozio](https://github.com/gpambrozio)**: the `github-board` plugin in
  [gpambrozio/paseo-plugins](https://github.com/gpambrozio/paseo-plugins) is the origin, and much of
  its code remains.
- **[alysnnix](https://github.com/alysnnix)**: took it from there in
  [alysnnix/paseo-github-integration](https://github.com/alysnnix/paseo-github-integration), which
  this repository forked from. The relation sweep, the filters and search, the orderings, review and
  merge, the Projects tab, the cache rewrite and the module layout come from that work.
- **noe-vhh**: maintains it from here, since the previous repository stopped moving. What was added
  and fixed since is in the [changelog](CHANGELOG.md).

Thanks to both for the starting points and for the MIT licence that made this possible.

Licensed under the MIT licence — see [LICENSE](LICENSE).
