const planListPreviewScenarios = ['normal', 'empty', 'error', 'refresh-error'] as const

export type PlanListPreviewScenario = (typeof planListPreviewScenarios)[number]

export function isPlanListPreviewScenario(value: unknown): value is PlanListPreviewScenario {

  return planListPreviewScenarios
      .some((scenario) => scenario === value)
}
