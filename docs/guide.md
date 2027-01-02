# Task Progress: the complete guide

**English** | [繁體中文](guide.zh-TW.md) · [Back to the README](../README.md)

Everything in detail: installing and updating, how progress is counted, every option, token cost, privacy, and troubleshooting. For the short version, see the [README](../README.md); for what changed in each version, see the [release notes](release-notes.md).

## Install

Requires Claude Code 2.1.275 or newer.

In the Claude Code prompt:

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

Or in a shell:

```bash
claude plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

Choose the user scope when installing, so every project, the terminal and the desktop app's Code tab all load it.

After installing, run `/reload-plugins` or start a new session.

### Update

**The plugin tells you when it is out of date.** There are three versions at play: the latest on GitHub, the one installed on this computer, and the one running in this session (`claude plugin update` replaces the installed copy only; a running session keeps the old one until `/reload-plugins`). When a session starts, and every 6 hours after, the plugin compares the three and, when they differ, pins one line under the prompt saying what to run:

- `task-progress: GitHub has 0.2.29, this computer has 0.2.28. Run /task-progress update`
- `task-progress: 0.2.29 is installed, but this session still runs 0.2.28. Run /reload-plugins`

| Command | What it does |
|---|---|
| `/task-progress version` | Shows the three versions and what to run, if anything |
| `/task-progress update` | Updates the marketplace, then the plugin, checks the new version really is installed, then removes old versions from this computer; then run `/reload-plugins` |
| `/task-progress clean` | Removes old versions from this computer now (whether `cleanOld` is on or off) |

**Old versions don't pile up.** Claude Code installs each update into a new folder (`~/.claude/plugins/cache/<marketplace>/task-progress/<version>/`) and only marks the old one orphaned, leaving it there; after a switch of marketplace, the copy under the old one stays too. When a session starts, after `/reload-plugins` (and every 6 hours), and after `/task-progress update`, the plugin deletes those old version folders and shows a toast when it removed any. The installed copy and the one this session runs are always kept (before `/reload-plugins`, the old one goes after the reload). Turn off with the "Remove old versions" option (`cleanOld`).

Third-party marketplaces don't auto-update by default, so you won't get new versions or any update notice unless you turn it on. To get updates automatically: run `/plugin`, open the **Marketplaces** tab, select `claude-code-task-progress`, and turn on auto-update. Claude Code then checks for new versions in the background after a session starts, and shows `Plugin updated: … · Run /reload-plugins to apply` when one is installed.

To update by hand instead:

```bash
claude plugin marketplace update claude-code-task-progress
claude plugin update task-progress
```

Then run `/reload-plugins` or start a new session.

> For maintainers: Claude Code uses the `version` field in `.claude-plugin/plugin.json` to decide whether to fetch again. If you change the code without bumping the version, every computer keeps the old copy and thinks it is up to date. Release with one command instead of by hand:
>
> ```bash
> scripts/release.sh -m "what changed"          # 0.2.28 → 0.2.29; also: minor, major, or an exact version
> ```
>
> First write what changed under a `## <new version>` heading in `docs/release-notes.md` and `docs/release-notes.zh-TW.md`; without it the script stops. It writes the new version at the top of every README by itself. It releases only from `main` and only when this copy is not behind GitHub; runs the tests and `claude plugin validate` and stops on any failure; bumps the version; commits and pushes; waits until GitHub serves the new version; then updates this computer and checks it took. All that is left is `/reload-plugins` in each open session (after the reload the old version folders are removed by themselves); other computers show the pinned line above and catch up with `/task-progress update`.

## Usage

### 1. Check that it works

Type:

```
/task-progress demo
```

This loads 4 sample tasks and the panel appears above the prompt. To clear them:

```
/task-progress clear
```

