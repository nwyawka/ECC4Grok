# .grok-plugin — Grok Build Native Plugin for ECC

This directory is the **Grok Build plugin and marketplace manifest** for ECC.
Component files stay at the repository root (`skills/`, `commands/`, `agents/`,
`hooks/hooks.json`, `.mcp.json`). `.grok-plugin/` only holds Grok's index.

Grok also reads `.claude-plugin/plugin.json`, but Claude's marketplace
`"source": "./"` is rejected by Grok as an empty path. Keep a Grok-specific
catalog here. Do not point Grok at `plugins/ecc/`: Codex already showed that a
thin subdirectory copy drops parent-relative runtime files.

## Install

> [!IMPORTANT]
> **Grok Build installs this ECC4Grok checkout with the worktree command below.**
> Other harness install paths in the root README stay available.

**This ECC4Grok checkout installs through the canonical installer and receipt
lifecycle.** Clone [nwyawka/ECC4Grok](https://github.com/nwyawka/ECC4Grok), then
install the current source:

```bash
git clone https://github.com/nwyawka/ECC4Grok.git
cd ECC4Grok
node scripts/grok-install.js --from-worktree --trust --consent-hooks
```

> [!NOTE]
> **`--from-worktree` installs this checkout**, including unpublished local changes.
> The marketplace pin still names an upstream ECC snapshot, so use
> `--from-worktree` for this fork.

Preview, repair, and uninstall with:

```bash
node scripts/grok-install.js --dry-run --from-worktree --trust --consent-hooks
node scripts/repair.js --target grok
node scripts/uninstall.js --target grok
```

Optional MCP consent stays explicit:

```bash
node scripts/grok-install.js --from-worktree --trust --consent-hooks --consent-mcp chrome-devtools
```

`scripts/grok-install.js` is a thin alias for `install-apply.js --target grok
--profile full`; state stays at `~/.grok/ecc/install-state.json`. Upgrade and
rollback use the same canonical apply path; pass `--source-sha <40-hex>` to
reapply a previous pinned commit. A pin-based install without `--from-worktree`
still follows the marketplace snapshot:

```bash
node scripts/grok-install.js --dry-run --trust --consent-hooks --consent-mcp chrome-devtools
node scripts/grok-install.js --trust --consent-hooks --consent-mcp chrome-devtools
```

Fetching a pinned snapshot accepts HTTPS URLs or absolute local repository
paths (including local `file://` URLs). SSH, relative remote names, and custom
Git remote-helper transports are rejected before fetching.

The marketplace pin advances with releases, not every source commit. Ordinary
CI validates the SHA and its ancestry. `scripts/release.sh` commits the release
metadata, pins that source commit in a separate catalog commit, and validates
the result before tagging. Release workflows also run
`node scripts/ci/validate-grok-pin.js --release` to reject unpublished source
changes after the pinned snapshot.

`--from-worktree` installs the current checkout, including unpublished local
changes. Use it for a personal fork before the marketplace pin moves. The
canonical installer copies the plugin to `~/.grok/plugins/ecc`, flattens
`rules/common/*.md` into `~/.grok/rules/ecc-*.md`, writes `~/.grok/AGENTS.md`,
drops Claude `opus`/`sonnet`/`haiku` agent model pins so Grok inherits the
parent model, strips unsupported hook `async` fields, and enables the `ecc`
plugin in `~/.grok/config.toml`.

Grok CLI marketplace add / install / enable is **discovery only**.
`grok plugin install --trust` skips Grok's confirmation prompt; it is **not
ECC capability consent** and does not write an ECC receipt. `plugin.json`
sets `mcpServers` and `hooks` to empty strings so that native CLI path does
not attach root `.mcp.json` or `hooks/hooks.json`.

```bash
grok plugin marketplace add affaan-m/ECC
grok plugin install ecc
grok plugin enable ecc
grok plugin validate .
```

Local checkout, including unpublished changes:

```bash
grok plugin install /absolute/path/to/ECC
grok plugin enable ecc
grok plugin validate /absolute/path/to/ECC
```

Do not also run `./install.sh --target claude` (or a full manual Claude copy)
into the same Grok session. Pick one install path per harness.
`./install.sh --target grok --profile full` does not copy hooks or root MCP
without `--trust` and the matching consent flags.

## Hooks

Grok sets `GROK_PLUGIN_ROOT`. Shared ECC-root resolution does not read that
alias. The Grok target adapter maps it onto the shared root contract in the
installed hook configuration when hooks are consented. Without hook consent,
the installed copy has no `hooks/hooks.json`.

Grok plugin hooks persist ECC state under `$GROK_HOME/ecc`, or `~/.grok/ecc`
when `GROK_HOME` is unset. Session data, learned skills, command logs, metrics,
and Plan Canvas state use that directory instead of `~/.claude`. Set
`ECC_AGENT_DATA_HOME` to override the location.

The Grok-only hook projection maps shared `Bash` and `PowerShell` matchers to
Grok's `run_terminal_command` tool. On Windows it starts hook commands with the
Node executable used by the canonical installer, so hook startup does not rely
on Grok's inherited `PATH`. Other harnesses continue to use the shared hook
configuration unchanged.

Grok does not honor Claude `userConfig`. Hook enablement and profile stay on
environment variables after explicit hook consent:

```bash
export ECC_HOOKS_ENABLED=true
export ECC_HOOK_PROFILE=standard   # minimal | standard | strict
```

## MCP

`.grok-plugin/plugin.json` sets `"mcpServers": ""` so a trusted Grok plugin
install does not attach repo-root `.mcp.json` or `chrome-devtools`. That root
file remains for Claude/Codex. Additional connectors stay opt-in via
`mcp-configs/mcp-servers.json`. Canonical receipts record explicit per-server
consent before any MCP name is copied into an install plan.

## Native lifecycle verification

With a real `grok` executable on `PATH`, run the opt-in acceptance driver:

```bash
node tests/ci/grok-native-lifecycle.js --report /tmp/grok-native-lifecycle.json
```

It uses fresh temporary homes without inherited credentials and fails if Grok is
missing. It verifies ECC discovery, trust refusal, independent hook/MCP consent,
disabled and missing roots, Git update, rollback, immutable pins, and uninstall.
Native Git transitions use a disposable full ECC archive with synthetic versions;
canonical lifecycle tests also require real `grok inspect` readbacks. Temporary
installations are removed on exit. See the
[recorded run and evidence boundaries](../docs/releases/2.2.3/grok-native-lifecycle.md).

## Known limits

- The full skill catalog is advertised into Grok. Use a smaller working set
  when context footprint matters.
- Grok accepts ECC agent Claude tool names such as `Read` and `Bash`.
- Claude agent model pins (`opus`, `sonnet`, `haiku`) are removed on Grok
  install so subagents inherit the parent Grok model.
- Grok has no plugin `rules/` component. The canonical installer flattens
  `rules/common/` into `~/.grok/rules/` and installs `AGENTS.md` as a user
  rule file. Language-specific rule packs stay in the plugin tree.
- Native `grok plugin install` remains discovery-only unless the canonical
  installer has already written a consented plugin copy.
