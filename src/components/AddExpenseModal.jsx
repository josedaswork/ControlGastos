import { useState, useMemo, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { X, ChevronDown, Check, Tag, TrendingUp, ShoppingBag, RefreshCw, Lock } from 'lucide-react'
import { motion, AnimatePresence, useDragControls } from 'motion/react'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { refreshCategoriesFromSheets, getTopRecurringCategories, recordCategoryUsage } from '@/lib/sheetsApi'
import { getDefaultDateForMonth } from '@/lib/expenseDates'
import ExpenseDateField from '@/components/ExpenseDateField'
import { toast } from 'sonner'

const EXPENSE_QUICK_AMOUNTS = [5, 10, 20, 50]
const FIXED_QUICK_AMOUNTS = [10, 20, 50, 100]
const INCOME_QUICK_AMOUNTS = [50, 100, 200, 500]

const EXPENSE_KINDS = [
  { value: 'expense', label: 'Gasto Variable', hint: 'Compras del día a día', Icon: ShoppingBag },
  { value: 'fixed', label: 'Gasto Fijo', hint: 'Cada mes: alquiler, suscripciones…', Icon: Lock },
]

export default function AddExpenseModal({
  categories = [],
  incomeCategories = [],
  fixedCategories = [],
  monthIndex = new Date().getMonth(),
  onCategoriesUpdated,
  onAdd,
  onClose,
}) {
  const [type, setType] = useState('expense') // 'expense' | 'fixed' | 'income'
  const [expenseKind, setExpenseKind] = useState('expense') // último tipo de gasto elegido
  const [kindMenuOpen, setKindMenuOpen] = useState(false)
  const [fixedActive, setFixedActive] = useState(true)
  const kindMenuRef = useRef(null)
  const [date, setDate] = useState(() => getDefaultDateForMonth(monthIndex))
  const [localCategories, setLocalCategories] = useState(categories)
  const [localIncomeCategories, setLocalIncomeCategories] = useState(incomeCategories)
  const [refreshingCategories, setRefreshingCategories] = useState(false)
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const dropdownRef = useRef(null)
  const inputRef = useRef(null)
  const dragControls = useDragControls()

  useEffect(() => {
    setLocalCategories(categories)
  }, [categories])

  useEffect(() => {
    setLocalIncomeCategories(incomeCategories)
  }, [incomeCategories])

  const activeCategories = useMemo(() => {
    if (type === 'income') {
      return localIncomeCategories
    }
    if (type === 'fixed') {
      return fixedCategories
    }
    return localCategories
  }, [type, localCategories, localIncomeCategories, fixedCategories])

  const suggestedCategories = useMemo(() => {
    if (type === 'fixed') return activeCategories.slice(0, 5)
    return getTopRecurringCategories(activeCategories, type, 5)
  }, [activeCategories, type])

  const filtered = useMemo(() => {
    if (!search.trim()) return activeCategories
    const q = search.toLowerCase()
    return activeCategories.filter((cat) => cat.toLowerCase().includes(q))
  }, [activeCategories, search])

  const effectiveCategory = (category || search).trim()
  const parsedAmount = parseFloat(amount.replace(',', '.'))
  const isValid = Boolean(effectiveCategory && !isNaN(parsedAmount) && parsedAmount > 0)

  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow
    const originalHtmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = originalBodyOverflow
      document.documentElement.style.overflow = originalHtmlOverflow
    }
  }, [])

  useEffect(() => {
    const handleClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false)
      }
      if (kindMenuRef.current && !kindMenuRef.current.contains(e.target)) {
        setKindMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const handleRefreshCategories = async () => {
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    setRefreshingCategories(true)
    const toastId = toast.loading('Leyendo pestaña de categorías desde Sheets...')
    try {
      const fresh = await refreshCategoriesFromSheets()
      const newCats = Array.isArray(fresh?.categories) ? fresh.categories : []
      const newInc = Array.isArray(fresh?.incomeCategories) ? fresh.incomeCategories : []
      setLocalCategories(newCats)
      setLocalIncomeCategories(newInc)
      onCategoriesUpdated?.(fresh)
      const count = type === 'income' ? newInc.length : newCats.length
      toast.success(`Categorías actualizadas en local (${count} disponibles)`, { id: toastId })
    } catch (err) {
      toast.error('Error al actualizar categorías: ' + (err.message || 'Error de red'), { id: toastId })
    } finally {
      setRefreshingCategories(false)
    }
  }

  const handleSelect = (cat) => {
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    setCategory(cat)
    setSearch(cat)
    setOpen(false)
  }

  const handleQuickAddAmount = (extra) => {
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    const current = parseFloat(amount.replace(',', '.')) || 0
    setAmount((current + extra).toFixed(2).replace(/\.00$/, ''))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isValid) return

    Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {})
    setSubmitting(true)
    if (type !== 'fixed') recordCategoryUsage(effectiveCategory, type)
    try {
      await onAdd(
        effectiveCategory,
        parsedAmount,
        type,
        type === 'expense' ? date : null,
        type === 'fixed' ? { active: fixedActive } : undefined
      )
    } finally {
      setSubmitting(false)
    }
  }

  const switchType = (next) => {
    Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    if (next !== type) {
      setCategory('')
      setSearch('')
      setOpen(false)
    }
    setType(next)
    if (next !== 'income') setExpenseKind(next)
  }

  const isIncome = type === 'income'
  const isFixed = type === 'fixed'
  const currentKind = EXPENSE_KINDS.find((k) => k.value === expenseKind) || EXPENSE_KINDS[0]
  const quickList = isIncome ? INCOME_QUICK_AMOUNTS : isFixed ? FIXED_QUICK_AMOUNTS : EXPENSE_QUICK_AMOUNTS

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain">
      {/* Backdrop with Fade and Touch Lock */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="absolute inset-0 bg-slate-900/40 dark:bg-black/65 backdrop-blur-xs touch-none overscroll-none"
        onClick={onClose}
        onTouchMove={(e) => e.preventDefault()}
      />

      {/* Material 3 Bottom Sheet with Spring Slide-Up and Drag-down gesture on handle/header only */}
      <motion.div
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0 }}
        dragElastic={{ top: 0, bottom: 0.5 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 100 || info.velocity.y > 500) {
            onClose()
          }
        }}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 350 }}
        className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-t-[28px] p-6 pb-8 border-t border-slate-200/90 dark:border-slate-800 shadow-2xl z-10 max-h-[90vh] overflow-y-auto overscroll-contain transition-colors"
      >
        {/* Drag Handle Bar + Header Zone (exclusivo para arrastrar y cerrar) */}
        <div
          onPointerDown={(e) => {
            if (!e.target.closest('button')) {
              dragControls.start(e)
            }
          }}
          className="touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <div className="py-2 -mt-3 mb-2">
            <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto hover:bg-slate-400 dark:hover:bg-slate-600 transition-colors" />
          </div>

          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isIncome
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400'
                  : isFixed
                    ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400'
                    : 'bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400'
              }`}>
                {isIncome ? <TrendingUp className="w-5 h-5 stroke-[2.2]" /> : isFixed ? <Lock className="w-5 h-5 stroke-[2.2]" /> : <ShoppingBag className="w-5 h-5 stroke-[2.2]" />}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {isIncome ? 'Nuevo Ingreso' : isFixed ? 'Nuevo Gasto Fijo' : 'Nuevo Gasto'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isIncome ? 'Se añadirá a la columna de Ingresos' : isFixed ? 'Se añadirá a Gastos Fijos' : 'Se añadirá a Gastos Variables'}
                </p>
              </div>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.85, rotate: 90 }}
              onClick={onClose}
              aria-label="Cerrar"
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </motion.button>
          </div>
        </div>

        {/* Type Selector: Gasto (Variable/Fijo con desplegable) vs Ingreso */}
        <div ref={kindMenuRef} className="relative mb-4">
          <div className="grid grid-cols-2 p-1 bg-slate-100/90 dark:bg-slate-950/70 rounded-2xl border border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={kindMenuOpen}
              onClick={() => {
                if (isIncome) {
                  switchType(expenseKind)
                  return
                }
                Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                setKindMenuOpen((v) => !v)
              }}
              className={`py-2 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                !isIncome
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <currentKind.Icon className={`w-3.5 h-3.5 ${!isIncome && isFixed ? 'text-amber-600 dark:text-amber-400' : ''}`} />
              <span>{currentKind.label}</span>
              <ChevronDown className={`w-3.5 h-3.5 opacity-60 transition-transform duration-200 ${kindMenuOpen ? 'rotate-180' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setKindMenuOpen(false)
                switchType('income')
              }}
              className={`py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                isIncome
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Ingreso (+)</span>
            </button>
          </div>

          <AnimatePresence>
            {kindMenuOpen && (
              <motion.div
                role="menu"
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.15 }}
                onPointerDownCapture={(e) => e.stopPropagation()}
                className="absolute left-0 z-30 mt-1.5 w-[calc(50%+0.25rem)] min-w-[220px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-1"
              >
                {EXPENSE_KINDS.map((kind) => {
                  const selected = type === kind.value
                  const fixedKind = kind.value === 'fixed'
                  return (
                    <button
                      key={kind.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setKindMenuOpen(false)
                        switchType(kind.value)
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2.5 transition-colors cursor-pointer ${
                        selected ? 'bg-slate-100 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          fixedKind
                            ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400'
                            : 'bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <kind.Icon className="w-4 h-4" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{kind.label}</span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">{kind.hint}</span>
                      </span>
                      {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
                    </button>
                  )
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Banner si no hay categorías cargadas aún en local */}
          {activeCategories.length === 0 && !isFixed && (
            <div className="p-3 bg-amber-50/90 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 rounded-2xl flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <span className="font-medium">No hay categorías cargadas en local</span>
              <button
                type="button"
                onClick={handleRefreshCategories}
                disabled={refreshingCategories}
                className="px-2.5 py-1 bg-white dark:bg-slate-900 hover:bg-amber-100/70 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-700 rounded-xl text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${refreshingCategories ? 'animate-spin' : ''}`} />
                <span>{refreshingCategories ? 'Cargando...' : 'Actualizar Categorías'}</span>
              </button>
            </div>
          )}

          {/* Category selection */}
          <div ref={dropdownRef} className="relative">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                {isIncome ? 'Concepto de Ingreso' : isFixed ? 'Concepto del Gasto Fijo' : 'Categoría del Gasto'}
              </label>
              {!isFixed && (
                <button
                  type="button"
                  onClick={handleRefreshCategories}
                  disabled={refreshingCategories}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold text-primary bg-primary/10 dark:bg-primary/20 hover:bg-primary/20 dark:hover:bg-primary/30 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                  title="Lee la pestaña de categorías de Google Sheets y las actualiza en local"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingCategories ? 'animate-spin' : ''}`} />
                  <span>{refreshingCategories ? 'Actualizando...' : 'Actualizar Categorías'}</span>
                </button>
              )}
            </div>

            <div className="relative">
              <input
                ref={inputRef}
                type="text"
                placeholder={isIncome ? 'Ej. Euromar, Bizzum, Nómina...' : isFixed ? 'Ej. Alquiler, Gimnasio, Netflix...' : 'Selecciona o busca categoría...'}
                value={search}
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setCategory('')
                  setOpen(true)
                }}
                className={`flex h-12 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3.5 py-2 pr-10 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none focus:ring-2 transition-all ${
                  isIncome ? 'focus:ring-emerald-500/20 focus:border-emerald-500' : isFixed ? 'focus:ring-amber-500/20 focus:border-amber-500' : 'focus:ring-primary/20 focus:border-primary'
                }`}
              />
              <button
                type="button"
                onClick={() => { setOpen(!open); inputRef.current?.focus() }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {/* Quick suggestion chips (ordenadas por recurrencia/frecuencia de uso) */}
            {!open && suggestedCategories.length > 0 && !category && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {suggestedCategories.map((cat) => (
                  <motion.button
                    key={cat}
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    whileHover={{ scale: 1.03 }}
                    onClick={() => handleSelect(cat)}
                    className={`text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1 cursor-pointer ${
                      isIncome
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200/60 dark:border-slate-700'
                    }`}
                  >
                    <Tag className={`w-2.5 h-2.5 ${isIncome ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`} />
                    {cat}
                  </motion.button>
                ))}
              </div>
            )}

            {/* Dropdown menu */}
            <AnimatePresence>
              {open && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  onPointerDownCapture={(e) => e.stopPropagation()}
                  onTouchStartCapture={(e) => e.stopPropagation()}
                  onTouchMove={(e) => e.stopPropagation()}
                  className="absolute z-20 mt-1.5 w-full max-h-56 overflow-y-auto overscroll-contain touch-pan-y rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-1"
                >
                  {filtered.length > 0 ? (
                    <>
                      {filtered.map((cat) => {
                        const isSelected = effectiveCategory === cat
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => handleSelect(cat)}
                            className={`w-full text-left px-3.5 py-2.5 text-sm font-medium transition-colors flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? (isIncome ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold' : 'bg-primary/10 dark:bg-primary/20 text-primary font-semibold')
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{cat}</span>
                            {isSelected && <Check className={`w-4 h-4 ${isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-primary'}`} />}
                          </button>
                        )
                      })}
                      {search.trim() && !activeCategories.some(c => c.toLowerCase() === search.trim().toLowerCase()) && (
                        <button
                          type="button"
                          onClick={() => handleSelect(search.trim())}
                          className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold border-t border-slate-100 dark:border-slate-800 flex items-center gap-1.5 cursor-pointer ${
                            isIncome ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50' : 'text-primary hover:bg-primary/5 dark:hover:bg-primary/10'
                          }`}
                        >
                          <span>+ Usar nuevo concepto: <strong>"{search.trim()}"</strong></span>
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="p-2">
                      {search.trim() ? (
                        <button
                          type="button"
                          onClick={() => handleSelect(search.trim())}
                          className={`w-full text-left px-3 py-2 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                            isIncome ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50' : 'text-primary hover:bg-primary/5 dark:hover:bg-primary/10'
                          }`}
                        >
                          <span>+ Usar nuevo concepto: <strong>"{search.trim()}"</strong></span>
                        </button>
                      ) : (
                        <p className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500 text-center">
                          Escribe para buscar o añadir
                        </p>
                      )}
                    </div>
                  )}

                  {/* Botón de actualizar categorías dentro del desplegable (no aplica a gastos fijos) */}
                  {!isFixed && (
                  <div className="border-t border-slate-100 dark:border-slate-800 p-1.5 bg-slate-50/80 dark:bg-slate-950/90 sticky bottom-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleRefreshCategories}
                      disabled={refreshingCategories}
                      className="w-full text-center py-1.5 px-2 text-xs font-bold text-primary hover:bg-primary/10 dark:hover:bg-primary/20 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingCategories ? 'animate-spin' : ''}`} />
                      <span>{refreshingCategories ? 'Actualizando...' : 'Actualizar Categorías'}</span>
                    </button>
                  </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

            {/* Amount input */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">
                Cantidad (€)
              </label>
              <div className="relative">
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`h-12 text-lg font-bold text-slate-900 dark:text-slate-100 bg-slate-50/70 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 rounded-xl pr-10 focus:bg-white dark:focus:bg-slate-950 ${
                    isIncome ? 'focus:border-emerald-500 focus:ring-emerald-500/20' : isFixed ? 'focus:border-amber-500 focus:ring-amber-500/20' : ''
                  }`}
                />
                <span className={`absolute right-4 top-1/2 -translate-y-1/2 font-bold text-base ${isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
                  €
                </span>
              </div>

              {/* Quick amount increment pills with bouncy taps */}
              <div className="flex gap-2 mt-2.5">
                {quickList.map((val) => (
                  <motion.button
                    key={val}
                    type="button"
                    whileTap={{ scale: 0.88 }}
                    whileHover={{ scale: 1.04 }}
                    onClick={() => handleQuickAddAmount(val)}
                    className={`flex-1 py-2 text-xs font-semibold rounded-lg border transition-colors select-none cursor-pointer ${
                      isIncome
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/70'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700'
                    }`}
                  >
                    +{val}€
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Fecha del gasto (solo gastos variables) */}
            {type === 'expense' && (
              <ExpenseDateField value={date} onChange={setDate} monthIndex={monthIndex} />
            )}

            {/* Gasto fijo: casilla del mes (columna G de la hoja) */}
            {isFixed && (
              <button
                type="button"
                role="switch"
                aria-checked={fixedActive}
                onClick={() => {
                  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
                  setFixedActive((v) => !v)
                }}
                className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-left cursor-pointer transition-colors"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">Activo este mes</span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {fixedActive
                      ? 'Marca su casilla y cuenta en el total de Gastos Fijos'
                      : 'Se añade a la lista desmarcado (no suma al total)'}
                  </span>
                </span>
                <span
                  className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${
                    fixedActive ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm ${fixedActive ? 'right-0.5' : 'left-0.5'}`}
                  />
                </span>
              </button>
            )}

            {/* Submit button */}
            <div className="pt-2">
              <motion.div whileTap={{ scale: 0.97 }}>
                <Button
                  type="submit"
                  className={`w-full h-12 rounded-xl text-base font-semibold shadow-md transition-all cursor-pointer ${
                    isIncome
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25'
                      : isFixed
                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/25'
                        : 'shadow-primary/25'
                  }`}
                  disabled={submitting || !amount || !isValid}
                >
                  {submitting
                    ? (isIncome ? 'Añadiendo ingreso...' : isFixed ? 'Añadiendo gasto fijo...' : 'Añadiendo gasto...')
                    : (isIncome ? 'Guardar Ingreso' : isFixed ? 'Guardar Gasto Fijo' : 'Guardar Gasto')}
                </Button>
              </motion.div>
            </div>
          </form>
      </motion.div>
    </div>
  )
}