To see every task in the conversation (not limited by the panel's height or its 6-row cap):

```
/task-progress list
```

### 2. Show real task progress

The panel can take its data from four sources. Whenever any of them updates a task, the panel appears automatically:

| Source | Description |
|---|---|
| `TodoWrite` | Claude's to-do list tool |
| `TaskCreate` / `TaskUpdate` | The newer task tools |
| `mcp__ccd_turn__update_plan` | The desktop app's built-in plan tool (sends the full list each time, with only titles and statuses) |
| `set_tasks` | This mod's own tool (`mcp__task-progress__set_tasks`). Claude sends the task list, and only the tasks that changed. An in-progress task **must** include both `total` (how many items in all) and `done` (how many are finished), or the call is rejected. It merges by default (matching on `title`); pass `reset: true` to clear old tasks |

Just ask Claude to do multi-step work and tell it to "track it with a to-do list", and the panel follows along. If Claude creates no tasks, no panel appears — that is normal.

### How progress is calculated

> Progress only updates when Claude reports it. A single long-running step (for example writing one huge file) leaves the number where it is until the step finishes, then it jumps. That is accurate, not a hang; the "Working" row at the bottom keeps showing elapsed seconds to prove it is still running. The finer the steps and the more often Claude reports, the smoother the bar.

> A step's time runs from when it turns in_progress until Claude reports it done. If Claude misses an update, that time is charged to the step before, so:
> - once a tool has run for more than 10 seconds, the "Working" row says "running Bash 2m10s", so you can see where the time actually goes (since 0.2.16);
> - a task marked done without going through in_progress, in the same update as the one above, shows "done with the one above" instead of a fake `0s`; in that case, and when more than a minute and some tool calls have passed since the last update, the `set_tasks` result reminds Claude to put the update first in the batch that starts a step (since 0.2.16);
> - while a reply is running, the current task's icon spins and its row counts the tools run since the last update ("3 tools since update"). The percentage still uses real numbers only, but the panel no longer looks frozen (since 0.2.17);
> - after 6 tool calls (or 90 seconds and 3 calls) without `set_tasks`, Claude gets a reminder attached to the next tool result, asking it to move the bar forward or split the step; it comes once per gap without an update, and you don't see it (since 0.2.17);
> - when a reply ends normally, the step still in progress is marked done, so Claude doesn't spend an extra turn just to close it; if you interrupt the reply, or it ends on an error or a refusal, that step shows "interrupted" instead of pretending to be done (since 0.2.18).
> - text only Claude reads is always English, about half the tokens of Chinese; the panel follows your language, and Claude writes task titles in the language it replies in (since 0.2.19).
> - the panel also speaks Simplified Chinese, Japanese, Korean, Spanish, German and French; `auto` picks it from Claude Code's language setting (such as "日本語" or "Deutsch") or the system locale; the `track-progress` skill no longer shows in your `/` menu, and Claude still uses it on its own (since 0.2.20).
> - sending a queued message while Claude is still replying no longer wipes the panel: it is part of the same job, so the tasks stay (since 0.2.21).
> - a background agent left over from an earlier step (its finish notice arrived mid-reply and was missed) no longer keeps the next step "in progress" with its timer running after the reply ends: only background work started during the step holds it open (since 0.2.22).
> - when Claude is waiting on you — the reply ends on a question, a multiple-choice question or plan approval is open, or a permission prompt is up — the panel stops the timer and spinner and shows an amber "⏸ Waiting for your reply" badge, so a finished-looking turn and a turn that needs your answer no longer look the same (since 0.2.23).
> - the set_tasks description tells Claude to end the reply on a question when it needs your answer or something from you, so the "waiting for your reply" badge also shows for requests like "send me the screenshot" (one English sentence in the cached tool description, about 35 tokens) (since 0.2.24).
> - when a reply ends normally (not on a question), steps that never started — the plan changed and Claude forgot to drop them — are marked "↷ skipped (not needed)" instead of leaving "⚠ n left unfinished": they are not counted in the percentage or the done count, so the job shows the green done badge. A reply that ends on a question keeps them for after your answer; an interrupted reply still marks them "not settled" (since 0.2.25).
> - the panel always shows up when it should: a reply that ends on a question shows "⏸ Waiting for your reply" even with no tasks (for example a plain chat reply); and if Claude uses a tool before reporting any task, the call is refused with a note to call set_tasks first, so a job with tools always has a panel (ToolSearch, other task tools and questions to you are never refused; at most 4 refusals per turn; turn off with the new "Require a progress report before tools" option) (since 0.2.26).
> - every reply now ends with a colored badge in front of the terminal's closing line (`Baked for 3s`), so even a plain chat reply with no panel shows at a glance that it has finished and how: green "✔ Done", amber "⏸ Waiting for your reply" when it ends on a question, red "✖ Stopped" when it was interrupted or hit an error; the line itself is kept as is, and a line still waiting on background work gets no badge; turn off with the new "Color the line that ends each reply" option (since 0.2.27).
> - the reply-end badge now sits on the same row as `Worked for 22s` instead of a row of its own above it, pushing the line down and to the right; and a reply that ends on a question no longer ticks off the step in progress: it is usually the step waiting on your answer ("Shall I commit and push?"), so the panel no longer reads "All done 3/3" beside "⏸ Waiting for your reply" (since 0.2.28).
> - the plugin now checks its own version: when a session starts (and every 6 hours) it compares the version running in this session, the one installed on this computer and the latest on GitHub, and when they differ pins one line under the prompt saying what to run (`/task-progress update` or `/reload-plugins`); `/task-progress version` shows all three, `/task-progress update` updates the marketplace and the plugin and checks it took; turn off with the new "Check for updates" option. For maintainers, `scripts/release.sh` releases in one command (since 0.2.29).
> - a reply that ends normally no longer ticks off a step that isn't done. If a tool call in the step in progress was refused (a permission rule, auto mode's classifier such as "Blocked by auto mode", a hook), or the reply's last paragraph says work is left ("still to push", "not yet deployed", 剩下, 還沒…), the step stays open, marked "blocked — not done" or "not done — the reply says work is left"; the header reads "⚠ 1 not finished" instead of "All done", unstarted steps are not marked skipped, and the reply-end badge is an orange "⚠ Not finished" instead of the green "✔ Done". A call refused and then let through on retry, a refusal in a subagent, or a block in an earlier reply does not count; if Claude finished the step another way it marks it completed itself. The reminder and the tool description tell Claude so, and to end on a question when a step is not done (since 0.2.30).
> - old versions are removed after an update: when a session starts, after `/reload-plugins` and after `/task-progress update`, this plugin's old version folders in `~/.claude/plugins/cache` are deleted (including a copy left under a marketplace it was installed from before), keeping only the installed one and the one running; `/task-progress clean` does it by hand; turn off with the new "Remove old versions" option (since 0.2.31).
> - columns stay aligned in VS Code's terminal: the "Working" row's sweep is now as wide as the bars above it (with the default solid bar it was 2 cells wider, pushing its "—" and tool count right), and in the terminal a task title's full-width ：；！？ are drawn as half-width plus a space (same 2 cells), because with GPU acceleration off VS Code draws text with the font's own widths, and UI fonts squeeze ： to half width, shifting the rest of that row 1 cell left; the desktop app keeps titles as written (since 0.2.32).
> - each task takes one line in the VS Code extension: in a narrow panel such as the sidebar (about 60 cells wide), each task's time ("took 4m39s") was pushed onto a second line with a whole blank line above it, so one task took the height of three lines (58px per task, now 22px). The extension wraps a row that does not fit and uses the column gap as a full line of row gap too, and the bar was a fixed 180px, leaving no room for the time after it. Now task rows in the desktop app and the VS Code extension do not wrap and have no row gap, and the bar shrinks with the panel (down to 84px): 17 cells are kept for the time first, and the rest is shared by the name and the bar; when it still does not fit, the time ends in "…", as in the terminal. A panel of 87 cells or more looks as before (30-cell name, 180px bar), and the terminal is unchanged (since 0.2.33).
> - a reply that ends on a question now ticks off the step in progress when the question is about something else. Before, a push was done and the reply closed by asking what to do with another folder, yet the panel sat at "0/1, 0%" as if nothing had been done. The step now stays open only when a tool call in it was refused, or when the closing question is about that step: it shares a word with the step's title ("run tests, bump, commit" and "Shall I commit and push?"), names the same action in another language ("push" and 推上去), asks whether to go on, or says work is left. Otherwise the step is completed as usual and the panel still shows "⏸ Waiting for your reply"; steps not started yet stay for after your answer. This is read from the wording: a question that means the step without naming it gets the step ticked, so the tool description asks Claude to name the step in such a question (since 0.2.34).
> - the amber "⏸ Waiting for your reply" badge at the end of a reply no longer leaves a small amber block at the start of the next row. The terminal's closing line (`Churned for 10m 55s`) takes the full width of the row, so the badge in front of it was squeezed by one cell and its last cell, a colored space, wrapped onto the second row, while the badge itself sat on the blank row above the line. The badge and the space after it now keep their width, so the badge is on the same row as the line again. The shorter green "✔ Done" badge was never squeezed (since 0.2.35).
> - while the panel is hidden, a yellow line under the prompt shows the job is still running. Hiding the panel (ctrl+x ctrl+a, or the `[-]` mark) leaves only Claude Code's own grey line, "▸ plugin panel hidden · ctrl+x ctrl+a or click to show". That line belongs to Claude Code: a plugin can change neither its text nor its color, and it says nothing about whether Claude is still working. Now, while the panel is hidden in the terminal, the plugin adds one yellow line to the top of the status line under the prompt: "▸ Task progress 2/5  40%", then a block that moves left and right while Claude is working (or waiting on background work), the current task and the elapsed time. While Claude waits for you it shows the amber "⏸ Waiting for your reply" instead and nothing moves; when the reply has ended it says all done, or how many tasks are not finished. Your own status line stays below it, and the line goes away when the panel is shown again. Turn it off with the `collapsedLine` option (since 0.2.35).
> - you can now see what is running in the background. A command or agent that Claude starts in the background keeps going after the reply ends; it is not a step of its own, so the panel only said "Waiting: 1 shell" and the step it belongs to sat at 0/45 until everything was done. Now each background job gets a row (up to 3) that says what it is for, how many items it has done, how long it has run and a rough time left: "Background: Draw 45 pictures  27%  12/45 · 5m44s elapsed · ~15m left". The count comes from the command's own output: a line that starts with done/total, or one whose total is the step's total; in the second case the step moves along too. When the output has no such count, the row shows its latest line and no percentage, because nobody can tell how much is left. The tool description asks Claude to make long background commands print the count and to describe them in your language. The output is read every 3 seconds on your computer, shown in the panel, and never sent anywhere or given to the model; turn it off with the new `backgroundOutput` option (since 0.2.37).
> - a reply that ends while its background work is still running no longer gets the green "✔ Done" badge. Before, the closing line could read "✔ Done  Baked for 7m 41s · 1 shell still running" while the panel below was still waiting for that shell. Now the badge is blue and names the work: "◐ Still working: Draw 45 pictures (background)". There is nothing for you to do; Claude carries on when the work reports back. It follows the same rule as the panel: only background shells and agents launched since the step in progress began count (with no tasks, those launched during that reply), so a dev server left running from earlier does not. A question, a blocked call or an interruption still shows its own badge first. Background commands run with PowerShell are now tracked too; before, only Bash was, so on Windows the panel did not wait for them (since 0.2.37).
> - "not finished" now appears only when the reply says so about that step, and says whose turn it is. Before, any "not yet" in the reply's last paragraph left the step in progress open: a release was done and checked, the reply closed with "I have not yet seen the new badge on a real terminal", and the step read "not done — the reply says work is left". Now that sentence has to be about the step (a shared word, or the same action in another language), or say plainly that work is left ("two are left", "not done yet"); when it is about a step not started yet, the finished one is ticked and the later one stays. The wording changed too, since "not finished" did not tell you whether to wait: Claude has stopped and will not go on by itself, so the badge reads "⚠ Not finished, waiting for you", and the step says to reply "continue", or that a refused call is your decision. This is read from the wording, so a sentence about the step that shares no word with its title can still be missed (since 0.2.38).
> - A refused call that was redone and got through is no longer a block. Before, one refused tool call in the step marked the whole reply as blocked: a project hook refused an edit once, Claude did what it asked and the same file was then edited, background work was still running, and yet the closing line read orange "⚠ Not finished, waiting for you" next to "2 shells still running", which did not tell you whether to reply. Now, when the same tool gets through on the same target (the same file, the same command), that refusal no longer counts; and when Claude starts background work after a refusal and it is still running, the line reads "◐ Still working: … (background)", because Claude has not stopped and goes on by itself. Another command getting through after a refused push is not a redo; and background work started before the refusal (a dev server left open) still reads as waiting for you (since 0.2.39).
> - A question asked while background work runs now says both. Before, when a reply ended on a question ("Shall I push these two commits?"), the closing line and the panel's title row read only amber "⏸ Waiting for your reply" while rows of background work kept spinning below, so it was unclear whether Claude was waiting for you at all. Now the amber badge is followed by a blue "◐ 2 still running in background": amber is what needs your answer, blue is what does not need you. The yellow line shown while the panel is collapsed does the same; before, it showed only the moving block there and did not say it was waiting for you. With tasks, the count is the jobs the panel lists; with no tasks, only those launched during that reply. (Since 0.2.40.)
> - A background agent that has finished leaves the panel the moment it hands back its report, even in the middle of a reply. Before, the report came in as a message from the agent rather than as a completion notice, so the row kept spinning and it looked as if there was still something to wait for. As a second check, each time a reply ends the plugin drops agents that Claude Code's own list no longer shows as running; when that list cannot be read, nothing is dropped (since 0.2.41; the check added in 0.2.40 never ran outside the tests).

