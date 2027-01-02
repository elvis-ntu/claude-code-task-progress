# Release notes

**English** · [繁體中文](release-notes.zh-TW.md) · [Back to the README](../README.md)

What changed in each version, newest first. To see which version you have, type `/task-progress version` in Claude Code; to update, type `/task-progress update`, then `/reload-plugins`.

## 0.2.41 — 2027-01-02

- Fixed: a background agent that has finished now leaves the panel the moment it hands back its report, even in the middle of a reply. The check added in 0.2.40 never ran outside the tests, so the row kept spinning and it looked as if there was still something to wait for.

## 0.2.40 — 2026-12-31

- When Claude waits for your answer while background work is still running, the badge says both: amber "⏸ Waiting for your reply" followed by blue "◐ 2 still running in background". Only the question needs you; the background work does not. The closing line, the panel's title row and the line shown while the panel is collapsed all do this.
- Fixed: background work that has finished no longer stays on the panel, still spinning. Before, when it finished while Claude was in the middle of a reply, the panel never heard about it and kept the row; now the panel checks against Claude Code's own list each time a reply ends.
- Fixed: with the panel collapsed, a question asked while background work runs now reads "Waiting for your reply"; before, the line showed only the moving block.

## 0.2.39 — 2026-12-31

- Fixed: a refused call that Claude then redid and got through no longer counts as blocked. Before, when a project hook refused a call once and the same edit went through on the next try, the closing line still read orange "⚠ Not finished, waiting for you", although there was nothing for you to do.
- Fixed: when Claude starts background work after a refused call and it is still running, the closing line reads blue "◐ Still working: … (background)" instead of waiting for you. Claude has not stopped and goes on by itself when the work reports back.

## 0.2.38 — 2026-12-26

- "Not finished" now says whose turn it is: the badge reads "⚠ Not finished, waiting for you", and the step says to reply "continue". Claude has stopped at that point and will not go on by itself.
- Fixed: a finished step is no longer marked not done because the reply closes with a "not yet" about something else.
- Added these release notes; the top of the README now states the latest version.

## 0.2.37 — 2026-12-26

- See what is running in the background: each background command or agent gets a row with what it is for, how many items it has done (12/45), how long it has run and roughly how long is left.
- Fixed: a reply whose background work is still running no longer gets the green "✔ Done" badge; it gets a blue "◐ Still working: … (background)" instead.
- Background commands run with PowerShell are tracked too; before, only Bash was.
- To show how far a background command is, the plugin reads the end of its output, on your computer only; turn it off with the new `backgroundOutput` option.

## 0.2.36 — 2026-12-23

- The language option takes `jp` and `kr` for Japanese and Korean; `ja` and `ko` still work.
- The README is now a short introduction in five languages, the full reference moved to `docs/guide`, and all pictures are new.

## 0.2.35 — 2026-12-23

- While the panel is hidden, a yellow line under the prompt shows whether Claude is still working; turn it off with the new `collapsedLine` option.
- Fixed: the "⏸ Waiting for your reply" badge no longer leaves a small amber block at the start of the next row.

## 0.2.34 — 2026-12-23

- Fixed: when a reply closes with a question about something else, the finished step is ticked instead of sitting at 0%.

## 0.2.33 — 2026-12-23

- Fixed: in a narrow panel in the VS Code extension, each task takes one line; its time is no longer pushed onto the next.

## 0.2.32 — 2026-12-19

- Fixed: in VS Code's terminal, full-width punctuation in a task's name no longer shifts the bar and time after it.

## 0.2.31 — 2026-12-17

- Old versions are removed from your computer after an update; `/task-progress clean` does it by hand, and the new `cleanOld` option turns it off.

## 0.2.30 — 2026-12-17

- Fixed: a step is no longer ticked when a tool call in it was blocked or the reply says work is left; the badge is an orange "⚠ Not finished".

## 0.2.29 — 2026-12-17

- The plugin checks its own version and tells you what to type when it is out of date; the new `updateCheck` option turns it off.
- Added `/task-progress version` and `/task-progress update`.

## 0.2.28 — 2026-12-17

- Fixed: the badge at the end of a reply sits on the same row as Claude Code's own line.
- Fixed: when a reply ends on a question, the step waiting for your answer is no longer ticked.

