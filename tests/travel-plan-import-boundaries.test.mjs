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

test('通常の Home、Plan List、Loading の依存に開発用モジュールを含まない', () => {
  const { files } = importGraph([
    `${travelPlanSource}/presentation/HomeJourney.tsx`,
    `${travelPlanSource}/presentation/PlanList.tsx`,
    `${travelPlanSource}/presentation/TravelPlanLoadingRegion.tsx`,
  ])

  assert.equal([...files].some((file) => file.startsWith('dev/')), false)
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
