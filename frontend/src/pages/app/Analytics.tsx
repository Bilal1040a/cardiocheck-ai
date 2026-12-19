import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { PageHead } from '@/components/PageHead'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Empty, ErrorBox, Skeleton } from '@/components/ui/misc'
import { MODEL_COLORS } from '@/lib/format'
import { useApi } from '@/lib/hooks'
import type { Brief, Meta } from '@/lib/types'
import { fmtDate } from '@/lib/utils'

interface Resp { assessments: Brief[]; categories: Record<string, number>; reference: Record<string, { min: number; max: number; p25: number; p75: number; median: number }> | null }

export default function Analytics() {
  const { data, error, reload } = useApi<Resp>('/analytics')
  const { data: meta } = useApi<Meta>('/meta')
  const [param, setParam] = useState('trestbps')
  if (error) return <ErrorBox message={error} retry={reload} />
  if (!data || !meta) return <Skeleton className="h-96" />
  const A = data.assessments
  if (A.length === 0) return <><PageHead title="Health analytics" /><Card><Empty icon={<BarChart3 className="size-7" />} title="No completed assessments yet" text="Charts here are drawn from your own completed assessments, so they appear after your first one." action={<Button asChild><Link to="/app/assessment/new">Start an assessment</Link></Button>} /></Card></>
  const numeric = meta.features.filter((f) => f.kind === 'number')
  const pf = numeric.find((f) => f.name === param)!
  const band = data.reference?.[param]
  const trend = A.map((a) => ({ date: fmtDate(a.date), 'Average': +((a.mean_probability ?? 0) * 100).toFixed(1), ...Object.fromEntries(a.predictions.map((p) => [p.model_name, +(p.estimated_probability * 100).toFixed(1)])) }))
  const ptrend = A.map((a) => ({ date: fmtDate(a.date), value: a.parameters[param] }))
  const cats = [{ name: 'Models lean lower', key: 'all_negative', color: '#14B8A6' }, { name: 'Models disagree', key: 'mixed', color: '#F59E0B' }, { name: 'Models lean higher', key: 'all_positive', color: '#E11D48' }].map((c) => ({ ...c, value: data.categories[c.key] }))
  const axis = { tick: { fontSize: 12, fill: '#52667a' }, axisLine: false, tickLine: false } as const
  return (
    <div className="space-y-6">
      <PageHead title="Health analytics" sub={`Trends across your ${A.length} completed assessment${A.length > 1 ? 's' : ''}. Estimates are model outputs, not measurements of your health.`} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2"><CardHeader title="Estimates over time" sub="Each model's estimated probability for every assessment." />
          <CardBody><div className="h-72" role="img" aria-label="Line chart of model estimates over time"><ResponsiveContainer><LineChart data={trend} margin={{ left: -16 }}><CartesianGrid vertical={false} stroke="#e6edf5" /><XAxis dataKey="date" {...axis} /><YAxis domain={[0, 100]} unit="%" {...axis} /><RTooltip contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} formatter={(v) => `${v}%`} /><Legend wrapperStyle={{ fontSize: 12 }} />
            {meta.models.map((m) => <Line key={m} type="monotone" dataKey={m} stroke={MODEL_COLORS[m]} strokeWidth={1.8} dot={{ r: 3 }} strokeOpacity={0.7} />)}
            <Line type="monotone" dataKey="Average" stroke="#E11D48" strokeWidth={3.5} dot={{ r: 5 }} /></LineChart></ResponsiveContainer></div></CardBody></Card>
        <Card><CardHeader title="How the models agreed" sub="Number of assessments in each group." />
          <CardBody><div className="h-72"><ResponsiveContainer><BarChart data={cats} layout="vertical" margin={{ left: 8 }}><CartesianGrid horizontal={false} stroke="#e6edf5" /><XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="name" width={120} {...axis} /><RTooltip cursor={{ fill: '#f1f5fb' }} contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} />
            <Bar dataKey="value" radius={6} maxBarSize={28}>{cats.map((c) => <Cell key={c.key} fill={c.color} />)}</Bar></BarChart></ResponsiveContainer></div></CardBody></Card>
      </div>
      <Card><CardHeader title="Track one indicator" sub="The shaded band is the middle half of the 303 dataset patients, for context." action={
        <select aria-label="Indicator" value={param} onChange={(e) => setParam(e.target.value)} className="h-10 rounded-xl border border-line bg-white px-3 text-sm font-semibold">{numeric.map((f) => <option key={f.name} value={f.name}>{f.label}</option>)}</select>} />
        <CardBody><div className="h-64"><ResponsiveContainer><LineChart data={ptrend} margin={{ left: -8 }}><CartesianGrid vertical={false} stroke="#e6edf5" /><XAxis dataKey="date" {...axis} /><YAxis unit={pf.unit ? ` ${pf.unit === 'mm Hg' ? '' : ''}` : ''} domain={['auto', 'auto']} {...axis} />
          {band && <ReferenceArea y1={band.p25} y2={band.p75} fill="#14B8A6" fillOpacity={0.12} />}<RTooltip contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} formatter={(v) => [`${v} ${pf.unit ?? ''}`, pf.label]} />
          <Line type="monotone" dataKey="value" stroke="#2563EB" strokeWidth={3} dot={{ r: 5 }} /></LineChart></ResponsiveContainer></div></CardBody></Card>
    </div>
  )
}
