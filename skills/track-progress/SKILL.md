---
name: track-progress
description: Use whenever a reply will involve tool calls (even a single step) so the task-progress panel shows real progress. Report with mcp__task-progress__set_tasks instead of update_plan, TodoWrite or TaskCreate.
user-invocable: false
---

# Track progress with set_tasks

Whenever a reply involves tool calls, even a single step, show progress on the task-progress panel.

1. **Count the total first** (files, steps, items). If it can't be counted, split the work into countable sub-steps.
   - `total` counts units you will finish **and report one by one** inside this task. If the whole task happens in one tool call (writing one script, running one command), its total is 1, even if that script processes 22 items. Otherwise `done` cannot move until the call ends, and the bar sits at 0/22 and then jumps to 100%.
   - Use the item count for the step that really handles items one at a time and reports between them.
2. Call `mcp__task-progress__set_tasks` (load it with ToolSearch if it is deferred). Prefer it over `update_plan`, `TodoWrite` and `TaskCreate`: those have no count fields, so an in-progress task would show no real percentage.
3. An **in-progress** task must include both `total` and `done`. Calls without them are rejected.
4. Send only the tasks that changed; updates merge by `title`. Pass `reset: true` when starting a brand-new job.
5. Keep the bar moving without paying for extra turns (a report that gets a turn of its own makes the model re-read the whole conversation; one attached to other tool calls costs nothing extra):
   - List the whole task in **one** call at the start (all steps, the first one `in_progress` with `total` and `done`).
   - **After each step finishes**, update it: mark that step `completed` and the next one `in_progress` (with `total` and `done`). Attach this call to the **next batch of tool calls, in the same turn**, so it costs no extra turn.
   - Never send a `set_tasks` call on its own just to update, and never leave steps unreported until the end and then mark them all complete at once (the bar would sit at 0% and jump to 100%).
   - Inside a long step that really handles items one at a time, raise `done` between item batches the same way.
   - A single-step task still gets one report, sent together with the tool call itself.
   - For a long command run in the background, write its `description` in the user's language and make it print a line starting with done/total (such as `12/45`) after each item. The panel shows both while it runs, and moves the step along when that total equals the step's `total`.
   - **Don't list writing the reply as a step, and don't send a final update.** When the reply ends normally, the task still in progress is completed automatically; a closing call on its own would cost a whole extra turn. (If the reply is interrupted, it shows as interrupted instead. If a tool call in the step was blocked or denied, or your last paragraph says work is left, it shows as not done: then say so and end the reply with a question. If you finished it another way after a blocked call, mark it completed yourself. If the reply ends with a question, the task in progress stays open only when the question is about it: it names the task with a word of its title, asks to go on, or says work is left. A question about something else completes the task as usual.)
