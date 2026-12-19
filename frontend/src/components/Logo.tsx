import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-9', className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#14B8A6" fillOpacity=".14" stroke="#14B8A6" strokeOpacity=".5" />
      <path d="M4.5 17h5.5l3-7 5 13 3-6h6.5" fill="none" stroke="#14B8A6" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
export function Logo({ dark = false, to = '/' }: { dark?: boolean; to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5" aria-label="CardioCheck AI home">
      <Mark />
      <span className={cn('font-display text-[15px] font-semibold tracking-tight', dark ? 'text-white' : 'text-ink')}>
        CardioCheck <span className="text-teal">AI</span>
      </span>
    </Link>
  )
}