Pending is 0%, done is 100%. For an in-progress task reported through `set_tasks`, the percentage is the real `done ÷ total` (capped at 99%; only completion makes it 100%), and the right side also shows the count such as `3/10`.

`set_tasks` **requires** `total` and `done` for in-progress tasks, so Claude must count the total (files, steps, items) before starting. If it can't be counted, the work has to be split into countable sub-steps first. `total` must count units Claude finishes and reports one by one: a step done in one tool call (writing a script that will later process 22 files) is `1`, not `22`, or it will sit at `0/22` and then jump to 100%.

`TodoWrite`, `TaskCreate`/`TaskUpdate` and the desktop app's `update_plan` have no count fields. With them, an in-progress task has no real progress: the percentage column shows `—`, the bar stays empty, and it is excluded from the overall percentage, rather than pretending to be halfway. For a real progress bar, ask Claude to use `set_tasks`.

The overall percentage is the average across all tasks.

### Task order and retention

- Row order is fixed, following the order tasks were added; it does **not** jump around when statuses change.
- `set_tasks` **merges by default**: it matches existing tasks by `title`, and tasks it doesn't mention stay as they are. Finished tasks therefore stay on the panel instead of being overwritten by the next batch.
- When starting a brand-new job, Claude should pass `reset: true` to clear all the old tasks. You can also clear manually with `/task-progress clear`.
- When you send a new prompt, **all** tasks on the panel are cleared (finished or not), since a new prompt is a new job; Claude reports again whatever is still needed.
- With more than 6 tasks, only the latest 6 are shown, and earlier ones collapse into "N earlier tasks above".
- When the space above the prompt is short (for example, while running tools fill the screen), the panel first drops the "Working" row. If it still does not fit but has 3 or more rows, the full list scrolls: a "↓ n more" row appears, and you scroll with the mouse wheel, or press ctrl+x tab to focus the panel and use the arrow keys. With only 2 rows it shows the header and the current task (the rest counted as "+N not shown" in the header), and with 1 row it switches to the one-line `compact` layout. `/task-progress list` prints every task at any time.

