import { cn } from '@/lib/utils'
import type { FeatureMeta } from '@/lib/types'
import { Field, inputCls } from './ui/misc'

export type Values = Record<string, string>

export function validateField(m: FeatureMeta, raw: string | undefined): string | null {
  if (raw === undefined || raw === '') return `${m.label} is required.`
  const x = Number(raw)
  if (Number.isNaN(x)) return 'Enter a number.'
  if (m.kind === 'choice') return m.options!.some((o) => o.value === x) ? null : 'Choose one of the options.'
  if (m.integer && !Number.isInteger(x)) return 'Enter a whole number.'
  if (x < m.min! || x > m.max!) return `Enter a value between ${m.min} and ${m.max} ${m.unit ?? ''}.`
  return null
}

export function ParamField({ meta, value, onChange, error }: { meta: FeatureMeta; value: string; onChange: (v: string) => void; error?: string | null }) {
  const id = `f-${meta.name}`
  if (meta.kind === 'choice') {
    return (
      <Field label={meta.label} hint={meta.help} error={error}>
        <div role="radiogroup" aria-label={meta.label} className={cn('grid gap-2', meta.options!.length > 3 ? 'sm:grid-cols-2' : meta.options!.length === 3 ? 'sm:grid-cols-3' : 'grid-cols-2')}>
          {meta.options!.map((o) => {
            const on = value === String(o.value)
            return (
              <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(String(o.value))}
                className={cn('rounded-xl border px-3.5 py-3 text-left text-sm font-semibold transition', on ? 'border-brand bg-brand-tint text-brand-dark ring-4 ring-brand/10' : 'border-line bg-white text-ink hover:border-brand/40', error && !on && 'border-rose/40')}>
                {o.label}
              </button>)
          })}
        </div>
      </Field>
    )
  }
  return (
    <Field label={meta.label} hint={meta.help} error={error} htmlFor={id}>
      <div className="relative">
        <input id={id} type="number" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} min={meta.min} max={meta.max} step={meta.step}
          aria-invalid={!!error} placeholder={`${meta.min} to ${meta.max}`} className={cn(inputCls, 'pr-20')} />
        {meta.unit && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-muted">{meta.unit}</span>}
      </div>
    </Field>
  )
}
