import * as Tooltip from '@radix-ui/react-tooltip'
import * as Dialog from '@radix-ui/react-dialog'
import { cva, type VariantProps } from 'class-variance-authority'
import { AlertTriangle, CheckCircle2, CircleHelp, Info, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Button } from './button'

const badge = cva('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', {
  variants: { tone: {
    neutral: 'bg-ink/6 text-slate', blue: 'bg-brand-tint text-brand-dark', teal: 'bg-teal-tint text-teal-dark',
    rose: 'bg-rose-tint text-rose', amber: 'bg-amber-tint text-amber' } },
  defaultVariants: { tone: 'neutral' },
})
export const Badge = ({ tone, className, children }: VariantProps<typeof badge> & { className?: string; children: ReactNode }) =>
  <span className={cn(badge({ tone }), className)}>{children}</span>

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, [string, 'neutral' | 'blue' | 'teal' | 'rose' | 'amber']> = {
    completed: ['Completed', 'teal'], running: ['Running', 'blue'], queued: ['Queued', 'blue'], failed: ['Failed', 'rose'],
    needs_correction: ['Needs correction', 'amber'], idle: ['Idle', 'neutral'], skipped: ['Skipped', 'amber'],
  }
  const [label, tone] = map[status] ?? [status, 'neutral']
  return <Badge tone={tone}>{(status === 'running' || status === 'queued') && <span className="size-1.5 animate-pulse-dot rounded-full bg-brand" />}{label}</Badge>
}

export function Hint({ text }: { text: string }) {
  return (
    <Tooltip.Provider delayDuration={120}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button type="button" aria-label="What does this mean?" className="text-muted transition hover:text-brand"><CircleHelp className="size-4" /></button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content sideOffset={6} className="z-50 max-w-72 rounded-xl bg-ink px-3.5 py-2.5 text-[13px] leading-relaxed text-white shadow-lift">
            {text}<Tooltip.Arrow className="fill-ink" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}

export function Notice({ tone = 'info', title, children, className }: { tone?: 'info' | 'warn' | 'urgent' | 'ok'; title?: string; children: ReactNode; className?: string }) {
  const t = {
    info: ['border-brand/20 bg-brand-tint/60 text-ink', Info, 'text-brand'],
    warn: ['border-amber/25 bg-amber-tint text-ink', AlertTriangle, 'text-amber'],
    urgent: ['border-rose/40 bg-rose-tint text-ink', AlertTriangle, 'text-rose'],
    ok: ['border-teal/30 bg-teal-tint/70 text-ink', CheckCircle2, 'text-teal-dark'],
  }[tone] as [string, typeof Info, string]
  const Icon = t[1]
  return (
    <div role={tone === 'urgent' ? 'alert' : 'note'} className={cn('flex gap-3 rounded-xl border p-4 text-sm leading-relaxed', t[0], className)}>
      <Icon className={cn('mt-0.5 size-5 shrink-0', t[2])} />
      <div>{title && <p className="mb-0.5 font-bold">{title}</p>}<div className="text-slate [&_strong]:text-ink">{children}</div></div>
    </div>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-ink/6', className)} />
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-tint text-brand">{icon}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <Notice tone="warn" title="Could not load this">
      {message}{retry && <button onClick={retry} className="ml-2 font-semibold text-brand underline">Try again</button>}
    </Notice>
  )
}

export function Confirm({ open, onOpenChange, title, text, confirmLabel, onConfirm, busy }:
  { open: boolean; onOpenChange: (o: boolean) => void; title: string; text: string; confirmLabel: string; onConfirm: () => void; busy?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink-deep/50 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-lift">
          <Dialog.Close className="absolute right-4 top-4 text-muted hover:text-ink" aria-label="Close"><X className="size-5" /></Dialog.Close>
          <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-relaxed text-slate">{text}</Dialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">{label}</label>
        {hint && <Hint text={hint} />}
      </div>
      {children}
      {error && <p role="alert" className="mt-1.5 text-[13px] font-medium text-rose">{error}</p>}
    </div>
  )
}
export const inputCls = 'h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink placeholder:text-muted transition focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/12 aria-[invalid=true]:border-rose'
