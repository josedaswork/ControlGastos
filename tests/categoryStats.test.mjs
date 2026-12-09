import test from 'node:test'
import assert from 'node:assert/strict'

const { buildCategoryStats, getMonthRanking, describeHabitualDays } = await import('../src/lib/categoryStats.js')

const months = {
  Noviembre: [
    { category: 'Super', amount: 40, date: '2026-11-07' }, // sábado, semana 1
    { category: 'Bar', amount: 10 },
  ],
  Diciembre: [
    { category: 'Super', amount: 60, date: '2026-12-05' }, // sábado, semana 1
    { category: 'Super', amount: '20,5', date: '2026-12-06' }, // domingo, semana 1
    { category: 'Bar', amount: 30, date: '2026-12-16' }, // miércoles, semana 3
    { category: ' ', amount: 5 },
    { category: 'Bar', amount: 0 },
  ],
}

test('agrupa por categoría y mes y calcula la media sobre los meses con gastos', () => {
  const stats = buildCategoryStats(months)
  assert.equal(stats.activeMonths, 2)
  assert.equal(stats.grandTotal, 165.5)

  const superCat = stats.categories[0]
  assert.equal(superCat.name, 'Super')
  assert.equal(superCat.total, 120.5)
  assert.equal(superCat.byMonth[10], 40)
  assert.equal(superCat.byMonth[11], 80.5)
  assert.equal(superCat.avgPerMonth, 60.25)
  assert.equal(superCat.count, 3)

  // Gastos sin categoría van a "General"; importes 0 se ignoran
  assert.equal(stats.categories.find((c) => c.name === 'General').total, 5)
  assert.equal(stats.categories.find((c) => c.name === 'Bar').count, 2)
})

test('ranking del mes con porcentajes y media mensual', () => {
  const stats = buildCategoryStats(months)
  const dec = getMonthRanking(stats, 11)
  assert.deepEqual(dec.map((r) => r.name), ['Super', 'Bar', 'General'])
  assert.equal(Math.round(dec[0].share * 1000) / 1000, Math.round((80.5 / 115.5) * 1000) / 1000)

  const avg = getMonthRanking(stats, null)
  assert.equal(avg[0].amount, 60.25)
})

test('días habituales: día de la semana, fin de semana y semana del mes solo con gastos fechados', () => {
  const stats = buildCategoryStats(months)
  const superCat = stats.categories.find((c) => c.name === 'Super')
  assert.equal(superCat.datedCount, 3)
  assert.equal(superCat.topWeekday, 5) // sábado (lunes = 0)
  assert.equal(superCat.topWeek, 1)
  assert.equal(superCat.weekendShare, 1)
  assert.match(describeHabitualDays(superCat), /sábados.*fin de semana.*semana 1/)

  const bar = stats.categories.find((c) => c.name === 'Bar')
  assert.equal(bar.datedCount, 1)
  assert.equal(describeHabitualDays(stats.categories.find((c) => c.name === 'General')), null)
})

test('con empates no se elige un día arbitrario', () => {
  const stats = buildCategoryStats({
    Diciembre: [
      { category: 'Ocio', amount: 10, date: '2026-12-07' }, // lunes, semana 1
      { category: 'Ocio', amount: 10, date: '2026-12-10' }, // jueves, semana 2
      { category: 'Ocio', amount: 10, date: '2026-12-19' }, // sábado, semana 3
    ],
  })
  const ocio = stats.categories[0]
  assert.deepEqual(ocio.topWeekdays, [0, 3, 5])
  assert.equal(ocio.topWeekday, null)
  assert.equal(ocio.topWeek, null)
  assert.equal(describeHabitualDays(ocio), 'en días variados de la semana')

  const two = buildCategoryStats({ Diciembre: [{ category: 'Bar', amount: 5, date: '2026-12-11' }, { category: 'Bar', amount: 5, date: '2026-12-12' }] })
  assert.match(describeHabitualDays(two.categories[0]), /^sobre todo los viernes y sábados y más en la semana 2/)
})
