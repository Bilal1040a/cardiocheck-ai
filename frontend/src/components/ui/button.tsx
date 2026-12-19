import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const variants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-white shadow-[0_8px_20px_-8px_rgb(37_99_235/.7)] hover:bg-brand-dark hover:shadow-[0_12px_26px_-8px_rgb(37_99_235/.8)]',
        navy: 'bg-ink text-white hover:bg-ink-soft',
        teal: 'bg-teal text-ink-deep hover:bg-[#2dd4bf]',
        outline: 'border border-line bg-white text-ink hover:border-brand/50 hover:bg-brand-tint/50',
        ghost: 'text-slate hover:bg-ink/5 hover:text-ink',
        ghostLight: 'text-white/80 hover:bg-white/10 hover:text-white',
        outlineLight: 'border border-white/25 text-white hover:bg-white/10',
        danger: 'border border-rose/30 bg-white text-rose hover:bg-rose-tint',
      },
      size: { sm: 'h-9 px-3.5 text-sm', md: 'h-11 px-5 text-[15px]', lg: 'h-12 px-7 text-base' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

interface Props extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof variants> { asChild?: boolean; loading?: boolean }
export function Button({ className, variant, size, asChild, loading, children, disabled, ...p }: Props) {
  const C = asChild ? Slot : 'button'
  return (
    <C className={cn(variants({ variant, size }), className)} disabled={disabled || loading} {...p}>
      {asChild ? children : <>{loading && <Loader2 className="size-4 animate-spin" />}{children}</>}
    </C>
  )
}
