import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url))
const travelPlanSource = 'contexts/TravelPlanner/kernel/TravelPlan'
const presentationComponents = `${travelPlanSource}/presentation/components`

test('旅行プラン一覧の Application は Read 契約に依存し、React や開発用モジュールを参照しない', () => {
  const { files, packages } = importGraph([`${travelPlanSource}/usecases/TravelPlanListUseCase.ts`])

  assert.ok(files.has(`${travelPlanSource}/domain/repositories/TravelPlanRepository.ts`))
  assert.ok([...files].every((file) => file.startsWith(`${travelPlanSource}/domain/`)
      || file.startsWith(`${travelPlanSource}/usecases/`)
      || file.startsWith('query/')))
  assert.deepEqual([...packages], [])
})

test('Domain の Repository Contract と一覧データは Domain 内だけに依存する', () => {
  const { files, packages } = importGraph([`${travelPlanSource}/domain/repositories/TravelPlanRepository.ts`])

  assert.ok(files.has(`${travelPlanSource}/domain/TravelPlanSummary.ts`))
  assert.ok([...files].every((file) => file.startsWith(`${travelPlanSource}/domain/`)))
  assert.deepEqual([...packages], [])
})

test('通常のページと Composition は HTTP Repository を使用し、テスト用やサーバー専用処理を含まない', () => {
  const { files } = importGraph([
    'app/(pages)/page.tsx',
    'app/(pages)/travel-plans/page.tsx',
  ])

  assert.ok(files.has(`${travelPlanSource}/infrastructure/repositories/TravelPlanHttpApi.ts`))
  assert.equal([...files].some((file) => file.startsWith('dev/')
      || file.startsWith('server/')
      || file.startsWith('app/(test-pages)/')
      || file.includes('/testing/')), false)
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
  assert.ok(files.has(`${presentationComponents}/HomeJourney/HomeJourney.tsx`))
  assert.ok(files.has(`${presentationComponents}/PlanList/PlanList.tsx`))
  assert.ok(files.has('query/useQueryExecution.ts'))
  assert.equal([...files].some((file) => file.startsWith('server/')
      || file.endsWith('/TravelPlanHttpApi.ts')), false)
})

test('通常 API はサーバー専用 Fixture を使用し、Context の一覧モデルに依存しない', () => {
  const { files, packages } = importGraph(['app/(endpoints)/api/travel-plans/route.ts'])

  assert.ok(files.has('server/fixtures/travel-plans/travelPlanFixtures.ts'))
  assert.ok(packages.has('server-only'))
  assert.equal([...files].some((file) => file.startsWith(`${travelPlanSource}/`)), false)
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
