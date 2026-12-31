/** A background job the main session is waiting on (a background shell or agent) */
export type BackgroundJob = {
  id: string
  kind: 'shell' | 'agent'
  since: number
  /** What it does: the call's description, or the command's first line */
  label?: string
  /** Title of the task that was in progress when it was launched */
  step?: string
  /** A background shell's output file, read every few seconds while it runs */
  out?: string
  /** Size of the output file at the last read */
  size?: number
  /** The latest line it printed */
  last?: string
  /** Finished and total counts it printed (12/45), the percentage, and when `done` last changed */
  done?: number
  total?: number
  pct?: number
  at?: number
}

/** A tool the main session is running right now (shown once it has run a while) */
export type RunningTool = { id: number; tool: string; since: number }

/** When set_tasks was last called, how many tools ran since, and whether the model was already nudged in this gap */
export type LastUpdate = { at: number | null; tools: number; nudged?: boolean }

/** Claude is waiting on the person: the reply ended on a question, a question/plan tool is open, or a permission prompt is up */
export type AskState = { kind: 'question' | 'tool' | 'permission'; at: number }

/** How one main-loop turn ended, with its length (matched to the turn-duration line by durationMs): done, ended on a question to the person, stopped (interrupted, error, refusal), unfinished (a call was blocked or the reply says work is left), or background (answered, but background work this job launched is still running; `what` names it). `bg` is set on an `ask` ending while background work still runs: how many jobs, so the badge says both */
export type TurnEnding = { seq: number; durationMs: number; kind: 'done' | 'ask' | 'stopped' | 'unfinished' | 'background'; what?: string; bg?: number }

/** The last main-loop tool call this turn that was refused (a permission rule, auto mode's classifier, a hook): when, which tool, its tool_use_id when known,
 * and what it was aimed at (the file, or the command) when that can be told: the same tool getting through on the same target later lifts the block */
export type BlockedCall = { tool: string; at: number; id?: string; target?: string }

export type ProgressTask = {
  id?: string
  /** Real progress 0-99; only present for an in-progress task that reported counts */
  pct?: number
  /** Finished and total counts of an in-progress task (required by set_tasks) */
  done?: number
  total?: number
  title: string
  status: 'pending' | 'in_progress' | 'completed'
  startedAt: number | null
  doneAt: number | null
  /** Set at the end of a turn for a task that never started: the model forgot to report it */
  unsettled?: boolean
  /** Never started when a reply ended normally (not on a question): the plan changed and the step was not needed. Stored as completed so the job reads as done; not counted in percentages or the done count */
  skipped?: boolean
  /** Still in progress when the turn was interrupted (or ended on an error or refusal): not counted as done */
  interrupted?: boolean
  /** Still in progress when a reply ended normally, but not done: a call in it was blocked or denied ('blocked'), or the reply's last paragraph says work is left ('said'). Not counted as done */
  unfinished?: 'blocked' | 'said'
  /** Completed in the same update as another task (or without going through in_progress): no timing of its own */
  lumped?: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'task-progress': {
      tasks: ProgressTask[]
      turnStartedAt: number | null
      tick: number
      toolCount: number
      background: BackgroundJob[]
      running: RunningTool[]
      lastUpdate: LastUpdate
      ask: AskState | null
      endings: TurnEnding[]
      blocked: BlockedCall | null
      /** True while the person has collapsed the band above the prompt (the engine then draws only its own dim "plugin panel hidden" line) */
      collapsed: boolean
    }
  }
}
