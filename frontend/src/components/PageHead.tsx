import type { ReactNode } from 'react'
export function PageHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="font-display text-2xl font-semibold tracking-tight sm:text-[28px]">{title}</h1>
        {sub && <p className="mt-1.5 max-w-2xl text-[15px] text-slate">{sub}</p>}</div>
      {action}
    </div>
  )
}
