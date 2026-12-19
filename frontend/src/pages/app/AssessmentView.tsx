import { motion } from 'framer-motion'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { ChevronDown, Download, ExternalLink, FilePlus2, RotateCcw, ScrollText, Send, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EventLog, Pipeline } from '@/components/Workflow'
import { ParamField, validateField, type Values } from '@/components/ParamField'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Badge, Confirm, ErrorBox, Notice, Skeleton, StatusBadge } from '@/components/ui/misc'
import { api, downloadFile } from '@/lib/api'
import { CATEGORY, MODEL_COLORS } from '@/lib/format'
import { useApi } from '@/lib/hooks'
import { isFinal, useProgress } from '@/lib/progress'
import type { Detail, Meta } from '@/lib/types'
import { cn, fmtDate, pct } from '@/lib/utils'

export default function AssessmentView() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: meta } = useApi<Meta>('/meta')
  const { data: d, error, reload, loading } = useApi<Detail>(`/assessments/${id}`, [id])
  const prog = useProgress(id ?? null, true)
  const [reloaded, setReloaded] = useState('')
  useEffect(() => { if (prog.status && isFinal(prog.status) && reloaded !== `${prog.run}-${prog.status}`) { setReloaded(`${prog.run}-${prog.status}`); reload() } }, [prog.status, prog.run, reloaded, reload])
  const [busy, setBusy] = useState(false); const [del, setDel] = useState(false); const [dlErr, setDlErr] = useState<string | null>(null)

  if (error) return <ErrorBox message={error} retry={reload} />
  if (loading || !d || !meta) return <div className="space-y-4"><Skeleton className="h-24" /><Skeleton className="h-72" /></div>
  const running = !isFinal(prog.status ?? d.status) || (prog.status === null && !isFinal(d.status))

  const download = async () => {
    setBusy(true); setDlErr(null)
    try {
      let r = d.reports[0]
      if (!r) { const n = await api<{ id: string; url: string }>(`/assessments/${d.id}/report`, { method: 'POST' }); r = { id: n.id, url: n.url, created_at: '', size_bytes: 0 } }
      await downloadFile(r.url, `CardioCheck-report-${d.id.slice(0, 8)}.pdf`); reload()
    } catch (e) { setDlErr(e instanceof Error ? e.message : 'Download failed.') } finally { setBusy(false) }
  }
  const remove = async () => { setBusy(true); try { await api(`/assessments/${d.id}`, { method: 'DELETE' }); nav('/app/assessments') } catch (e) { setDlErr(e instanceof Error ? e.message : 'Could not delete.'); setBusy(false); setDel(false) } }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-slate"><Link to="/app/assessments" className="hover:text-brand">History</Link> / <span>{fmtDate(d.date, true)}</span></p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-[28px]">{running ? 'Agents are working' : d.status === 'needs_correction' ? 'Some answers need correcting' : d.status === 'failed' ? 'Assessment could not finish' : 'Assessment results'}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={running ? 'running' : d.status} />
          {!running && <>
            {(d.status === 'completed' || d.status === 'failed') && <Button variant="outline" onClick={download} loading={busy}><Download className="size-4" />Download PDF</Button>}
            <Button asChild><Link to="/app/assessment/new"><FilePlus2 className="size-4" />Start new assessment</Link></Button>
            <Button variant="danger" size="md" onClick={() => setDel(true)} aria-label="Delete assessment"><Trash2 className="size-4" /></Button></>}
        </div>
      </div>
      {dlErr && <Notice tone="warn" className="mb-4">{dlErr}</Notice>}

      {d.urgent_symptoms.length > 0 && !running && (
        <Notice tone="urgent" className="mb-5" title="You reported symptoms that can need urgent care">
          {meta.urgent_symptoms.filter((s) => d.urgent_symptoms.includes(s.id)).map((s) => s.label).join('; ')}. Please seek medical evaluation now instead of relying on this tool. The estimates below are educational only.</Notice>)}

      {(running || prog.events.length > 0) && (
        <Card className="mb-6">
          <CardHeader title={running ? 'Live agent workflow' : 'Agent workflow'} sub={running ? 'Each step below is written by the backend as it happens.' : `Run ${prog.run} of the LangGraph workflow`} />
          <CardBody className="space-y-5"><Pipeline agents={meta.agents} events={prog.events} executions={prog.executions} status={prog.status} />
            {running || d.status !== 'completed' ? <EventLog events={prog.events} live={running} className="max-h-64" />
              : <details className="group"><summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-brand"><ScrollText className="size-4" />Show execution log ({prog.events.length} events)<ChevronDown className="size-4 transition group-open:rotate-180" /></summary><EventLog events={prog.events} className="mt-3 max-h-72" /></details>}
            {prog.error && <Notice tone="warn">{prog.error}</Notice>}
          </CardBody>
        </Card>)}

      {!running && d.status === 'needs_correction' && <Correction d={d} meta={meta} onDone={() => { setReloaded(''); reload() }} />}
      {!running && d.status === 'failed' && <FailedView d={d} />}
      {!running && d.status === 'completed' && d.summary && <Results d={d} />}
      <Confirm open={del} onOpenChange={setDel} title="Delete this assessment?" text="The answers, results, agent log and reports for this assessment will be permanently deleted." confirmLabel="Delete" onConfirm={remove} busy={busy} />
    </div>
  )
}