Estimated time remaining = average duration of finished tasks × remaining tasks. At least one task must be finished before it is shown. It is a rough figure for reference only: tasks differ in size, so the real time can be quite different.

## Configuring styles

Add `pluginConfigs` to `~/.claude/settings.json`. The key format is `task-progress@<marketplace name>`; this repo's marketplace name is `claude-code-task-progress` (set in `.claude-plugin/marketplace.json`):

```json
{
  "pluginConfigs": {
    "task-progress@claude-code-task-progress": {
      "options": {
        "language": "auto",
        "barStyle": "candy",
        "iconSet": "symbols",
        "layout": "detailed",
        "theme": "default",
        "trackStyle": "filled",
        "showWorking": "on",
        "spinnerProgress": "on",
        "turnBadge": "on",
        "backgroundOutput": "on",
        "collapsedLine": "on",
        "updateCheck": "on",
        "cleanOld": "on"
      }
    }
  }
}
```

Run `/reload-plugins` to apply. Every field is optional; omitted ones use the defaults.

> This mod also declares these options as `userConfig`, so Claude Code's `/config` screen may offer dropdowns too. I haven't confirmed where they actually appear there; editing `settings.json` is the way known to work.

### Language `language`

| Value | Look |
|---|---|
| `auto` (default) | Follow Claude Code's own language setting if it exposes one, then the `LC_ALL` / `LC_MESSAGES` / `LANG` variables, then the system locale; English if none is recognized |
| `en` | English |
| `zh-TW` | 繁體中文 |
| `zh-CN` | 简体中文 |
| `jp` | 日本語 (since 0.2.36; `ja` works in every version) |
| `kr` | 한국어 (since 0.2.36; `ko` works in every version) |
| `es` | Español |
| `de` | Deutsch |
| `fr` | Français |

