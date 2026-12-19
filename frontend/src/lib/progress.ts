import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import type { AgentEvent, Execution, Progress, Status } from './types'

export const isFinal = (s: Status | null) => s === 'completed' || s === 'failed' || s === 'needs_correction'

/** Polls the real backend event log until the run finishes. */
export function useProgress(assessmentId: string | null, enabled = true) {
  const [events, setEvents] = useState<AgentEvent[]>([])
  const [executions, setExecutions] = useState<Execution[]>([])
  const [status, setStatus] = useState<Status | null>(null)
  const [run, setRun] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const last = useRef(0)

  useEffect(() => {
    if (!assessmentId || !enabled) return
    let stop = false, timer: ReturnType<typeof setTimeout>
    last.current = 0; setEvents([]); setExecutions([]); setStatus(null)
    const tick = async () => {
      try {
        const p = await api<Progress>(`/assessments/${assessmentId}/progress?after=${last.current}`)
        if (stop) return
        if (p.events.length) { last.current = p.events[p.events.length - 1].seq; setEvents((e) => [...e, ...p.events]) }
        setExecutions(p.executions); setStatus(p.status); setRun(p.run); setError(null)
        if (!isFinal(p.status)) timer = setTimeout(tick, 600)
      } catch (e) {
        if (stop) return
        setError(e instanceof Error ? e.message : 'Lost contact with the server.')
        timer = setTimeout(tick, 2500)
      }
    }
    tick()
    return () => { stop = true; clearTimeout(timer) }
  }, [assessmentId, enabled])

  return { events, executions, status, run, error }
}

export type NodeState = 'idle' | 'running' | 'completed' | 'failed' | 'skipped'
export function agentState(name: string, events: AgentEvent[], executions: Execution[], status: Status | null): { state: NodeState; execution?: Execution } {
  const ex = [...executions].reverse().find((x) => x.agent_name === name)
  if (ex) return { state: (ex.status as NodeState), execution: ex }
  const started = events.some((e) => e.agent === name && e.type === 'started')
  if (started && !isFinal(status)) return { state: 'running' }
  return { state: 'idle' }
}
