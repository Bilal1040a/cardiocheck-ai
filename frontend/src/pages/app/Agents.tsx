import { ChevronDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHead } from '@/components/PageHead'
import { EventLog, ICONS, Pipeline } from '@/components/Workflow'
import { Bot } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Badge, Empty, ErrorBox, Notice, Skeleton, StatusBadge } from '@/components/ui/misc'
import { useApi } from '@/lib/hooks'
import { agentState, useProgress } from '@/lib/progress'
import type { AgentInfo, Brief, Execution } from '@/lib/types'
import { fmtDate, fmtMs } from '@/lib/utils'

interface AgentsResp { agents: (AgentInfo & { last: Execution | null })[]; active_assessment_id: string | null; llm: { configured: boolean; provider: string | null; model: string | null } }

export default function Agents() {
  const { data, error, reload } = useApi<AgentsResp>('/agents')
  const { data: hist } = useApi<Brief[]>('/assessments')
  const { data: execs, reload: reloadExecs } = useApi<Execution[]>('/agents/executions')
  const [picked, setPicked] = useState<string | null>(null)
  const target = data?.active_assessment_id ?? picked ?? hist?.[0]?.id ?? null
  const prog = useProgress(target)
  useEffect(() => { if (prog.status === 'completed' || prog.status === 'failed') { reload(); reloadExecs() } }, [prog.status, reload, reloadExecs])
  if (error) return <ErrorBox message={error} retry={reload} />
  if (!data) return <Skeleton className="h-96" />
  const running = prog.status === 'running' || prog.status === 'queued'
  return (
    <div className="space-y-6">
      <PageHead title="AI Agent Center" sub="Six agents share one state in a LangGraph workflow. Everything on this page, including the log, is read from the backend's execution records." />
      <Notice tone={data.llm.configured ? 'ok' : 'info'} title={data.llm.configured ? `Language model connected: ${data.llm.provider} (${data.llm.model})` : 'Development mode: no language model key is set'}>
        {data.llm.configured ? 'The Explainability and Report agents ask the model to phrase their findings. Predictions and numbers always come from the tools.' : 'Agents still run their real tools and models. Only the plain-language wording comes from templates. Add GEMINI_API_KEY or OPENAI_API_KEY in the backend settings to turn the language model on.'}</Notice>

      <Card>
        <CardHeader title={running ? 'Live workflow' : 'Latest workflow'} sub={target ? undefined : 'Submit an assessment to watch the agents run.'}
          action={hist && hist.length > 1 && !data.active_assessment_id ? (
            <label className="text-sm font-semibold text-slate">Run <select value={target ?? ''} onChange={(e) => setPicked(e.target.value)} className="ml-1 h-9 rounded-lg border border-line bg-white px-2 font-medium text-ink">{hist.map((h) => <option key={h.id} value={h.id}>{fmtDate(h.date, true)}</option>)}</select></label>) : undefined} />
        <CardBody className="space-y-5">
          {target ? <><Pipeline agents={data.agents} events={prog.events} executions={prog.executions} status={prog.status} />
            <EventLog events={prog.events} live={running} className="max-h-72" />
            <Button asChild variant="ghost" size="sm"><Link to={`/app/assessments/${target}`}>Open this assessment</Link></Button></>
            : <Empty icon={<Bot className="size-7" />} title="Nothing has run yet" text="Start an assessment and this page shows each agent working in real time." action={<Button asChild><Link to="/app/assessment/new">New assessment</Link></Button>} />}
        </CardBody>
      </Card>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {data.agents.map((a) => {
          const Icon = ICONS[a.icon] ?? Bot
          const live = target ? agentState(a.name, prog.events, prog.executions, prog.status) : { state: 'idle' as const }
          const status = live.state === 'running' ? 'running' : a.last?.status ?? 'idle'
          const last = live.execution ?? a.last
          return (
            <Card key={a.key} className="flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
              <div className="flex items-start justify-between gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-brand-tint text-brand"><Icon className="size-6" /></span><StatusBadge status={status} /></div>
              <h3 className="mt-4 text-lg font-bold">{a.name}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate">{a.responsibility}</p>
              <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-slate">Task</dt><dd className="text-right font-semibold">{a.task}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate">Last execution</dt><dd className="font-semibold">{last ? fmtDate(last.created_at, true) : 'Never'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate">Duration</dt><dd className="font-semibold">{last ? fmtMs(last.execution_time) : '-'}</dd></div>
                {last?.output_summary && <div><dt className="text-slate">Last output</dt><dd className="mt-0.5 text-[13px] font-medium text-ink">{last.output_summary}</dd></div>}
              </dl>
            </Card>)
        })}
      </div>

      <Card>
        <CardHeader title="Execution history" sub="Every agent run you have triggered, with the tools it called." />
        <CardBody className="space-y-2 pt-3">
          {!execs || execs.length === 0 ? <p className="py-6 text-center text-sm text-slate">No executions recorded yet.</p> : execs.slice(0, 30).map((x) => (
            <details key={x.id} className="group rounded-xl border border-line px-4 py-3">
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 text-sm"><span className="font-bold">{x.agent_name}</span><StatusBadge status={x.status} /><span className="text-slate">{fmtMs(x.execution_time)}</span><span className="text-slate">{fmtDate(x.created_at, true)}</span><span className="text-muted">Run {x.run}</span><ChevronDown className="ml-auto size-4 text-muted transition group-open:rotate-180" /></summary>
              <div className="mt-3 space-y-2 text-sm"><p><span className="text-slate">Input:</span> {x.input_summary}</p><p><span className="text-slate">Output:</span> {x.output_summary || '-'}</p>
                {x.error && <p className="text-rose">Error: {x.error}</p>}
                {x.llm && <p className="text-slate">Language model: {'error' in x.llm ? `fell back to template (${String(x.llm.error)})` : `${String(x.llm.provider)} ${String(x.llm.model)}, ${String(x.llm.ms)} ms`}</p>}
                {x.tool_calls.length > 0 && <div className="flex flex-wrap gap-1.5 pt-1">{x.tool_calls.map((t, i) => <Badge key={i} tone="neutral"><code>{t.tool}</code> {t.ms} ms</Badge>)}</div>}</div>
            </details>))}
        </CardBody>
      </Card>
    </div>
  )
}
