import { TravelPlanRepositoryError } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError'
import { TravelPlanCreateUseCaseError } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanCreateUseCaseError'
import { RepositoryErrorTranslation } from '@/framework/error/RepositoryErrorTranslation'
import { UseCaseErrorTranslation } from '@/framework/error/UseCaseErrorTranslation'
import { AppError } from '@/framework/error/AppError'

// 実行せず型検証する。Converterの静的な型と標準Method Decoratorのthis/引数/戻り値を固定する。
class CheckedErrorDecoratorUse {
  public constructor(private readonly prefix: string) {}

  @UseCaseErrorTranslation(TravelPlanCreateUseCaseError.from)
  public async find(id: string, multiplier: number): Promise<string> {
    return this.prefix + id.repeat(multiplier)
  }

  @RepositoryErrorTranslation(TravelPlanRepositoryError.from)
  public async fetch(id: string): Promise<string> {
    return this.prefix + id
  }

  // @ts-expect-error Repository ErrorをUseCase Errorへ変換する関数には指定できない。
  @UseCaseErrorTranslation(TravelPlanRepositoryError.from)
  public async wrongUseCase(): Promise<void> {}

  // @ts-expect-error UseCase ErrorをRepository Errorへ変換する関数には指定できない。
  @RepositoryErrorTranslation(TravelPlanCreateUseCaseError.from)
  public async wrongRepository(): Promise<void> {}

  // @ts-expect-error AppErrorへの変換だけではUseCase Errorのnominal契約を満たさない。
  @UseCaseErrorTranslation((error: unknown): AppError => TravelPlanCreateUseCaseError.from(error))
  public async tooBroad(): Promise<void> {}
  // @ts-expect-error UseCase Error Translation は getter に適用できない。
  @UseCaseErrorTranslation(TravelPlanCreateUseCaseError.from)
  public get useCaseGetter(): string {
    return this.prefix
  }

  // @ts-expect-error UseCase Error Translation は setter に適用できない。
  @UseCaseErrorTranslation(TravelPlanCreateUseCaseError.from)
  public set useCaseSetter(value: string) {
    void value
  }

  // @ts-expect-error Repository Error Translation は getter に適用できない。
  @RepositoryErrorTranslation(TravelPlanRepositoryError.from)
  public get repositoryGetter(): string {
    return this.prefix
  }

  // @ts-expect-error Repository Error Translation は setter に適用できない。
  @RepositoryErrorTranslation(TravelPlanRepositoryError.from)
  public set repositorySetter(value: string) {
    void value
  }
}

void CheckedErrorDecoratorUse
