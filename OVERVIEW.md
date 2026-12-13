GitHub Integration adds a **GitHub** screen to Paseo: the open pull requests, issues and discussions you are involved in, and your GitHub Projects boards, in one sidebar view.

- **Pull requests, issues and discussions.** Filter by relationship (authored, review requested, mentioned, assigned, owned), owner, repository and sort order, or search by word, `/repo`, `#123` and `@author`. Open any item in a detail panel to read it and its comments; pull request cards show their check results.
- **Projects.** Open a project's saved views as lists or kanban boards, with the view's own grouping, sorting and filters, and load more when a project has more than a page of items.
- **Act on an item.** Approve or merge a pull request, edit labels, or send an issue or pull request to a new Paseo agent in its own workspace, using a prompt template you choose.

It needs Paseo 0.21.2 or newer and the `gh` CLI installed and authenticated on the daemon machine. The plugin runs `gh` for every query and acts as whichever GitHub account `gh` is logged in as. The Projects view also needs the `read:project` scope on that login, and the screen shows the `gh` command that adds it. You can add watched owners (organizations or users) in the settings to include their open items beyond the ones that involve you.

It reads from GitHub through `gh`, and writes to GitHub only when you act: approve, merge or edit a label. Send to chat creates a Paseo workspace and agent from the template you pick.

To show images in comments, the daemon loads GitHub attachment URLs. It reads your `gh` token and sends it only to `github.com/user-attachments` and `raw.githubusercontent.com`; redirects to signed storage are fetched without it. The token is kept in memory for five minutes and never written to disk.

Board data is cached under the user's XDG state directory (mode 0600), and settings and prompt templates are stored in the Paseo home folder.

Maintained by [noe-vhh](https://github.com/noe-vhh), continuing the work of Gustavo Ambrozio and alysnnix. Issues and pull requests are welcome in the [repository](https://github.com/noe-vhh/paseo-github-integration).
