/**
 * Fechas de los gastos variables.
 *
 * La fecha es SIEMPRE opcional: los gastos antiguos o los de hojas sin columna
 * "Fecha" no la tienen y todo el código debe seguir funcionando sin ella.
 * Formato interno: 'YYYY-MM-DD' (sin hora ni zona horaria).
 */

const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MONTH_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const WEEKDAY_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

function pad2(n) {
  return String(n).padStart(2, '0')
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate()
}

function isValidYmd(y, m, d) {
  return (
    Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d) &&
    y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m - 1)
  )
}

export function toIsoDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Acepta 'YYYY-MM-DD', 'DD/MM/YYYY' (o con '-' / '.') y Date. Devuelve ISO o null. */
export function normalizeIsoDate(value) {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) return toIsoDate(value)
  const s = String(value).trim()
  let y
  let m
  let d
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(s)
  if (match) {
    y = +match[1]; m = +match[2]; d = +match[3]
  } else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) {
    d = +match[1]; m = +match[2]; y = +match[3]
  } else {
    return null
  }
  return isValidYmd(y, m, d) ? `${y}-${pad2(m)}-${pad2(d)}` : null
}

/** { year, monthIndex (0-11), day } o null. */
export function parseIsoDate(value) {
  const iso = normalizeIsoDate(value)
  if (!iso) return null
  const [y, m, d] = iso.split('-').map(Number)
  return { year: y, monthIndex: m - 1, day: d }
}

function isoToLocalDate(iso) {
  const p = parseIsoDate(iso)
  return p ? new Date(p.year, p.monthIndex, p.day) : null
}

export function todayIso(now = new Date()) {
  return toIsoDate(now)
}

export function addDaysIso(iso, delta) {
  const date = isoToLocalDate(iso)
  if (!date) return null
  date.setDate(date.getDate() + delta)
  return toIsoDate(date)
}

/** La app trabaja con nombres de mes sin año: se asume el año en curso. */
export function getYearForMonth(_monthIndex, now = new Date()) {
  return now.getFullYear()
}

export function getMonthDateBounds(monthIndex, year = getYearForMonth(monthIndex)) {
  const idx = Math.max(0, Math.min(11, Number(monthIndex) || 0))
  return {
    min: `${year}-${pad2(idx + 1)}-01`,
    max: `${year}-${pad2(idx + 1)}-${pad2(daysInMonth(year, idx))}`,
  }
}

/** Hoy si el mes seleccionado es el actual; si no, el día 1 de ese mes. */
export function getDefaultDateForMonth(monthIndex, now = new Date()) {
  const idx = Number(monthIndex)
  if (now.getMonth() === idx) return todayIso(now)
  return getMonthDateBounds(idx, getYearForMonth(idx, now)).min
}

export function isDateInMonth(value, monthIndex) {
  const p = parseIsoDate(value)
  return Boolean(p && p.monthIndex === Number(monthIndex))
}

/** Semana del mes (1–7, 8–14, 15–21, 22–fin) o null si no hay fecha válida. */
export function getWeekOfMonth(value) {
  const p = parseIsoDate(value)
  if (!p) return null
  return Math.min(4, Math.floor((p.day - 1) / 7) + 1)
}

export function getWeekRangesForMonth(monthIndex, year = new Date().getFullYear()) {
  const safeIdx = Math.max(0, Math.min(11, Number(monthIndex) || 0))
  const lastDay = new Date(year, safeIdx + 1, 0).getDate()
  return [
    { week: 1, startDay: 1, endDay: 7, label: 'Semana 1', rangeLabel: 'Días 1–7' },
    { week: 2, startDay: 8, endDay: 14, label: 'Semana 2', rangeLabel: 'Días 8–14' },
    { week: 3, startDay: 15, endDay: 21, label: 'Semana 3', rangeLabel: 'Días 15–21' },
    { week: 4, startDay: 22, endDay: lastDay, label: 'Semana 4', rangeLabel: `Días 22–${lastDay}` },
  ]
}

export function formatShortDate(value) {
  const p = parseIsoDate(value)
  if (!p) return ''
  const date = new Date(p.year, p.monthIndex, p.day)
  return `${WEEKDAY_SHORT[date.getDay()]} ${p.day} ${MONTH_SHORT[p.monthIndex]}`
}

export function formatLongDate(value) {
  const p = parseIsoDate(value)
  if (!p) return ''
  const date = new Date(p.year, p.monthIndex, p.day)
  return `${WEEKDAY_LONG[date.getDay()]}, ${p.day} de ${MONTH_LONG[p.monthIndex]}`
}

