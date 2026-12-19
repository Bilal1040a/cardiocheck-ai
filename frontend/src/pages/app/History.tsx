import { ArrowRight, Download, GitCompareArrows, History as HistoryIcon, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { PageHead } from '@/components/PageHead'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Badge, Confirm, Empty, ErrorBox, Notice, Skeleton, StatusBadge } from '@/components/ui/misc'
import { api, downloadFile } from '@/lib/api'
import { CATEGORY, MODEL_COLORS } from '@/lib/format'
import { useApi } from '@/lib/hooks'
import type { Brief, Meta } from '@/lib/types'
import { cn, fmtDate, pct } from '@/lib/utils'

export default function History() {
  const { data, error, reload } = useApi<Brief[]>('/assessments')
  const { data: meta } = useApi<Meta>('/meta')
  const [sel, setSel] = useState<string[]>([]); const [del, setDel] = useState<Brief | null>(null)
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null)
  if (error) return <ErrorBox message={error} retry={reload} />
  if (!data || !meta) return <Skeleton className="h-96" />
  const chosen = data.filter((a) => sel.includes(a.id) && a.status === 'completed').sort((a, b) => a.date.localeCompare(b.date))
  const toggle = (id: string) => setSel(sel.includes(id) ? sel.filter((s) => s !== id) : sel.length < 6 ? [...sel, id] : sel)
  const remove = async () => { if (!del) return; setBusy(true); try { await api(`/assessments/${del.id}`, { method: 'DELETE' }); setSel(sel.filter((s) => s !== del.id)); setDel(null); reload() } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not delete.'); setDel(null) } finally { setBusy(false) } }
  const dl = async (a: Brief) => {
    try { let url = ''; const r = await api<{ url: string }>(`/assessments/${a.id}/report`, { method: 'POST' }); url = r.url; await downloadFile(url, `CardioCheck-report-${a.id.slice(0, 8)}.pdf`); reload() }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Download failed.') }
  }
  return (
    <div className="space-y-6">
      <PageHead title="Assessment history" sub="Open a result, download its report, or tick two or more completed assessments to compare them over time." action={<Button asChild><Link to="/app/assessment/new">New assessment</Link></Button>} />
      {msg && <Notice tone="warn">{msg}</Notice>}
      <Card>
        {data.length === 0 ? <Empty icon={<HistoryIcon className="size-7" />} title="No assessments yet" text="Your completed assessments are saved here so you can reopen and compare them." action={<Button asChild><Link to="/app/assessment/new">Start an assessment</Link></Button>} /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted"><tr><th className="w-12 px-4 py-3"><span className="sr-only">Compare</span></th><th className="px-3 py-3 font-semibold">Date</th><th className="px-3 py-3 font-semibold">Outcome</th><th className="px-3 py-3 font-semibold">Agreement</th><th className="px-3 py-3 font-semibold">Avg estimate</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-3 py-3 text-right font-semibold">Actions</th></tr></thead>
            <tbody>{data.map((a) => (
              <tr key={a.id} className={cn('border-b border-line/70 transition last:border-0 hover:bg-mist/70', sel.includes(a.id) && 'bg-brand-tint/40')}>
                <td className="px-4 py-3"><input type="checkbox" aria-label={`Compare assessment from ${fmtDate(a.date)}`} disabled={a.status !== 'completed'} checked={sel.includes(a.id)} onChange={() => toggle(a.id)} className="size-4 accent-[#2563eb]" /></td>
                <td className="px-3 py-3"><Link to={`/app/assessments/${a.id}`} className="font-bold hover:text-brand">{fmtDate(a.date, true)}</Link>{a.urgent && <Badge tone="rose" className="ml-2">Urgent symptoms</Badge>}</td>
                <td className="px-3 py-3 text-slate">{a.category ? CATEGORY[a.category].short : '-'}</td><td className="px-3 py-3">{pct(a.agreement)}</td><td className="px-3 py-3 font-bold">{pct(a.mean_probability)}</td><td className="px-3 py-3"><StatusBadge status={a.status} /></td>
                <td className="px-3 py-3"><div className="flex justify-end gap-1">
                  <Button asChild variant="ghost" size="sm"><Link to={`/app/assessments/${a.id}`}>Open <ArrowRight className="size-3.5" /></Link></Button>
                  {(a.status === 'completed' || a.status === 'failed') && <Button variant="ghost" size="sm" onClick={() => dl(a)} aria-label="Download report"><Download className="size-4" /></Button>}
                  {a.status !== 'running' && a.status !== 'queued' && <Button variant="ghost" size="sm" onClick={() => setDel(a)} aria-label="Delete assessment" className="hover:text-rose"><Trash2 className="size-4" /></Button>}</div></td></tr>))}</tbody></table></div>)}
      </Card>
      {sel.length > 0 && chosen.length < 2 && <Notice tone="info">Tick at least two completed assessments to compare them.</Notice>}
      {chosen.length >= 2 && (
        <Card><CardHeader title="Comparison over time" sub={`${chosen.length} assessments, oldest to newest`} action={<GitCompareArrows className="size-5 text-brand" />} />
          <CardBody className="space-y-6">
            <div className="h-72" role="img" aria-label="Line chart of each model's estimate across the chosen assessments"><ResponsiveContainer>
              <LineChart data={chosen.map((a) => ({ date: fmtDate(a.date), ...Object.fromEntries(a.predictions.map((p) => [p.model_name, +(p.estimated_probability * 100).toFixed(1)])) }))} margin={{ left: -16 }}>
                <CartesianGrid vertical={false} stroke="#e6edf5" /><XAxis dataKey="date" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} />
                <RTooltip contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} formatter={(v) => `${v}%`} /><Legend />
                {meta.models.map((m) => <Line key={m} type="monotone" dataKey={m} stroke={MODEL_COLORS[m]} strokeWidth={2.5} dot={{ r: 4 }} />)}</LineChart></ResponsiveContainer></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead className="text-left text-xs text-muted"><tr><th className="py-2 pr-4 font-semibold">Input</th>{chosen.map((a) => <th key={a.id} className="px-3 py-2 font-semibold">{fmtDate(a.date)}</th>)}</tr></thead>
              <tbody>{meta.features.map((f) => {
                const vs = chosen.map((a) => a.parameters[f.name]); const differs = new Set(vs).size > 1
                return <tr key={f.name} className={cn('border-t border-line', differs && 'bg-amber-tint/50')}><td className="py-2 pr-4 text-slate">{f.label}</td>{vs.map((v, i) => <td key={i} className={cn('px-3 py-2', differs && 'font-bold')}>{f.kind === 'choice' ? f.options!.find((o) => o.value === v)?.label ?? v : `${v} ${f.unit ?? ''}`}</td>)}</tr>
              })}</tbody></table>
              <p className="mt-3 text-xs text-muted">Rows that changed between assessments are highlighted. Differences in estimates may come from these changes, or from small-data noise in the models.</p></div>
          </CardBody></Card>)}
      <Confirm open={!!del} onOpenChange={(o) => !o && setDel(null)} title="Delete this assessment?" text={`The assessment from ${del ? fmtDate(del.date, true) : ''}, its agent log and its reports will be permanently deleted.`} confirmLabel="Delete" onConfirm={remove} busy={busy} />
    </div>
  )
}
