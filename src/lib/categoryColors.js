/** Paleta por categoría compartida por el listado y el calendario (mismo color = misma categoría). */
const THEME_PALETTES = [
  { bg: 'bg-blue-100 dark:bg-blue-950/70', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-200/60 dark:border-blue-800/60', dot: 'bg-blue-500', hex: '#3b82f6' },
  { bg: 'bg-emerald-100 dark:bg-emerald-950/70', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200/60 dark:border-emerald-800/60', dot: 'bg-emerald-500', hex: '#10b981' },
  { bg: 'bg-purple-100 dark:bg-purple-950/70', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-200/60 dark:border-purple-800/60', dot: 'bg-purple-500', hex: '#a855f7' },
  { bg: 'bg-amber-100 dark:bg-amber-950/70', text: 'text-amber-800 dark:text-amber-300', border: 'border-amber-200/60 dark:border-amber-800/60', dot: 'bg-amber-500', hex: '#f59e0b' },
  { bg: 'bg-rose-100 dark:bg-rose-950/70', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-200/60 dark:border-rose-800/60', dot: 'bg-rose-500', hex: '#f43f5e' },
  { bg: 'bg-cyan-100 dark:bg-cyan-950/70', text: 'text-cyan-700 dark:text-cyan-300', border: 'border-cyan-200/60 dark:border-cyan-800/60', dot: 'bg-cyan-500', hex: '#06b6d4' },
  { bg: 'bg-indigo-100 dark:bg-indigo-950/70', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-200/60 dark:border-indigo-800/60', dot: 'bg-indigo-500', hex: '#6366f1' },
  { bg: 'bg-teal-100 dark:bg-teal-950/70', text: 'text-teal-700 dark:text-teal-300', border: 'border-teal-200/60 dark:border-teal-800/60', dot: 'bg-teal-500', hex: '#14b8a6' },
  { bg: 'bg-orange-100 dark:bg-orange-950/70', text: 'text-orange-800 dark:text-orange-300', border: 'border-orange-200/60 dark:border-orange-800/60', dot: 'bg-orange-500', hex: '#f97316' },
  { bg: 'bg-fuchsia-100 dark:bg-fuchsia-950/70', text: 'text-fuchsia-700 dark:text-fuchsia-300', border: 'border-fuchsia-200/60 dark:border-fuchsia-800/60', dot: 'bg-fuchsia-500', hex: '#d946ef' },
]

export function getCategoryColor(str = '') {
  const s = String(str || '')
  let h = 0
  for (let i = 0; i < s.length; i++) h = s.charCodeAt(i) + ((h << 5) - h)
  return THEME_PALETTES[Math.abs(h) % THEME_PALETTES.length]
}