/** 'Hoy', 'Ayer', 'Mañana' o null. */
export function getRelativeDayLabel(value, now = new Date()) {
  const iso = normalizeIsoDate(value)
  if (!iso) return null
  const today = todayIso(now)
  if (iso === today) return 'Hoy'
  if (iso === addDaysIso(today, -1)) return 'Ayer'
  if (iso === addDaysIso(today, 1)) return 'Mañana'
  return null
}

/* ================================================================
 *  MEMORIA LOCAL DE FECHAS
 *  Las hojas sin columna "Fecha" no devuelven fechas al descargar, así que
 *  se recuerdan aquí por fila real de la hoja (y categoría, para detectar
 *  filas reutilizadas o editadas a mano en Google Sheets).
 * ================================================================ */

const DATE_STORE_KEY = 'expense_dates_v1'
const MAX_ROWS_PER_MONTH = 300

function readDateStore() {
  try {
    const raw = localStorage.getItem(DATE_STORE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeDateStore(store) {
  try {
    localStorage.setItem(DATE_STORE_KEY, JSON.stringify(store))
  } catch (err) {
    console.warn('No se pudieron guardar las fechas de los gastos:', err)
  }
}

function normalizeCategory(cat) {
  return String(cat || '').trim().toLowerCase()
}

function isSheetRow(row) {
  const n = Number(row)
  return Number.isInteger(n) && n >= 13
}

function updateMonthEntries(namespace, month, updater) {
  if (!namespace || !month) return
  const store = readDateStore()
  const ns = store[namespace] && typeof store[namespace] === 'object' ? store[namespace] : {}
  const entries = ns[month] && typeof ns[month] === 'object' ? { ...ns[month] } : {}
  updater(entries)

  const keys = Object.keys(entries)
  if (keys.length > MAX_ROWS_PER_MONTH) {
    keys
      .sort((a, b) => (entries[a]?.ts || 0) - (entries[b]?.ts || 0))
      .slice(0, keys.length - MAX_ROWS_PER_MONTH)
      .forEach((k) => delete entries[k])
  }

  store[namespace] = { ...ns, [month]: entries }
  writeDateStore(store)
}

export function rememberExpenseDate(namespace, month, row, { date, category }) {
  const iso = normalizeIsoDate(date)
  if (!isSheetRow(row)) return
  updateMonthEntries(namespace, month, (entries) => {
    if (iso) entries[String(Number(row))] = { date: iso, category: normalizeCategory(category), ts: Date.now() }
    else delete entries[String(Number(row))]
  })
}

export function forgetExpenseDate(namespace, month, row) {
  if (!isSheetRow(row)) return
  updateMonthEntries(namespace, month, (entries) => {
    delete entries[String(Number(row))]
  })
}

/** Cambia la categoría asociada a una fecha recordada sin tocar la fecha. */
export function renameRememberedExpense(namespace, month, row, category) {
  if (!isSheetRow(row)) return
  updateMonthEntries(namespace, month, (entries) => {
    const key = String(Number(row))
    if (entries[key]) entries[key] = { ...entries[key], category: normalizeCategory(category), ts: Date.now() }
  })
}

/**
 * Completa `date` en los gastos que llegan sin ella usando la memoria local.
 * - Si la hoja tiene columna "Fecha" (`serverHasDates`), la hoja manda y no se toca nada.
 * - Si la categoría de la fila ya no coincide, la entrada se descarta (fila reutilizada).
 */
export function attachRememberedDates(namespace, month, expenses, { serverHasDates = false } = {}) {
  if (!Array.isArray(expenses) || expenses.length === 0) return expenses
  if (serverHasDates || !namespace || !month) return expenses

  const ns = readDateStore()[namespace]
  const entries = ns && typeof ns === 'object' ? ns[month] : null
  if (!entries || typeof entries !== 'object' || Object.keys(entries).length === 0) return expenses

  const stale = []
  let changed = false
  const result = expenses.map((e) => {
    if (!e || normalizeIsoDate(e.date) || !isSheetRow(e.row)) return e
    const entry = entries[String(Number(e.row))]
    if (!entry) return e
    if (entry.category && entry.category !== normalizeCategory(e.category)) {
      stale.push(e.row)
      return e
    }
    const iso = normalizeIsoDate(entry.date)
    if (!iso) return e
    changed = true
    return { ...e, date: iso }
  })

  if (stale.length > 0) {
    updateMonthEntries(namespace, month, (map) => {
      stale.forEach((row) => delete map[String(Number(row))])
    })
  }
  return changed ? result : expenses
}
