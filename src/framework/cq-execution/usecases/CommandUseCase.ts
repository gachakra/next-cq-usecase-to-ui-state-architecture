/**
 * 状態変更を行う Application Operation の契約。
 *
 * `Inputs` は各 UseCase が要求する位置引数の tuple とする。UseCase は命令的な
 * 入出力のみを持ち、pending / success / error の状態は CommandExecution が所有する。
 *
 * 型引数にデフォルトを設けない。契約を明示する箇所では引数なしの `[]` と結果なしの
 * `void` も記述し、型引数の省略を暗黙の「引数なし・結果なし」と解釈させない。
 * Factory 呼び出し時に型を推論することは妨げない。
 */
export interface CommandUseCase<Inputs extends unknown[], Output> {
  execute(...inputs: Inputs): Promise<Output>
}
