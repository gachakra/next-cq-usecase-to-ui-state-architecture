/**
 * 一回の Query 呼び出しに付随する任意の中断情報。
 */
export type QueryInvocationOptions = { readonly signal?: AbortSignal }
