import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url))
const travelPlanSource = 'contexts/TravelPlanner/kernel/TravelPlan'
const travelPlanUi = 'ui/components/TravelPlan'
const travelPlanComponents = [
  'HomeJourney/HomeJourney.tsx',
  'PlanList/PlanList.tsx',
  'PlanCard/PlanCard.tsx',
]
const loadingRegion = 'ui/parts/Loading/Region/LoadingRegion.tsx'
const loadingIndicator = 'ui/parts/Loading/Indicator/LoadingIndicator.tsx'

test('公開 UseCase Hook は React と共通 Provider を利用し、具象取得元に依存しない', () => {
  const provider = `${travelPlanSource}/providers/TravelPlanRepositoryProvider.tsx`
  const { files, packages } = importGraph([`${travelPlanSource}/usecases/useTravelPlanListUseCase.ts`])

  assert.ok(files.has(provider))
  assert.ok(files.has(`${travelPlanSource}/domain/repositories/TravelPlanRepository.ts`))
  assert.ok([...files].every((file) => file === provider
      || file.startsWith(`${travelPlanSource}/domain/`)
      || file.startsWith(`${travelPlanSource}/usecases/`)
      || file.startsWith('framework/cq-execution/usecases/')
      || file.startsWith('contexts/TravelPlanner/kernel/Place/domain/')
      || file.startsWith('contexts/TravelPlanner/shared/errors/')
      || file === 'framework/error/AppError.ts'
      || file.startsWith('support/')))
  assert.deepEqual([...packages].sort(), ['react', 'uuid'])
})

test('Create UseCase は DI / Domain / Error 契約に依存し、具象実行・通信機構を知らない', () => {
  const provider = `${travelPlanSource}/providers/TravelPlanRepositoryProvider.tsx`
  const entry = `${travelPlanSource}/usecases/useTravelPlanCreateUseCase.ts`
  const allowed = new Set([
    entry,
    provider,
    `${travelPlanSource}/usecases/dto/TravelPlanInput.ts`,
    `${travelPlanSource}/usecases/errors/TravelPlanCreateUseCaseError.ts`,
    `${travelPlanSource}/usecases/errors/TravelPlanUseCaseErrorDefinitions.ts`,
    // Nu の意味変換契約。具象 HTTP Repository や Schema 自体は許可しない。
    `${travelPlanSource}/infrastructure/errors/TravelPlanRepositoryError.ts`,
    'framework/cq-execution/usecases/CommandUseCase.ts',
    'framework/error/AppError.ts',
    'framework/error/UseCaseError.ts',
    'framework/error/UseCaseErrorOptions.ts',
    'framework/error/UseCaseErrorTranslation.ts',
    'framework/error/RepositoryError.ts',
    'framework/error/internal/ErrorTranslation.ts',
    'support/DateTime/DateTimes.ts',
    'support/DateTime/YmdFormat.ts',
    'support/Error/Errors.ts',
    'support/Object/Objects.ts',
    'support/String/Strings.ts',
    'support/Tracing/TraceId.ts',
    'support/Uuid/Uuids.ts',
    'support/Http/HttpStatus.ts',
    'support/Http/errors/ApiError.ts',
    'support/Http/errors/ApiRequestSchemaContractError.ts',
    'support/Http/errors/ApiResponseSchemaContractError.ts',
    'support/Http/errors/ApiResponseMappingError.ts',
    'support/Http/errors/HttpApiError.ts',
  ])
  const { files, packages } = importGraph([entry])
  for (const file of [
    provider,
    `${travelPlanSource}/domain/repositories/TravelPlanRepository.ts`,
    `${travelPlanSource}/domain/entities/TravelPlan.ts`,
    `${travelPlanSource}/usecases/errors/TravelPlanCreateUseCaseError.ts`,
    `${travelPlanSource}/infrastructure/errors/TravelPlanRepositoryError.ts`,
    'framework/cq-execution/usecases/CommandUseCase.ts',
    'framework/error/UseCaseErrorTranslation.ts',
  ]) {
    assert.ok(files.has(file), '必須依存がない: ' + file)
  }
  const unexpected = [...files].filter(file => !allowed.has(file)
      && !file.startsWith(`${travelPlanSource}/domain/`)
      && !file.startsWith('contexts/TravelPlanner/kernel/Place/domain/')
      && file !== 'contexts/TravelPlanner/shared/errors/DomainInvariantError.ts')
  assert.deepEqual(unexpected, [])
  // Zod は technical Error の type-only dependency。fetch や Next への依存は許可しない。
  assert.deepEqual([...packages].sort(), ['react', 'uuid', 'zod'])
})

