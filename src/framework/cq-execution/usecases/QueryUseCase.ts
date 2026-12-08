import type { QueryInvocationOptions } from './QueryInvocationOptions'

/**
 * 読み取りを行う命令的な Application Operation の契約。
 * 中断情報は呼び出し単位で受け取り、React の State や Execution lifecycle は所有しない。
 */
export interface QueryUseCase<Data> {
  execute(options?: QueryInvocationOptions): Promise<Data>
}