This changes the text you see: the panel, the `/task-progress` messages and the `set_tasks` result. Text only Claude reads (the reminder attached to each prompt, the long-gap reminder, the timing warnings) is English whatever you set here, since 0.2.19: Claude reads it just as well, and English takes about half the tokens of Chinese. Task titles are written by Claude in the language it replies in, so if Claude replies in Japanese, the titles are Japanese; the panel's own fixed labels exist in all eight languages listed above. If the panel shows the wrong language, set `language` explicitly.

### Bar style `barStyle`

| Value | Look | Works in |
|---|---|---|
| `auto` (default) | `candy` in the desktop app, `solid` in the terminal | All |
| `solid` | Solid color blocks | All |
| `blocks` | `█░` | All |
| `dots` | `●○` | All |
| `line` | `━─` | All |
| `segments` | `▰▱` | All |
| `ascii` | `[###---]` | All |
| `candy` | Glossy rounded bar with an icon on the left | Desktop |
| `stripes` | Rounded pill filled with diagonal-striped blocks | Desktop |
| `glossy` | Ten gradient blocks on a dark base | Desktop |
| `neon` | Dark tube bar with a glow effect | Desktop |

The last four are SVG graphics and can only be drawn by the desktop app (and the VS Code extension). In the terminal they automatically fall back to the closest character style: `candy` → `solid`, `stripes` and `glossy` → `segments`, `neon` → `line`. The character styles are drawn in the desktop app as a plain rounded SVG bar, because a proportional font cannot keep character bars aligned.

### Icon set `iconSet`

| Value | Pending / In progress / Done |
|---|---|
| `symbols` (default) | ⏸ ● ✓ |
| `emoji` | ⏳ 🔄 ✅ |
| `circles` | ○ ◐ ● |
| `minimal` | `-` `>` `+` |
| `none` | No icons |

The `candy` style has its own icons: pending ⏸, in progress ⚡, done 💎, unaffected by `iconSet`.

### Layout `layout`

| Value | Look |
|---|---|
| `detailed` (default) | A header row plus one row per task, up to 6 rows |
| `compact` | One-line summary: overall progress, overall bar, current task |
| `header` | Only the overall progress line |

### Color theme `theme`

`default`, `ocean`, `sunset`, `neon`, `mono`.

### Working row `showWorking`

| Value | Look |
|---|---|
| `on` (default) | Show the "Working" row with elapsed seconds while Claude is busy |
| `off` | Show only tasks, no working row |

### Spinner progress `spinnerProgress`

| Value | Look |
|---|---|
| `on` (default) | Append task progress to the built-in spinner text; unchanged when there are no tasks |
| `off` | Leave the spinner text alone |

### Reply-end badge `turnBadge`

| Value | Look |
|---|---|
| `on` (default) | Put a colored badge before the line that closes each reply in the terminal (`Baked for 3s`): green "✔ Done", amber "⏸ Waiting for your reply" when the reply ends on a question (followed by blue "◐ 2 still running in background" while background work runs), orange "⚠ Not finished, waiting for you" when a call was blocked or the reply says work is left, blue "◐ Still working: … (background)" when background work it launched is still running, red "✖ Stopped" when interrupted or on an error. Shows even when there are no tasks |
| `off` | Leave the line alone |

Whether to wait or to reply:

| Badge | Is Claude still working? | What you do |
|---|---|---|
| ✔ Done | No, it is finished | Nothing |
| ◐ Still working: … (background) | Yes, and it carries on by itself | Nothing, or wait |
| ⏸ Waiting for your reply | No, it asked you something | Answer |
| ⏸ Waiting for your reply ◐ 2 still running in background | In the background, yes; but it asked you something | Answer; the background work needs nothing from you |
| ⚠ Not finished, waiting for you | No, it has stopped | Reply "continue", or decide about the refused call |
| ✖ Stopped | No, it was interrupted or hit an error | Reply to go on |

### How far background commands are `backgroundOutput`

| Value | Look |
|---|---|
| `on` (default) | While a command Claude started in the background is running, read the end of its output file every 3 seconds and show how many items it has done (`12/45`), or its latest line, on its row in the panel. Read on this computer only |
| `off` | Read no output: the row shows only what the command is for and how long it has run |

### Yellow line while the panel is hidden `collapsedLine`

| Value | Look |
|---|---|
| `on` (default) | While you have hidden the panel in the terminal (ctrl+x ctrl+a or the `[-]` mark), add a yellow line to the top of the status line under the prompt: tasks done, percentage, a block that moves left and right while Claude is working, the current task and the elapsed time. Your own status line stays below it. Claude Code's grey "plugin panel hidden" line stays as it is: a plugin cannot recolor it |
| `off` | Add nothing to the status line |

### Check for updates `updateCheck`