test('Query Execution は特定の Context や UI へ依存しない', () => {
  const queryRoot = 'framework/cq-execution/query/'
  const useCaseRoot = 'framework/cq-execution/usecases/'
  const { files, packages } = importGraph([`${queryRoot}useQueryExecution.ts`])

  assert.ok(files.has(`${queryRoot}QueryExecution.ts`))
  assert.ok(files.has(`${useCaseRoot}QueryUseCase.ts`))
  assert.ok(files.has(`${useCaseRoot}QueryInvocationOptions.ts`))
  assert.ok([...files].every((file) => file.startsWith(queryRoot) || file.startsWith(useCaseRoot)))
  assert.deepEqual([...packages], ['react'])
})

test('QueryUseCase 契約は Execution や React に依存しない', () => {
  const root = 'framework/cq-execution/usecases/'
  const { files, packages } = importGraph([`${root}QueryUseCase.ts`])

  assert.deepEqual([...files].sort(), [`${root}QueryInvocationOptions.ts`, `${root}QueryUseCase.ts`])
  assert.deepEqual([...packages], [])
})

test('Domain の Repository Contract と一覧データは Domain 内だけに依存する', () => {
  const { files, packages } = importGraph([`${travelPlanSource}/domain/repositories/TravelPlanRepository.ts`])

  assert.ok(files.has(`${travelPlanSource}/domain/TravelPlanSummary.ts`))
  assert.ok([...files].every((file) => file.startsWith(`${travelPlanSource}/domain/`)
      || file.startsWith('contexts/TravelPlanner/kernel/Place/domain/')
      || file.startsWith('contexts/TravelPlanner/shared/errors/')
      || file === 'framework/error/AppError.ts'
      || file.startsWith('support/')))
  assert.deepEqual([...packages], ['uuid'])
})

test('TravelPlan Context のモジュールから UI へ逆依存しない', () => {
  const entries = readdirSync(resolve(sourceRoot, travelPlanSource), { recursive: true })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => `${travelPlanSource}/${file}`)
  const { files } = importGraph(entries)

  assert.deepEqual([...files].filter((file) => file.startsWith('ui/')), [])
})

test('Home の selector は Domain と Presentation の純粋な計算だけを利用する', () => {
  const entry = `${travelPlanSource}/presentation/selectors/selectHomeJourneyPlans.ts`
  const { files, packages } = importGraph([entry])
  assert.ok(files.has(`${travelPlanSource}/domain/statuses/TravelPlanTemporalStatus.ts`))
  // importGraph は type-only import も辿る。TravelPlanContent の title 型から
  // Domain invariant / AppError の純粋な契約へ到達するが、Selector が
  // HTTP・Infrastructure・React runtime を参照することは許可しない。
  const domainErrorDependencies = new Set([
    'contexts/TravelPlanner/shared/errors/DomainInvariantError.ts',
    'framework/error/AppError.ts',
    'support/Tracing/TraceId.ts',
    'support/String/Strings.ts',
  ])
  assert.ok([...files].every(file => file === entry
      || file.startsWith(`${travelPlanSource}/domain/`)
      || file.startsWith('contexts/TravelPlanner/kernel/Place/domain/')
      || domainErrorDependencies.has(file)))
  assert.deepEqual([...packages], [])
})