## 0.2.27 — 2026-12-17

- The line that closes each reply gets a colored badge, so even a plain chat reply shows that it has ended and how; the new `turnBadge` option turns it off.

## 0.2.26 — 2026-12-17

- When Claude tries to use a tool before listing any task, it is asked to report first, so the panel shows up when it should; the new `requireReport` option turns it off.
- "Waiting for your reply" also shows when there are no tasks.

## 0.2.25 — 2026-12-17

- Steps that turned out not to be needed are marked "skipped" and no longer count as unfinished.

## 0.2.24 — 2026-12-17

- Claude is asked to end on a question when it needs an answer or something from you, so that "Waiting for your reply" appears.

## 0.2.23 — 2026-12-17

- While Claude waits for you (a question, a plan to approve, a permission), the panel stops its timer and shows "⏸ Waiting for your reply".

## 0.2.22 — 2026-12-17

- Fixed: a background agent left over from an earlier step no longer keeps later steps in progress forever.

## 0.2.21 — 2026-12-16

- Fixed: sending a message while Claude is still replying no longer empties the panel.

## 0.2.20 — 2026-12-16

- Six more panel languages: Simplified Chinese, Japanese, Korean, Spanish, German and French, picked automatically.

## 0.2.19 — 2026-12-16

- Reminders that only Claude reads are always in English, about half the tokens of Chinese.

## 0.2.18 — 2026-12-16

- A shorter reminder with each prompt, which saves tokens.
- The last step is completed automatically when a reply ends; if the reply was interrupted, it is marked "interrupted" instead.

## 0.2.17 — 2026-12-16

- The panel keeps moving when Claude has not reported for a while: the icon spins and the tools used are counted.
- Claude is reminded once when it has not reported for too long.

## 0.2.16 — 2026-12-16

- When a tool runs for more than 10 seconds, the panel says which one and for how long.
- A task finished together with the one above says so instead of showing a false 0 seconds.

## 0.2.15 — 2026-12-13

- Fixed: bars stay aligned in a narrow panel.

## 0.2.14 — 2026-12-11

- The "All done" badge is now blue text on green, which is easier to read.

## 0.2.13 — 2026-12-11

- When everything is done, a green "All done" badge shows the total time; when something is left, the panel says so.
- Fixed: the animation no longer keeps running after everything is done.

## 0.2.12 — 2026-12-10

- Added `/task-progress saver status`, which shows whether token-saver mode is on.

## 0.2.11 — 2026-12-10

- The animation keeps moving while Claude waits on background commands or agents, and their finish notices no longer clear the tasks.

## 0.2.10 — 2026-11-28

- Fixed: the plugin failed to load in 0.2.9.

## 0.2.9 — 2026-11-28

- Claude reports after each step, so the bar no longer jumps from 0% to 100%.
- The panel shows how many tools have been used.

## 0.2.8 — 2026-11-27

- Claude is asked to list every step at the start and update when it moves to the next.

## 0.2.7 — 2026-11-27

- Tasks not yet marked done are settled when a reply ends.
- Fixed: a task marked done directly no longer shows 0 seconds.

## 0.2.5 — 2026-11-25

- Claude is told how to count the total, so a bar no longer sits at 0/22 and then jumps to the end.

## 0.2.4 — 2026-11-25

- Times are shown to the second.

## 0.2.3 — 2026-11-25

- Bars in the desktop app are drawn as graphics.
- Added `/task-progress list`, which prints every task; the panel scrolls when there are many.

## 0.2.1 — 2026-11-25

- The panel shrinks when there is little room instead of being cut off.

## 0.2.0 — 2026-11-25

- The panel speaks English and Traditional Chinese, with a language option.

## 0.1.2 — 2026-11-25

- Claude is asked to report progress whenever it uses tools, even for one step.

## 0.1.1 — 2026-11-25

- A short reminder with each prompt asks Claude to report progress.
- Percentages come from real counts; added token-saver mode.

## 0.1.0 — 2026-11-24

- First version: a live progress panel above the prompt with a bar for every task, 10 bar styles, and a choice of icons, layouts and colors.

There is no 0.2.2 or 0.2.6.