| Value | Look |
|---|---|
| `on` (default) | When a session starts and every 6 hours, compare the running, installed and GitHub versions; when they differ, pin a line under the prompt saying what to run (see [Update](#update)) |
| `off` | Never check (no request to GitHub, no `claude` command run) |

### Remove old versions `cleanOld`

| Value | Look |
|---|---|
| `on` (default) | When a session starts, after `/reload-plugins` (and every 6 hours) and after `/task-progress update`, delete this plugin's old version folders from the plugin cache; the installed copy and the one this session runs are kept (see [Update](#update)) |
| `off` | Leave them (Claude Code marks them orphaned and keeps them for a while); `/task-progress clean` still works |

### Unfilled part style `trackStyle`

| Value | Look |
|---|---|
| `filled` (default) | Gray background. In the terminal, gray with `╱` hatching |
| `dashed` | Gray dashed line |

## Getting Claude to use `set_tasks`

The desktop app has its own built-in task tool (`update_plan`). If Claude isn't reminded, it may prefer the built-in one, and this mod will stay silent.

- The `set_tasks` tool description already says "prefer this one even if built-in task or plan tools exist", which Claude sees when choosing a tool.
- This mod **cannot** change the system prompt: in current Claude Code versions, the `prompt.compose` hook of a user-installed plugin is skipped by a built-in security plugin. That is a deliberate safeguard, so we don't work around it.
- Instead, on every prompt you send, the mod attaches one short fixed reminder next to it (via the `prompt.submit` hook's `context`). It is for the model only, you don't see it, and it does not read or change your own text. It is skipped for slash commands. Saver mode attaches it too (since 0.2.18, plus one line on loading the tool with ToolSearch): without it Claude often doesn't report, and the panel stays empty. In my tests (headless runs with this plugin loaded), Claude reported a 4-step job through `set_tasks` without being told to, in both runs. That is two runs, not a guarantee.
  - The reminder also asks Claude to **keep the bar moving without extra turns**: list the whole task in one call, then make `set_tasks` the first call of every batch that starts a new step. Writing the reply is not a step: when the reply ends, the step in progress completes by itself, so no closing call is needed. A `set_tasks` call that shares a turn with another tool costs no extra turn; only a call that gets a turn of its own makes the model re-read the whole conversation once more.
  - Since 0.2.18 the reminder keeps only the key rules (about 55 English words); the details (how to count `total`, when to update) moved into the `set_tasks` tool description. Why: each prompt leaves one more copy of the reminder in the conversation, re-read by every later request, while the tool description exists once and is cached.
- The plugin also ships a skill, `track-progress`. Claude decides by itself whether to load a skill, and in a real session it did **not** load it, so don't rely on it alone.
- If the reminder above is not enough for you, add one line to your own `CLAUDE.md`, which both the terminal and the desktop app read (optional):

```
For multi-step work, count the total first and report progress with set_tasks, not update_plan.
```

## Token usage

This plugin has very little effect on Claude's token usage. Below, "measured" and "estimated" figures are kept separate.

**Measured (2026-12-16)**: in an empty folder, headless mode (`claude -p`, with `--strict-mcp-config` so no other MCP servers add the tool-list resend that sometimes comes with resuming) sends two prompts in a row, "Reply with just: OK", and reads the input tokens Claude Code reports (`input + cache_creation + cache_read`). No plugin, 0.2.17 and 0.2.20 were each run twice; the two runs matched or differed by about 20. Claude Code's language was set to Traditional Chinese; the model was Opus.

| | No plugin | 0.2.17 | 0.2.20 |
|---|---|---|---|
| Input of prompt 1 | 34,232 | 34,985 | 34,943 |
| Prompt 2 minus prompt 1 | 15 | 300 to 319 | 143 |

Broken down (per occurrence):

| Item | When it is sent | 0.2.17 | 0.2.20 | Source |
|---|---|---|---|---|
| Fixed part: `set_tasks` tool definition, skill entry | every request (mostly at the cached rate) | about **460** | about **580** | Measured: prompt 1 minus "no plugin", minus one reminder |
| The reminder attached to your prompt | one per prompt, **then it stays in the conversation** | about **285 to 305** (Traditional Chinese) | about **128** (English, including Claude Code's wrapper) | Measured: the extra on prompt 2, minus the 15 of "no plugin" |
| The closing `set_tasks` turn | 0.2.17 often adds one at the end of each prompt | a whole turn (re-reads the conversation) | 0 (completes by itself when the reply ends) | Not measured separately |
| Claude calling `set_tasks` to report | per report | about 150 to 300 | about 150 to 300 | **Estimated** |
| The reminder after a long gap without an update | at most once per gap | about 120 to 180 (Traditional Chinese) | about 60 (English) | **Estimated** |

0.2.20's fixed part is about 120 larger than 0.2.17's: details moved from the reminder into the tool description (one copy, cached). In exchange each prompt's reminder is about 170 smaller, and reminders stay in the conversation, re-read by every later request.

**What costs nothing (0 tokens):** progress bars, animation, timers, spinner progress, styles and themes all run locally on screen and are never sent to the model; so does the panel language (only yours is loaded). Reading task lists from `update_plan`, `TodoWrite` or `TaskCreate`/`TaskUpdate` is 0 too: those tools are already in the tool list, and the mod only draws the titles and statuses they already created.

### How to calculate it

```
plugin tokens carried by each request = fixed part + prompts so far × reminder
                          0.2.17: 460 + k × 295
                          0.2.20: 580 + k × 128
plus 150~300 per report (set_tasks calls)
```

| At prompt k of a conversation | 0.2.17 per request | 0.2.20 per request |
|---|---|---|
| k = 1 | about 755 | about 708 |
| k = 10 | about 3,410 | about 1,860 |
| k = 30 | about 9,310 | about 4,420 |

0.2.20 carries less from the first prompt on, and the gap grows with the conversation (about half by prompt 30), before counting the closing turn 0.2.17 often adds per prompt. Since each request already carries 30,000 to hundreds of thousands of tokens of conversation, all of this is a small share.

These are token counts only; I have not converted them to money, because price depends on your model and plan. For actual spend, run `/cost` in Claude Code (pay-as-you-go) or `/usage` (subscription usage limits).

### How to reduce it

- **Don't give a report a turn of its own**: what accumulates is the number of turns, not the fixed part. Attach each report to the next batch of tool calls, and send only the tasks that changed. The built-in reminder already asks for this (one call for the whole task, update first in each batch that starts a step, always in the same turn as other tools). The last step needs no report: it completes by itself when the reply ends normally (since 0.2.18).
- **Where the cost really is**: a `set_tasks` call that shares a turn with another tool adds almost nothing. One that gets a turn of its own makes the model re-read the whole conversation (usually at the cheaper cached rate). In practice these stand-alone calls are a modest share of a session's tokens: noticeable, but much smaller than the cost of very long sessions and sub-agents. I have not measured a general figure.
- **Prefer built-in task tools**: `update_plan` and `TodoWrite` add no cost, at the price of no real percentage for in-progress tasks.
- **Use saver mode for sessions of mostly short Q&A**: the progress bar keeps working, see the next section.

## Saver mode

The full description and parameter format of `set_tasks` (most of the fixed part of about 580 tokens measured above) is attached to every request by default. To save that, type:

```
/task-progress saver
```

Each time you type it, it toggles on/off (you can also write `saver on` or `saver off` explicitly). To just see whether it is on, without toggling, type `/task-progress saver status`. When on, only the tool's name is in the request, and Claude loads the full definition with ToolSearch when needed. It takes effect from the next prompt, is remembered, and persists across sessions.

**The progress bar keeps working** (since 0.2.18): the reminder is still attached to each prompt, plus a line telling Claude to load the tool with ToolSearch first; once per conversation is enough, after which it reports as usual. Up to 0.2.17 saver mode dropped the reminder too, so Claude often didn't report and the panel stayed empty.

When to turn it on: conversations with many prompts that use no tools. When there's no need: long jobs that report from the start — once loaded the definition stays in every request anyway, plus there's an extra loading step, so nothing is saved.

This is a slash command and works in the terminal and the desktop app's Code tab. I haven't tested the web version (claude.ai/code), so I'm not sure whether plugin commands work there.

## Privacy and security

This plugin uses only the **task list** to draw the progress panel. Below is what it actually does and how you can verify it yourself.

**What it reads:** the tasks Claude creates with `update_plan`, `TodoWrite`, `TaskCreate`/`TaskUpdate` or `set_tasks` — that is, each task's **title** and **status** (pending, in progress, done).

Since 0.2.37 also: the description of each command or agent Claude starts in the **background**, and, while such a command runs, the last 4 KB of its output, to show how far it is. It is read on your computer, drawn in the panel, and never sent anywhere or given to the model. Turn the output part off with `backgroundOutput: off`.

**What it does not read:** your conversation, files, code, or the output of any other command. When you send a new prompt it does exactly one thing: clear the old tasks from the panel. It does not read the text of your prompt.

**What it does not do:**
- It does not upload or send any of your data to anyone. Its one network request is the update check: it reads this plugin's own `.claude-plugin/plugin.json` from GitHub (`api.github.com`), which sends nothing of yours beyond what any web request carries (your IP address). Turn it off with `updateCheck: off`.
- It does not write your files. It reads its own `plugin.json`, for the version it is running, and the output files of running background commands (see above). The only thing it deletes is this plugin's own old version folders in Claude Code's plugin cache (`~/.claude/plugins/cache`), never a copy any plugin has installed or is running; turn that off with `cleanOld: off`. It runs one command, `claude`, only to list installed plugins and marketplaces (for the update check and to find old versions to remove), and to update this plugin when you type `/task-progress update`.
- It does not call a model itself.

**You can verify it yourself:**
- All of the code is a single file, `hooks/register.tsx`, about 2,400 lines, which you can read directly.
- Run `claude plugin validate <folder>` and the engine lists every capability this plugin uses. Currently only: timers, reading the current time, registering the slash command and the `set_tasks` tool, reading and writing this session's task state, one local setting (the saver switch), and UI components. Since 0.2.29 also: reading its own `plugin.json`, running `claude` for the update check, and the host `api.github.com`. Since 0.2.37 also: reading the output files of background commands; nothing else.
- The only data that persists is the `/task-progress saver` switch (one on/off value), stored in Claude Code's plugin storage. Tasks themselves live only in the current session.

**Two technical details, stated honestly:**
1. To recognize the desktop app's `update_plan`, this plugin registers a handler that runs on every tool call. It only looks at the tool's name; anything other than the task tools above is passed through unchanged, and the content of other tools is not read.
2. The code does not change the system prompt (Claude Code skips a user plugin's `prompt.compose` hook, so the earlier handler that never ran has been removed). What reminds Claude to use `set_tasks` is the `prompt.submit` handler, which attaches the same fixed sentence next to each prompt as hidden context for the model. It adds only that constant text; it never reads or changes what you typed. If you're uneasy, you can delete that handler without affecting anything else, except that Claude will be less likely to report progress on its own.

## Troubleshooting

- **No panel at all**: first type `/task-progress demo`. If it appears, the mod works and there's just no task data right now; if not, run `/reload-plugins` and check that `claude plugin list` shows `task-progress`.
- **You typed it in Claude chat (claude.ai or the desktop app's Chat tab)**: the plugin loads only in Claude Code sessions, not the chat interface. Switch to the desktop app's **Code** tab.
- **`⏸` or the hatching shows as boxes, or widths are off**: your terminal font is missing glyphs. Switch to a font that supports them, or set `iconSet` to `minimal` and `barStyle` to `blocks`.
- **An update "didn't take"**: type `/task-progress version`. It shows which of the three is behind: GitHub newer than this computer → `/task-progress update`; installed newer than this session → `/reload-plugins`. If `/task-progress update` names the step that failed (for example the marketplace could not be fetched), fix that and run it again.
- **You see `task-progress: This mod reloaded after a change to its files.`**: this is Claude Code's normal notice after you edit the mod's files.

## Tested environment

Windows 11; the Claude Code terminal (CLI) and the Claude desktop app's Code tab, both working on two machines (home and office). `solid` (terminal) and `candy` (desktop) have been confirmed visually on screen. `stripes`, `glossy`, `neon`, the other character styles, and `emoji`, `circles`, `minimal`, `compact`, `header`, `dashed` have only passed type checks and SVG format checks and have not each been viewed on screen. The VS Code extension (Windows): the one-line layout of 0.2.33 was checked in a browser against the layout rules of extension 2.1.353 (the same simulation reproduces the 0.2.32 screenshot) and has not been viewed in the extension itself yet. macOS and Linux are untested. If you hit a problem, please open an issue with a screenshot.

## File layout

```
.claude-plugin/plugin.json        # plugin info and userConfig options
.claude-plugin/marketplace.json   # lets this repo be installed as a marketplace
hooks/hooks.json                  # points to the hooks module
hooks/register.tsx                # the mod itself
scripts/release.sh                # one-command release (tests, bump, push, check GitHub, update this computer)
scripts/screenshots/              # makes the README pictures from what the plugin itself draws (node scripts/screenshots/build.mjs)
skills/track-progress/SKILL.md    # tells Claude to report with set_tasks
types/index.d.ts                  # state type declarations
docs/                             # this guide, the release notes, and the README pictures (one folder per language)
```
