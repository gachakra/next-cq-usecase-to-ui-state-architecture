/**
 * Reactive lifecycle shared by QueryExecution and CommandExecution.
 */
export const ExecutionStatus = {
  Error:   'error',
  Idle:    'idle',
  Pending: 'pending',
  Success: 'success',
} as const

/**
 * Literal values exposed by the ExecutionStatus runtime namespace.
 */
export type ExecutionStatus =
    typeof ExecutionStatus[
        keyof typeof ExecutionStatus
        ]
