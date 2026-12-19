import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export const Card = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) =>
  <div className={cn('rounded-2xl border border-line/80 bg-white shadow-card', className)} {...p} />

export function CardHeader({ title, sub, action, className }: { title: string; sub?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6', className)}>
      <div><h3 className="text-[17px] font-bold tracking-tight text-ink">{title}</h3>
        {sub && <p className="mt-0.5 text-sm text-slate">{sub}</p>}</div>
      {action}
    </div>
  )
}
export const CardBody = ({ className, ...p }: HTMLAttributes<HTMLDivElement>) => <div className={cn('p-5 sm:p-6', className)} {...p} />