function FailedView({ d }: { d: Detail }) {
  return <Notice tone="warn" title="No estimates were produced">{d.failure ? <><strong>{d.failure.agent}</strong> reported: {d.failure.message}. </> : null}Because a step failed, the app shows no predictions rather than inventing any. The PDF report records the failure.</Notice>
}

function Correction({ d, meta, onDone }: { d: Detail; meta: Meta; onDone: () => void }) {
  const bad = d.validation?.errors ?? []
  const [vals, setVals] = useState<Values>(() => Object.fromEntries(Object.entries(d.parameters).map(([k, v]) => [k, v == null ? '' : String(v)])))
  const [errs, setErrs] = useState<Record<string, string | null>>({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null)
  const fields = meta.features.filter((f) => bad.some((b) => b.field === f.name))
  const send = async () => {
    const e: Record<string, string | null> = {}; fields.forEach((f) => { e[f.name] = validateField(f, vals[f.name]) }); setErrs(e)
    if (Object.values(e).some(Boolean)) return
    setBusy(true); setErr(null)
    try {
      const parameters = Object.fromEntries(meta.features.map((f) => [f.name, vals[f.name] === '' ? null : Number(vals[f.name])]))
      await api(`/assessments/${d.id}/resubmit`, { method: 'POST', body: { parameters, urgent_symptoms: d.urgent_symptoms, threshold: d.threshold, selected_model: d.selected_model } })
      onDone()
    } catch (x) { setErr(x instanceof Error ? x.message : 'Could not resubmit.'); setBusy(false) }
  }
  return (
    <Card><CardHeader title="Please correct these values" sub="The Patient Intake Agent stopped the workflow. No model was run and nothing was estimated." />
      <CardBody className="space-y-5">
        {bad.map((b) => <p key={b.field} className="text-sm text-slate">{b.message}</p>)}
        <div className="grid gap-5 sm:grid-cols-2">{fields.map((f) => <ParamField key={f.name} meta={f} value={vals[f.name] ?? ''} onChange={(v) => setVals({ ...vals, [f.name]: v })} error={errs[f.name]} />)}</div>
        {err && <Notice tone="warn">{err}</Notice>}
        <Button onClick={send} loading={busy}><RotateCcw className="size-4" />Resubmit to the agents</Button>
      </CardBody></Card>
  )
}

function Results({ d }: { d: Detail }) {
  const s = d.summary!
  const cat = CATEGORY[s.category]
  const [model, setModel] = useState('Logistic Regression')
  const chart = d.predictions.map((p) => ({ name: p.model_name, value: Math.round(p.estimated_probability * 1000) / 10, cls: p.predicted_class }))
  const contrib = model === 'Logistic Regression' && d.explanation ? d.explanation.logistic : d.explanation?.per_model[model] ?? []
  const cdata = contrib.slice(0, 8).map((c) => ({ name: c.label, value: Math.round(c.contribution * 1000) / 1000, sub: c.value_label }))
  const narrative = s.narratives?.report ?? null
  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="overflow-hidden">
          <div className="grid lg:grid-cols-[auto_1fr]">
            <div className="grid place-items-center bg-ink-deep p-8 text-white lg:w-72">
              <Ring value={s.agreement} />
              <p className="mt-3 text-center text-sm font-semibold text-white/70">Model agreement</p>
            </div>
            <CardBody className="sm:p-8">
              <div className="flex flex-wrap items-center gap-2"><Badge tone={cat.tone}>{cat.short}</Badge><Badge tone="neutral">Threshold {d.threshold.toFixed(2)}</Badge></div>
              <h2 className="mt-3 text-xl font-bold leading-snug sm:text-2xl">{s.category === 'mixed' ? 'Your submitted information produced varying estimates across the machine learning models.' : cat.label + '.'}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-slate">{narrative?.text ?? s.label}</p>
              <p className="mt-3 text-xs text-muted">{narrative?.source === 'llm' ? `Text written by ${narrative.provider} (${narrative.model}) from the computed facts.` : 'Text written from a template, no language model was used.'} Agreement is how many models lean the same way. It is not clinical certainty.</p>
              <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
                <div><dt className="text-slate">Lean towards disease pattern</dt><dd className="mt-1 text-xl font-bold">{s.models_positive} of {s.models_total}</dd></div>
                <div><dt className="text-slate">Average estimate</dt><dd className="mt-1 text-xl font-bold">{pct(s.mean_probability)}</dd></div>
                <div><dt className="text-slate">Spread between models</dt><dd className="mt-1 text-xl font-bold">{(s.spread * 100).toFixed(0)} pts</dd></div>
              </dl>
            </CardBody>
          </div>
        </Card>
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Estimates from five models" sub="Estimated probability of resembling a patient with heart disease in the dataset. The dashed line is your threshold." />
          <CardBody>
            <div className="h-64" role="img" aria-label={`Bar chart of estimated probabilities: ${chart.map((c) => `${c.name} ${c.value}%`).join(', ')}`}>
              <ResponsiveContainer><BarChart data={chart} margin={{ top: 18, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e6edf5" /><XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52667a' }} tickFormatter={(v: string) => v.replace('Logistic Regression', 'Logistic').replace('Random Forest', 'Forest').replace('Decision Tree', 'Tree')} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} />
                <RTooltip cursor={{ fill: '#f1f5fb' }} formatter={(v) => [`${v}%`, 'Estimate']} contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} />
                <ReferenceLine y={d.threshold * 100} stroke="#102a43" strokeDasharray="5 4" />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={56}>{chart.map((c) => <Cell key={c.name} fill={MODEL_COLORS[c.name]} />)}<LabelList dataKey="value" position="top" formatter={(v) => `${v}%`} style={{ fontSize: 12, fontWeight: 700, fill: '#102a43' }} /></Bar>
              </BarChart></ResponsiveContainer>
            </div>
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Each model's call" />
          <CardBody className="space-y-2.5 pt-3">
            {d.predictions.map((p) => (
              <div key={p.model_name} className="flex items-center justify-between rounded-xl border border-line px-3.5 py-2.5">
                <div className="flex items-center gap-2.5"><span className="size-3 rounded-full" style={{ background: MODEL_COLORS[p.model_name] }} /><span className="text-sm font-bold">{p.model_name}</span>{p.model_name === d.selected_model && <Badge tone="blue">Highlighted</Badge>}</div>
                <div className="text-right"><p className="text-sm font-bold">{pct(p.estimated_probability, 1)}</p><p className="text-xs text-slate">{p.predicted_class ? 'Disease pattern' : 'No disease pattern'}</p></div>
              </div>))}
          </CardBody>
        </Card>
      </div>

      {d.explanation && (
        <Card>
          <CardHeader title="What moved the estimate" sub="Bars to the right pushed the estimate towards the disease pattern, bars to the left pushed it away." />
          <CardBody className="space-y-5">
            <div role="tablist" aria-label="Choose a model" className="flex flex-wrap gap-2">
              {d.predictions.map((p) => (
                <button key={p.model_name} role="tab" aria-selected={model === p.model_name} onClick={() => setModel(p.model_name)}
                  className={cn('rounded-full border px-3.5 py-1.5 text-sm font-semibold transition', model === p.model_name ? 'border-ink bg-ink text-white' : 'border-line text-slate hover:border-brand/40')}>{p.model_name}</button>))}
            </div>
            <div className="h-72" role="img" aria-label={`Input contributions for ${model}: ${cdata.map((c) => `${c.name} ${c.value}`).join(', ')}`}>
              <ResponsiveContainer><BarChart data={cdata} layout="vertical" margin={{ left: 8, right: 24 }}>
                <CartesianGrid horizontal={false} stroke="#e6edf5" /><XAxis type="number" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={230} tick={{ fontSize: 12, fill: '#102a43' }} axisLine={false} tickLine={false} tickFormatter={(v: string) => v.length > 36 ? v.slice(0, 35) + '...' : v} />
                <RTooltip cursor={{ fill: '#f1f5fb' }} formatter={(v, _n, p) => [`${Number(v) > 0 ? '+' : ''}${v}`, (p.payload as { sub: string }).sub]} contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} />
                <ReferenceLine x={0} stroke="#102a43" />
                <Bar dataKey="value" radius={4} maxBarSize={22}>{cdata.map((c, i) => <Cell key={i} fill={c.value > 0 ? '#E11D48' : '#2563EB'} />)}</Bar>
              </BarChart></ResponsiveContainer>
            </div>
            <p className="text-xs text-muted">{model === 'Logistic Regression' ? 'Exact contribution to the log-odds, relative to an average patient in the training data.' : 'Change in estimated probability when this input is replaced by the typical training value.'} {d.explanation.method} These describe the model, not the cause of any condition.</p>
            <p className="rounded-xl bg-mist p-4 text-[15px] leading-relaxed">{d.explanation.narrative.text}</p>
            {d.explanation.disagreement && d.explanation.disagreement.drivers.length > 0 && (
              <Notice tone="warn" title="Why the models disagree">The Explainability Agent investigated the split between {d.explanation.disagreement.models_positive.join(', ')} and {d.explanation.disagreement.models_negative.join(', ')}. They read these inputs most differently: <strong>{d.explanation.disagreement.drivers.map((x) => x.label).join(', ')}</strong>. Different algorithms weigh the same inputs in different ways.</Notice>)}
          </CardBody>
        </Card>)}

      {d.analysis && (
        <Card><CardHeader title="Data observations" sub="Reference ranges and how your values compare with the 303 patients in the dataset." />
          <CardBody className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              {d.analysis.reference_bands.map((b) => <Obs key={b.field} text={b.text} flag={b.flag} />)}
              {d.analysis.patterns.map((b) => <Obs key={b.id} text={b.text} flag />)}
              {d.analysis.warnings.map((w) => <Obs key={w.field} text={w.message} flag />)}
            </div>
            <ul className="space-y-2 text-sm text-slate">{d.analysis.dataset_position.map((p) => <li key={p.field} className={cn('rounded-lg px-3 py-2', p.unusual ? 'bg-amber-tint text-ink' : 'bg-mist')}>{p.text}</li>)}</ul>
          </CardBody></Card>)}

      {d.research && (
        <Card><CardHeader title="Learn more about your indicators" sub="General education from trusted health organisations. Passages tagged 'related to your results' were picked because one of your inputs was flagged or influential." />
          <CardBody>
            {!d.research.available ? <Notice tone="warn" title="Educational sources are unavailable">{d.research.limitation}</Notice> : (
              <div className="grid gap-4 md:grid-cols-2">
                {d.research.entries.map((e) => (
                  <article key={e.id} className="flex flex-col rounded-xl border border-line p-4">
                    <div className="flex items-center justify-between gap-2"><h3 className="font-bold">{e.title}</h3><Badge tone={e.personalised ? 'blue' : 'neutral'}>{e.personalised ? 'Related to your results' : 'General information'}</Badge></div>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-slate">{e.summary}</p>
                    <a href={e.source.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"><ExternalLink className="size-3.5" />{e.source.publisher}: {e.source.title}</a>
                  </article>))}
              </div>)}
          </CardBody></Card>)}

      <Card className="border-rose/25 bg-rose-tint/50"><CardBody>
        <h3 className="font-bold text-rose">Medical disclaimer</h3>
        <p className="mt-2 text-sm leading-relaxed text-ink/80">{d.disclaimer}</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate">{d.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
      </CardBody></Card>
      <div className="flex justify-center pb-2"><Button asChild size="lg"><Link to="/app/assessment/new"><Send className="size-4" />Start new assessment</Link></Button></div>
    </div>
  )
}

function Obs({ text, flag }: { text: string; flag?: boolean }) {
  return <p className={cn('rounded-xl border-l-4 bg-mist px-4 py-3 text-sm leading-relaxed', flag ? 'border-amber' : 'border-teal')}>{text}</p>
}

function Ring({ value }: { value: number }) {
  const r = 52, c = 2 * Math.PI * r
  return (
    <div className="relative size-36" role="img" aria-label={`Model agreement ${Math.round(value * 100)} percent`}>
      <svg viewBox="0 0 120 120" className="-rotate-90"><circle cx="60" cy="60" r={r} fill="none" stroke="rgb(255 255 255 / .12)" strokeWidth="9" />
        <motion.circle cx="60" cy="60" r={r} fill="none" stroke="#14B8A6" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value) }} transition={{ duration: 1.2, ease: 'easeOut' }} /></svg>
      <div className="absolute inset-0 grid place-items-center font-display text-3xl font-semibold">{Math.round(value * 100)}%</div>
    </div>
  )
}
