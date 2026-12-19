import { Activity, ArrowRight, BarChart3, Bot, ClipboardPlus, FileText, FlaskConical, History, Layers } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { PageHead } from '@/components/PageHead'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Badge, Empty, ErrorBox, Skeleton, StatusBadge } from '@/components/ui/misc'
import { CATEGORY } from '@/lib/format'
import { useApi } from '@/lib/hooks'
import type { Brief, Execution } from '@/lib/types'
import { fmtDate, fmtMs, pct } from '@/lib/utils'
import { motion } from 'framer-motion'

interface Dash { total: number; completed: number; latest: Brief | null; models_analyzed: number; reports: number; recent: Brief[]; executions: Execution[]
  model_performance: { model: string; accuracy: number; f1: number; roc_auc: number; cv_accuracy: number }[]; pending_correction: number; series: { date: string; mean_probability: number }[] }

export default function Overview() {
  const { data: d, error, reload } = useApi<Dash>('/dashboard')
  if (error) return <ErrorBox message={error} retry={reload} />
  if (!d) return <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-80" /></div>
  const cat = d.latest?.category ? CATEGORY[d.latest.category] : null
  const cards = [
    { icon: ClipboardPlus, label: 'Total Assessments', value: String(d.total), sub: `${d.completed} completed`, tint: 'bg-brand-tint text-brand' },
    { icon: Activity, label: 'Latest Risk Estimate', value: d.latest ? pct(d.latest.mean_probability) : '-', sub: cat ? cat.short : 'No assessment yet', tint: 'bg-rose-tint text-rose' },
    { icon: Layers, label: 'Models Analyzed', value: String(d.models_analyzed), sub: 'Per assessment', tint: 'bg-teal-tint text-teal-dark' },
    { icon: FileText, label: 'Reports Generated', value: String(d.reports), sub: 'Downloadable PDFs', tint: 'bg-amber-tint text-amber' },
  ]
  const quick = [
    { to: '/app/assessment/new', icon: ClipboardPlus, label: 'Start New Assessment', primary: true }, { to: '/app/assessments', icon: History, label: 'View Previous Results' },
    { to: '/app/agents', icon: Bot, label: 'Open AI Agent Center' }, { to: '/app/lab', icon: FlaskConical, label: 'Explore Model Laboratory' },
  ]
  return (
    <div className="space-y-6">
      <PageHead title="Overview" sub="Your assessments, the agents' recent work and how the five models performed on held-out patients." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c, i) => (
          <motion.div key={c.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <Card className="p-5 transition hover:-translate-y-0.5 hover:shadow-lift"><div className="flex items-center justify-between"><p className="text-sm font-semibold text-slate">{c.label}</p><span className={`grid size-10 place-items-center rounded-xl ${c.tint}`}><c.icon className="size-5" /></span></div>
              <p className="mt-3 font-display text-3xl font-semibold">{c.value}</p><p className="mt-1 text-sm text-slate">{c.sub}</p></Card>
          </motion.div>))}
      </div>
      {d.pending_correction > 0 && <Card className="border-amber/30 bg-amber-tint p-4 text-sm"><strong>{d.pending_correction}</strong> assessment(s) need corrected values. <Link to="/app/assessments" className="font-bold text-brand underline">Open history</Link></Card>}
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Recent assessments" action={<Button asChild variant="ghost" size="sm"><Link to="/app/assessments">View all <ArrowRight className="size-4" /></Link></Button>} />
          {d.recent.length === 0 ? <Empty icon={<ClipboardPlus className="size-7" />} title="No assessments yet" text="Answer 13 questions and watch six agents work through them." action={<Button asChild><Link to="/app/assessment/new">Start your first assessment</Link></Button>} /> : (
            <div className="overflow-x-auto px-2 pb-3 pt-2"><table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs text-muted"><tr><th className="px-4 py-2 font-semibold">Date</th><th className="px-4 py-2 font-semibold">Outcome</th><th className="px-4 py-2 font-semibold">Avg estimate</th><th className="px-4 py-2 font-semibold">Status</th></tr></thead>
              <tbody>{d.recent.map((a) => (
                <tr key={a.id} className="border-t border-line transition hover:bg-mist/70"><td className="px-4 py-3"><Link to={`/app/assessments/${a.id}`} className="font-bold text-ink hover:text-brand">{fmtDate(a.date, true)}</Link></td>
                  <td className="px-4 py-3 text-slate">{a.category ? CATEGORY[a.category].short : '-'}</td><td className="px-4 py-3 font-bold">{pct(a.mean_probability)}</td><td className="px-4 py-3"><StatusBadge status={a.status} /></td></tr>))}</tbody></table></div>)}
        </Card>
        <Card>
          <CardHeader title="Quick actions" />
          <CardBody className="grid gap-2.5 pt-4">{quick.map((q) => (
            <Link key={q.to} to={q.to} className={`group flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-bold transition ${q.primary ? 'border-brand bg-brand text-white hover:bg-brand-dark' : 'border-line hover:border-brand/40 hover:bg-brand-tint/40'}`}>
              <q.icon className="size-5" />{q.label}<ArrowRight className="ml-auto size-4 transition group-hover:translate-x-1" /></Link>))}</CardBody>
        </Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Model performance" sub="Accuracy on 61 held-out patients, and 5-fold cross-validation on the training patients. Measured, not quoted." />
          <CardBody><div className="h-64" role="img" aria-label="Bar chart comparing test and cross-validated accuracy of five models"><ResponsiveContainer>
            <BarChart data={d.model_performance.map((m) => ({ name: m.model, Test: +(m.accuracy * 100).toFixed(1), 'Cross-validation': +(m.cv_accuracy * 100).toFixed(1) }))} margin={{ left: -16, top: 8 }}>
              <CartesianGrid vertical={false} stroke="#e6edf5" /><XAxis dataKey="name" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} tickFormatter={(v: string) => v.replace('Logistic Regression', 'Logistic').replace('Random Forest', 'Forest').replace('Decision Tree', 'Tree')} />
              <YAxis domain={[50, 100]} unit="%" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} /><RTooltip cursor={{ fill: '#f1f5fb' }} contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} formatter={(v) => `${v}%`} />
              <Bar dataKey="Test" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={30} /><Bar dataKey="Cross-validation" fill="#14B8A6" radius={[6, 6, 0, 0]} maxBarSize={30} />
            </BarChart></ResponsiveContainer></div>
            <p className="mt-2 text-xs text-muted">Both bars are shown because a single small test set can be lucky. <Link to="/app/lab" className="font-semibold text-brand underline">Open the Model Laboratory</Link> for precision, recall, ROC and the threshold slider.</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="AI agent activity" action={<Link to="/app/agents" className="text-sm font-semibold text-brand hover:underline">Agent Center</Link>} />
          <CardBody className="space-y-2 pt-3">{d.executions.length === 0 ? <p className="text-sm text-slate">Agent runs appear here once you submit an assessment.</p> : d.executions.slice(0, 6).map((x) => (
            <div key={x.id} className="flex items-center justify-between gap-3 rounded-xl bg-mist px-3.5 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-bold">{x.agent_name}</p><p className="text-xs text-slate">{fmtMs(x.execution_time)} / {fmtDate(x.created_at, true)}</p></div><StatusBadge status={x.status} /></div>))}</CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Health analytics" sub="Average model estimate for each completed assessment over time." action={<Link to="/app/analytics" className="flex items-center gap-1 text-sm font-semibold text-brand hover:underline"><BarChart3 className="size-4" />Open analytics</Link>} />
        <CardBody>{d.series.length < 2 ? <p className="py-8 text-center text-sm text-slate">Complete at least two assessments to see a trend. Your {d.series.length === 1 ? 'first' : 'results'} will appear here.</p> : (
          <div className="h-56"><ResponsiveContainer><AreaChart data={d.series.map((s) => ({ date: fmtDate(s.date), value: +(s.mean_probability * 100).toFixed(1) }))} margin={{ left: -16 }}>
            <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563EB" stopOpacity=".25" /><stop offset="1" stopColor="#2563EB" stopOpacity="0" /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="#e6edf5" /><XAxis dataKey="date" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: '#52667a' }} axisLine={false} tickLine={false} />
            <RTooltip contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} formatter={(v) => [`${v}%`, 'Average estimate']} /><Area type="monotone" dataKey="value" stroke="#2563EB" strokeWidth={2.5} fill="url(#g)" /></AreaChart></ResponsiveContainer></div>)}</CardBody>
      </Card>
      <p className="text-center text-xs text-muted"><Badge>Educational prototype</Badge> Estimates are not a diagnosis.</p>
    </div>
  )
}