test('PlanCreateDraft は React や DOM から独立した Presentation の編集 Model', () => {
  const draft = `${travelPlanSource}/presentation/view-models/PlanCreateDraft.ts`
  const { files, packages } = importGraph([draft])
  assert.ok(files.has(`${travelPlanSource}/presentation/view-models/TravelPlanContentForm.ts`))
  assert.ok([...files].every(file => !file.startsWith('ui/')
      && !file.includes('/providers/')
      && !file.includes('/infrastructure/')
      && !file.startsWith('framework/cq-execution/')))
  assert.ok(!packages.has('react') && ![...packages].some(name => name.startsWith('next/')))
})

test('通常ページは HTTP Provider を使用し、テスト用やサーバー専用処理を含まない', () => {
  const { files } = importGraph([
    'app/(pages)/page.tsx',
    'app/(pages)/travel-plans/page.tsx',
  ])

  assert.ok(files.has(`${travelPlanSource}/infrastructure/repositories/TravelPlanHttpApi.ts`))
  assert.ok(files.has(`${travelPlanSource}/providers/TravelPlanHttpApiProvider.tsx`))
  assert.ok(travelPlanComponents.every((file) => files.has(`${travelPlanUi}/${file}`)))
  assert.ok(files.has(loadingRegion))
  assert.equal([...files].some((file) => file.startsWith('dev/')
      || file.startsWith('server/')
      || file.startsWith('app/(test-pages)/')
      || file.includes('/testing/')), false)
})

test('Create Route は HTTP を構成し、Create UI は UseCase と Execution の契約を利用する', () => {
  const screen = `${travelPlanUi}/PlanCreate/PlanCreate.tsx`
  const provider = `${travelPlanSource}/providers/TravelPlanHttpApiProvider.tsx`
  const repository = `${travelPlanSource}/infrastructure/repositories/TravelPlanHttpApi.ts`
  const { files } = importGraph(['app/(pages)/travel-plans/new/page.tsx'])

  for (const dependency of [
    screen,
    `${travelPlanSource}/presentation/view-models/PlanCreateDraft.ts`,
    provider,
    repository,
    `${travelPlanSource}/usecases/useTravelPlanCreateUseCase.ts`,
    'framework/cq-execution/command/useCommandExecution.ts',
    'framework/cq-execution/command/useCommandWatcher.ts',
    'ui/parts/Loading/BlockingDialog/BlockingLoadingDialog.tsx',
  ]) {
    assert.ok(files.has(dependency), '必須依存がない: ' + dependency)
  }
  assert.equal([...files].some(file => file.startsWith('server/')
      || file.startsWith('dev/')
      || file.startsWith('app/(test-pages)/')
      || file.includes('/testing/')), false)

  const ui = importGraph([screen]).files
  assert.ok(!ui.has(provider))
  assert.ok(!ui.has(repository))
})

test('Proxy からはルーティング用の情報だけを参照する', () => {
  const { files, packages } = importGraph(['proxy.ts'])

  assert.deepEqual([...files].sort(), ['app/(test-pages)/travelPlanTestRoutes.ts', 'proxy.ts'])
  assert.deepEqual([...packages], ['next/server'])
})

test('テストページは Fake を使い、通常データのサーバー Fixture を参照せずに既存 UI を再利用する', () => {
  const { files } = importGraph([
    'app/(test-pages)/%5F_test/home/page.tsx',
    'app/(test-pages)/%5F_test/travel-plans/page.tsx',
  ])

  assert.ok(files.has(`${travelPlanSource}/infrastructure/repositories/testing/TravelPlanFakeDataSource.ts`))
  assert.ok(files.has(`${travelPlanSource}/providers/testing/TravelPlanFakeDataSourceProvider.tsx`))
  assert.ok(travelPlanComponents.every((file) => files.has(`${travelPlanUi}/${file}`)))
  assert.ok(files.has(loadingRegion))
  assert.ok(files.has('framework/cq-execution/query/useQueryExecution.ts'))
  assert.equal([...files].some((file) => file.startsWith('server/')
      || file.endsWith('/TravelPlanHttpApi.ts')), false)
})

