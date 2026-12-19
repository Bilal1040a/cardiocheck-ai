import { AnimatePresence, motion } from 'framer-motion'
import { BookOpenCheck, Bot, Check, ChartScatter, ClipboardCheck, Cpu, FileText, Loader2, ScanSearch, SkipForward, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { agentState, type NodeState } from '@/lib/progress'
import type { AgentEvent, AgentInfo, Execution, Status } from '@/lib/types'
import { cn, fmtMs, fmtTime } from '@/lib/utils'

export const ICONS: Record<string, LucideIcon> = {
  'clipboard-check': ClipboardCheck, 'chart-scatter': ChartScatter, cpu: Cpu, 'scan-search': ScanSearch, 'book-open-check': BookOpenCheck, 'file-text': FileText, bot: Bot,
}
const TONE: Record<NodeState, string> = {
  idle: 'border-line bg-white text-muted', running: 'border-brand bg-brand-tint text-brand shadow-[0_0_0_6px_rgb(37_99_235/.12)]',
  completed: 'border-teal bg-teal text-ink-deep', failed: 'border-rose bg-rose text-white', skipped: 'border-amber bg-amber-tint text-amber',
}

export function Pipeline({ agents, events, executions, status, compact = false }: { agents: AgentInfo[]; events: AgentEvent[]; executions: Execution[]; status: Status | null; compact?: boolean }) {
  const states = agents.map((a) => agentState(a.name, events, executions, status))
  const doneCount = states.filter((s) => s.state === 'completed' || s.state === 'failed' || s.state === 'skipped').length
  return (
    <div>
      <ol className={cn('relative grid gap-3', compact ? 'sm:grid-cols-3 lg:grid-cols-6' : 'sm:grid-cols-2 lg:grid-cols-6')}>
        {agents.map((a, i) => {
          const s = states[i]; const Icon = ICONS[a.icon] ?? Bot
          return (
            <li key={a.key} className="relative flex flex-col items-center text-center">
              {i > 0 && (
                <span className="absolute right-1/2 top-6 hidden h-0.5 w-full -translate-y-1/2 bg-line lg:block" aria-hidden>
                  <motion.span className="absolute inset-y-0 left-0 bg-teal" initial={false} animate={{ width: states[i - 1].state === 'completed' || states[i - 1].state === 'skipped' ? '100%' : '0%' }} transition={{ duration: 0.5 }} />
                </span>)}
              <motion.div layout className={cn('relative z-10 grid size-12 place-items-center rounded-2xl border-2 transition-colors duration-300', TONE[s.state])}
                animate={s.state === 'running' ? { scale: [1, 1.07, 1] } : { scale: 1 }} transition={s.state === 'running' ? { repeat: Infinity, duration: 1.2 } : {}}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={s.state} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
                    {s.state === 'running' ? <Loader2 className="size-5 animate-spin" /> : s.state === 'completed' ? <Check className="size-5" strokeWidth={3} />
                      : s.state === 'failed' ? <TriangleAlert className="size-5" /> : s.state === 'skipped' ? <SkipForward className="size-5" /> : <Icon className="size-5" />}
                  </motion.span>
                </AnimatePresence>
              </motion.div>
              <p className="mt-2.5 text-[13px] font-bold leading-tight text-ink">{a.name.replace(' Agent', '')}</p>
              <p className="mt-0.5 text-xs font-medium text-slate">
                {s.state === 'idle' ? (status && ['completed', 'failed', 'needs_correction'].includes(status) ? 'Not run' : 'Waiting') : s.state === 'running' ? 'Running' : s.state === 'completed' ? fmtMs(s.execution!.execution_time) : s.state === 'failed' ? 'Failed' : 'Skipped'}
              </p>
            </li>
          )
        })}
      </ol>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-ink/8" role="progressbar" aria-valuemin={0} aria-valuemax={agents.length} aria-valuenow={doneCount} aria-label="Workflow progress">
        <motion.div className="h-full rounded-full bg-gradient-to-r from-brand to-teal" initial={false} animate={{ width: `${(doneCount / agents.length) * 100}%` }} transition={{ duration: 0.5 }} />
      </div>
    </div>
  )
}

const DOT: Record<string, string> = { started: 'bg-brand', tool: 'bg-muted', completed: 'bg-teal', failed: 'bg-rose', routing: 'bg-amber', info: 'bg-slate', skipped: 'bg-amber' }
export function EventLog({ events, className, live }: { events: AgentEvent[]; className?: string; live?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }) }, [events.length])
  return (
    <div ref={box} role="log" aria-live="polite" aria-label="Agent execution log" className={cn('overflow-y-auto rounded-xl bg-ink-deep p-4 font-mono text-[12.5px] leading-relaxed text-white/80', className)}>
      {events.length === 0 && <p className="text-white/45">{live ? 'Waiting for the first event from the backend...' : 'No events yet.'}</p>}
      {events.map((e) => (
        <motion.div key={e.seq} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex gap-3 py-0.5">
          <span className="shrink-0 text-white/40">{fmtTime(e.at)}</span>
          <span className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', DOT[e.type] ?? 'bg-slate')} />
          <span className={cn(e.type === 'tool' && 'text-white/55', e.type === 'failed' && 'text-[#ff8a9a]', e.type === 'routing' && 'text-[#fcd34d]')}>{e.message}</span>
        </motion.div>
      ))}
    </div>
  )
}
