/**
 * Estadísticas de gastos variables por categoría a lo largo de los meses.
 * Entrada: { [mes]: [{ category, amount, date? }] } con nombres de mes en español.
 * Las fechas son opcionales: el análisis por días solo usa los gastos fechados.
 */
import { parseIsoDate, getWeekOfMonth } from './expenseDates.js'

export const STATS_MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
export const STATS_SHORT_MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
/** Lunes primero, como el calendario de la app. */
export const WEEKDAY_LABELS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
export const WEEKDAY_SHORT_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const WEEKDAY_PLURAL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos']

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

function toAmount(v) {
  return parseFloat(String(v ?? 0).replace(',', '.')) || 0
}

function cleanCategory(c) {
  return String(c || '').trim() || 'General'
}

function weekdayMondayFirst(iso) {
  const p = parseIsoDate(iso)
  if (!p) return null
  return (new Date(p.year, p.monthIndex, p.day).getDay() + 6) % 7
}

export function buildCategoryStats(monthsMap = {}) {
  const monthTotals = STATS_MONTHS.map(() => 0)
  const monthCounts = STATS_MONTHS.map(() => 0)
  const categories = new Map()

  const getCat = (name) => {
    if (!categories.has(name)) {
      categories.set(name, {
        name,
        total: 0,
        count: 0,
        byMonth: STATS_MONTHS.map(() => 0),
        countByMonth: STATS_MONTHS.map(() => 0),
        weekdayCount: [0, 0, 0, 0, 0, 0, 0],
        weekdayAmount: [0, 0, 0, 0, 0, 0, 0],
        weekCount: [0, 0, 0, 0],
        weekAmount: [0, 0, 0, 0],
        datedCount: 0,
      })
    }
    return categories.get(name)
  }

  STATS_MONTHS.forEach((month, mIdx) => {
    const list = Array.isArray(monthsMap?.[month]) ? monthsMap[month] : []
    list.forEach((e) => {
      if (!e) return
      const amount = toAmount(e.amount)
      if (amount <= 0) return
      const cat = getCat(cleanCategory(e.category))
      cat.total += amount
      cat.count++
      cat.byMonth[mIdx] += amount
      cat.countByMonth[mIdx]++
      monthTotals[mIdx] += amount
      monthCounts[mIdx]++

      const wd = weekdayMondayFirst(e.date)
      if (wd !== null) {
        cat.datedCount++
        cat.weekdayCount[wd]++
        cat.weekdayAmount[wd] += amount
        const w = getWeekOfMonth(e.date)
        cat.weekCount[w - 1]++
        cat.weekAmount[w - 1] += amount
      }
    })
  })

  const activeMonthIdx = monthTotals.map((t, i) => (t > 0 ? i : -1)).filter((i) => i >= 0)
  const activeMonths = activeMonthIdx.length

  const list = Array.from(categories.values())
    .map((c) => {
      const monthsWithSpend = c.byMonth.filter((v) => v > 0).length
      const maxWeekday = Math.max(...c.weekdayCount)
      const topWeekdays = c.datedCount > 0 ? c.weekdayCount.map((n, i) => (n === maxWeekday ? i : -1)).filter((i) => i >= 0) : []
      const maxWeek = Math.max(...c.weekCount)
      const topWeeks = c.datedCount > 0 ? c.weekCount.map((n, i) => (n === maxWeek ? i + 1 : -1)).filter((i) => i > 0) : []
      const weekendCount = c.weekdayCount[5] + c.weekdayCount[6]
      return {
        name: c.name,
        total: round2(c.total),
        count: c.count,
        byMonth: c.byMonth.map(round2),
        countByMonth: c.countByMonth,
        monthsWithSpend,
        // Media sobre los meses con datos en la hoja (no solo en los que hubo gasto de esta categoría)
        avgPerMonth: activeMonths > 0 ? round2(c.total / activeMonths) : 0,
        avgTicket: c.count > 0 ? round2(c.total / c.count) : 0,
        datedCount: c.datedCount,
        weekdayCount: c.weekdayCount,
        weekdayAmount: c.weekdayAmount.map(round2),
        weekCount: c.weekCount,
        weekAmount: c.weekAmount.map(round2),
        // Días/semanas con el máximo de gastos (puede haber empate)
        topWeekdays,
        topWeeks,
        topWeekday: topWeekdays.length === 1 ? topWeekdays[0] : null,
        topWeek: topWeeks.length === 1 ? topWeeks[0] : null,
        weekendShare: c.datedCount > 0 ? round2(weekendCount / c.datedCount) : null,
      }
    })
    .sort((a, b) => b.total - a.total)

  return {
    categories: list,
    monthTotals: monthTotals.map(round2),
    monthCounts,
    activeMonthIdx,
    activeMonths,
    grandTotal: round2(monthTotals.reduce((s, v) => s + v, 0)),
  }
}

/** Ranking de categorías de un mes concreto (monthIndex) o media mensual si es null. */
export function getMonthRanking(stats, monthIndex = null) {
  if (!stats) return []
  const total =
    monthIndex === null
      ? stats.activeMonths > 0
        ? stats.grandTotal / stats.activeMonths
        : 0
      : stats.monthTotals[monthIndex] || 0
  return stats.categories
    .map((c) => {
      const amount = monthIndex === null ? c.avgPerMonth : c.byMonth[monthIndex]
      return { name: c.name, amount: round2(amount), share: total > 0 ? amount / total : 0 }
    })
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}

/** Frase corta sobre qué días suele darse el gasto, o null si no hay fechas suficientes. */
export function describeHabitualDays(cat) {
  if (!cat || !cat.datedCount) return null
  const parts = []
  const days = Array.isArray(cat.topWeekdays) ? cat.topWeekdays : []
  if (days.length === 1) {
    parts.push(`sobre todo los ${WEEKDAY_PLURAL[days[0]]}`)
  } else if (days.length === 2) {
    parts.push(`sobre todo los ${WEEKDAY_PLURAL[days[0]]} y ${WEEKDAY_PLURAL[days[1]]}`)
  } else if (days.length > 2) {
    parts.push('en días variados de la semana')
  }
  if (cat.weekendShare !== null && cat.datedCount >= 3) {
    if (cat.weekendShare >= 0.6) parts.push('mayoritariamente en fin de semana')
    else if (cat.weekendShare <= 0.2) parts.push('casi siempre entre semana')
  }
  if (cat.topWeek) {
    const ranges = ['1–7', '8–14', '15–21', '22–fin']
    parts.push(`y más en la semana ${cat.topWeek} del mes (días ${ranges[cat.topWeek - 1]})`)
  }
  return parts.join(', ').replace(', y ', ' y ')
}