test('Home / List / Create は UI feedback の Toast API を介して通知を発行する', () => {
  const toast = 'ui/support/feedback/Toast.ts'
  for (const entry of [
    'HomeJourney/HomeJourney.tsx',
    'PlanList/PlanList.tsx',
    'PlanCreate/PlanCreate.tsx',
  ]) {
    const screen = `${travelPlanUi}/${entry}`
    const { files } = importGraph([screen])
    assert.ok(files.has(toast))
    const source = readFileSync(resolve(sourceRoot, screen), 'utf8')
    assert.ok(!ts.preProcessFile(source, true).importedFiles.some(file => file.fileName === 'react-toastify'))
  }

  const { files, packages } = importGraph([toast])
  assert.ok(files.has('ui/support/feedback/NotificationClose.tsx'))
  assert.ok([...files].every(file => file.startsWith('ui/support/feedback/')
      || file === 'ui/support/interaction/focusAndReveal.ts'))
  assert.deepEqual([...packages].sort(), ['react', 'react-toastify'])
})

test('App Router の共有 Layout は Shell と共有 feedback を利用する', () => {
  const shell = 'ui/layouts/Shell/'
  const { files } = importGraph(['app/layout.tsx'])

  assert.ok(files.has(`${shell}Shell.tsx`))
  assert.ok(files.has(`${shell}Header.tsx`))
  assert.ok(files.has(`${shell}headerId.ts`))
  assert.ok(files.has(`${shell}Shell.module.css`))
  assert.ok(files.has(`${shell}Navigation.tsx`))
  assert.ok(files.has('app/_composition/createNavigation.tsx'))
  assert.ok(files.has('ui/support/feedback/ToastContainerOptions.ts'))
  assert.equal([...files].some((file) => file.startsWith('components/')), false)
})

test('共有 Header / Shell と通常 Navigation は開発用 Test Harness に依存しない', () => {
  const shell = 'ui/layouts/Shell/'
  const header = `${shell}Header.tsx`
  const { files } = importGraph([`${shell}Shell.tsx`, `${shell}Navigation.tsx`])

  assert.ok(files.has(header))
  assert.ok(files.has(`${shell}NavigationLinks.tsx`))
  assert.ok([...files].every((file) => file.startsWith(shell) || file.startsWith('ui/support/feedback/')
      || file === 'ui/support/interaction/focusAndReveal.ts'
      || file === 'ui/support/navigation/RoutePath.ts'))

  for (const file of [header, `${shell}Shell.tsx`, `${shell}Navigation.tsx`, `${shell}NavigationLinks.tsx`]) {
    const source = readFileSync(resolve(sourceRoot, file), 'utf8')
    assert.doesNotMatch(source, /process\.env|useSearchParams|__test|[?&]test=/)
  }

  const links = readFileSync(resolve(sourceRoot, `${shell}NavigationLinks.tsx`), 'utf8')
  assert.match(links, /href=\{RoutePath\.TravelPlanList\}/)
})

test('開発用 Navigation は通常の描画と Test Route の変換だけを利用する', () => {
  const { files, packages } = importGraph(['app/(test-pages)/TestNavigation.tsx'])

  assert.ok(files.has('app/(test-pages)/travelPlanTestRoutes.ts'))
  assert.ok(files.has('ui/layouts/Shell/NavigationLinks.tsx'))
  assert.ok([...files].every((file) => file.startsWith('app/(test-pages)/')
      || file.startsWith('ui/layouts/Shell/')
      || file === 'ui/support/navigation/RoutePath.ts'))
  assert.deepEqual([...packages].sort(), ['next/link', 'next/navigation'])
})

