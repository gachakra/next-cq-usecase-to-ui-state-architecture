import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url))
const travelPlanSource = 'contexts/TravelPlanner/kernel/TravelPlan'

test('旅行プラン一覧の Application は Read 契約に依存し、React や開発用モジュールを参照しない', () => {
  const { files, packages } = importGraph([`${travelPlanSource}/usecases/TravelPlanListUseCase.ts`])

  assert.ok(files.has(`${travelPlanSource}/usecases/TravelPlanRepository.ts`))
  assert.ok(files.has(`${travelPlanSource}/usecases/TravelPlanSummary.ts`))
  assert.ok([...files].every((file) => file.startsWith(`${travelPlanSource}/usecases/`) || file.startsWith('query/')))
  assert.deepEqual([...packages], [])
})

test('通常のページと Composition は HTTP Repository を使用し、テスト用やサーバー専用処理を含まない', () => {
  const { files } = importGraph([
    'app/(pages)/page.tsx',
    'app/(pages)/travel-plans/page.tsx',
  ])

  assert.ok(files.has(`${travelPlanSource}/infrastructure/repositories/TravelPlanHttpRepository.ts`))
  assert.equal([...files].some((file) => file.startsWith('dev/')
      || file.startsWith('server/')
      || file.startsWith('app/(test-pages)/')
      || file.includes('/testing/')), false)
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
