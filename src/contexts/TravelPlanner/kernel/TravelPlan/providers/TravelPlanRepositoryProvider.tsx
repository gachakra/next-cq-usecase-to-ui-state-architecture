import { createContext, type ReactNode, useContext } from 'react'
import type { TravelPlanRepository } from '../domain/repositories/TravelPlanRepository'

const TravelPlanRepositoryContext = createContext<TravelPlanRepository | null>(null)

export function TravelPlanRepositoryProvider({ repository, children }: {
  repository: TravelPlanRepository
  children: ReactNode
}) {

  return (
      <TravelPlanRepositoryContext value={repository}>
        {children}
      </TravelPlanRepositoryContext>
  )
}

export function useTravelPlanRepository(): TravelPlanRepository {
  const repository = useContext(TravelPlanRepositoryContext)
  if (repository === null) {
    throw new Error('旅行プランの取得元が設定されていません。')
  }
  return repository
}