test('汎用 Loading UI はアプリの画面や業務コンテキストを参照しない', () => {
  const { files, packages } = importGraph([loadingRegion, 'ui/parts/Loading/BlockingDialog/BlockingLoadingDialog.tsx'])

  assert.ok(files.has(loadingIndicator))
  assert.ok(files.has('ui/parts/Loading/Region/LoadingContent.tsx'))
  assert.ok([...files].every((file) => file.startsWith('ui/parts/Loading/')))
  const content = importGraph(['ui/parts/Loading/Region/LoadingContent.tsx'])
  assert.deepEqual([...content.files], ['ui/parts/Loading/Region/LoadingContent.tsx'])
  assert.deepEqual([...content.packages], ['react'])
  assert.deepEqual([...packages], ['react'])
})

test('通常 API はサーバー専用 Fixture を使用し、Context の一覧モデルに依存しない', () => {
  const { files, packages } = importGraph(['app/(endpoints)/api/travel-plans/route.ts'])

  assert.ok(files.has('server/fixtures/travel-plans/travelPlanFixtures.ts'))
  assert.ok(packages.has('server-only'))
  assert.equal([...files].some((file) => file.startsWith(`${travelPlanSource}/`)), false)
})

test('Detail の通常 Route は既存 HTTP / Query / Presentation を使い、Server 保存元を Client へ持ち込まない', () => {
  const { files } = importGraph(['app/(pages)/travel-plans/[id]/page.tsx'])
  for (const dependency of [
    `${travelPlanSource}/domain/ids/TravelPlanId.ts`,
    `${travelPlanSource}/usecases/useTravelPlanFindUseCase.ts`,
    `${travelPlanSource}/infrastructure/repositories/TravelPlanHttpApi.ts`,
    `${travelPlanSource}/presentation/view-models/PlanDetailOverview.ts`,
    'framework/cq-execution/query/useQueryExecution.ts',
    'framework/cq-execution/query/useQueryWatcher.ts',
    'ui/support/interaction/useQueryRefreshFocus.ts',
    'ui/support/date/useTodayYmd.ts',
    loadingRegion,
  ]) {
    assert.ok(files.has(dependency), dependency)
  }
  assert.ok(![...files].some(file => file.startsWith('server/') || file.includes('/testing/')))
  const endpoint = importGraph(['app/(endpoints)/api/travel-plans/[id]/route.ts'])
  assert.ok(endpoint.files.has('server/contexts/TravelPlanner/persistence/TravelPlanStore.ts'))
  assert.ok(![...endpoint.files].some(file => file.startsWith('contexts/') || file.startsWith('ui/')))
  const presentation = importGraph([`${travelPlanSource}/presentation/view-models/PlanDetailOverview.ts`])
  assert.ok(!presentation.packages.has('react'))
  assert.ok(![...presentation.files].some(file => file.startsWith('ui/') || file.includes('/infrastructure/')))
})

function importGraph(entries) {
  const files = new Set()
  const packages = new Set()

  function visit(file) {
    const name = relative(sourceRoot, file).split(sep).join('/')
    if (files.has(name)) {
      return
    }
    files.add(name)

    if (!/\.tsx?$/.test(file)) {
      return
    }
    const source = ts.preProcessFile(readFileSync(file, 'utf8'), true)
    for (const { fileName } of source.importedFiles) {
      if (fileName.startsWith('.') || fileName.startsWith('@/')) {
        const base = fileName.startsWith('@/') ? resolve(sourceRoot, fileName.slice(2)) : resolve(dirname(file), fileName)
        const dependency = [base, base + '.ts', base + '.tsx']
            .find((candidate) => statSync(candidate, { throwIfNoEntry: false })?.isFile())
        assert.ok(dependency, `未解決の import: ${name} -> ${fileName}`)
        visit(dependency)
      }
      else {
        packages.add(fileName)
      }
    }
  }

  for (const file of entries) {
    visit(resolve(sourceRoot, file))
  }
  return { files, packages }
}
