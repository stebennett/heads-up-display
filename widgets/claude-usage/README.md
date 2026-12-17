# Claude usage widget

Shows, for the account Claude Code is logged in to:

- **Limits used**: the percentage of each plan limit (5-hour session, week, and any model-specific
  weekly limit) and when it resets. Bars turn amber at 75% and red at 90%.
- **Tokens**: total, input, output and cached (cache reads plus writes), for today and for the last
  7 days including today.
- **Sessions**: how many open Claude Code sessions are working, waiting for you or idle, with the
  names of up to two that are working (blue) or waiting (amber).

Sessions and tokens refresh every 10 seconds, limits every two minutes.

## Where the numbers come from

| | Source | Covers |
|---|---|---|
| Limits | `claude -p "/usage"`, reading the `usage_report` in its JSON output | The whole account, on every device |
| Tokens | Claude Code's transcripts in `~/.claude/projects` | Claude Code on **this Mac** only: not claude.ai or other machines |
| Sessions | `claude agents --json` | Open sessions on this Mac, plus blocked background sessions, however old |

So limits and tokens do not always move together. Cached tokens are normally most of the total,
because each request re-reads the conversation so far.

The `/usage` command makes no model call, so checking does not use up your limits. Your session
hooks are turned off for it.

## Requirements

- Claude Code installed and logged in with a subscription. An API key has no plan limits.
- To show another Claude Code profile, start the app with `CLAUDE_CONFIG_DIR` set to its folder.

If the limits cannot be fetched, the widget says so (in place of the session names) and keeps
showing the last ones with their time. Transcripts do not record which account wrote them, so if
you switch accounts within one profile the token counts include both.

## Privacy

`main.js` runs unsandboxed, like every data provider. It reads the account's email address from
`.claude.json`, token counts from the transcripts, and session names from the command above. It
never reads your Claude login or sends anything itself; Claude Code makes the limits request.
