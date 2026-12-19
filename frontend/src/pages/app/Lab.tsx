import { CheckCircle2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { PageHead } from '@/components/PageHead'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ErrorBox, Hint, Notice, Skeleton } from '@/components/ui/misc'
import { api } from '@/lib/api'
import { MODEL_COLORS } from '@/lib/format'
import { useApi } from '@/lib/hooks'
import type { Metrics, ModelLab } from '@/lib/types'
import { cn, pct } from '@/lib/utils'

/** Same arithmetic as the backend's metrics_at(), so the slider updates instantly. */
function metricsAt(y: number[], p: number[], thr: number) {
  let tp = 0, fp = 0, tn = 0, fn = 0
  y.forEach((t, i) => { const pred = p[i] >= thr ? 1 : 0; if (pred && t) tp++; else if (pred && !t) fp++; else if (!pred && !t) tn++; else fn++ })
  const div = (a: number, b: number) => (b ? a / b : 0)
  const precision = div(tp, tp + fp), recall = div(tp, tp + fn)
  return { tp, fp, tn, fn, accuracy: div(tp + tn, y.length), precision, recall, specificity: div(tn, tn + fp), f1: div(2 * precision * recall, precision + recall) }
}

export default function Lab() {
  const { data, error, reload } = useApi<ModelLab>('/lab')
  const [thr, setThr] = useState(0.5); const [sel, setSel] = useState('Logistic Regression')
  const [check, setCheck] = useState<{ ok: boolean } | null>(null)
  const rows = useMemo(() => data ? Object.entries(data.models).map(([name, m]) => ({ name, ...metricsAt(data.y_test, m.test_probabilities, thr), roc_auc: m.at_threshold.roc_auc, cv: m.cv })) : [], [data, thr])
  useEffect(() => {
    if (!data) return
    const t = setTimeout(async () => {
      try { const s = await api<Metrics>(`/lab/evaluate?model=${encodeURIComponent(sel)}&threshold=${thr}`); const l = rows.find((r) => r.name === sel)!
        setCheck({ ok: Math.abs(s.accuracy - l.accuracy) < 1e-9 && s.confusion.tp === l.tp && s.confusion.fn === l.fn && s.confusion.fp === l.fp && s.confusion.tn === l.tn }) } catch { setCheck(null) }
    }, 350)
    return () => clearTimeout(t)
  }, [thr, sel, data, rows])
  if (error) return <ErrorBox message={error} retry={reload} />
  if (!data) return <Skeleton className="h-96" />
  const cur = rows.find((r) => r.name === sel)!
  const roc = data.models[sel].roc
  const rocData = (name: string) => data.models[name].roc.fpr.map((x, i) => ({ x, y: data.models[name].roc.tpr[i] }))
  const pointFor = (name: string) => { const r = rows.find((q) => q.name === name)!; return { x: 1 - r.specificity, y: r.recall } }
  const ds = data.dataset
  return (
    <div className="space-y-6">
      <PageHead title="Model Laboratory" sub={`Five models trained on ${ds.n_train} patients and tested on ${ds.n_test} patients they never saw. Every number is computed from the saved test predictions.`} />
      <Card className="sticky top-[4.25rem] z-20 shadow-lift">
        <CardBody className="grid gap-4 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <label htmlFor="thr" className="flex items-center gap-2 text-sm font-bold">Decision threshold <span className="rounded-lg bg-brand-tint px-2 py-0.5 font-display text-brand">{thr.toFixed(2)}</span>
              <Hint text="A model counts a patient as 'disease pattern' when its estimated probability is at or above this value. Lowering it catches more true cases (higher sensitivity) but raises false alarms (lower specificity)." /></label>
            <input id="thr" type="range" min={0.05} max={0.95} step={0.01} value={thr} onChange={(e) => setThr(Number(e.target.value))} className="mt-3 w-full accent-[#2563eb]" />
            <div className="flex justify-between text-xs text-muted"><span>Catch more cases</span><span>Fewer false alarms</span></div>
          </div>
          <div className="text-xs text-slate sm:w-56">{check?.ok && <p className="flex items-center gap-1.5 font-semibold text-teal-dark"><CheckCircle2 className="size-4" />Cross-checked with the server</p>}
            <button className="mt-1 font-semibold text-brand hover:underline" onClick={() => setThr(0.5)}>Reset to 0.50</button></div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Metrics at this threshold" sub="Highest value in each column is highlighted. ROC-AUC does not depend on the threshold." />
        <div className="overflow-x-auto p-2"><table className="w-full min-w-[680px] text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2 font-semibold">Model</th>{['Accuracy', 'Precision', 'Recall', 'F1', 'ROC-AUC', 'CV accuracy'].map((h) => <th key={h} className="px-4 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => {
            const best = (k: 'accuracy' | 'precision' | 'recall' | 'f1' | 'roc_auc') => r[k] === Math.max(...rows.map((q) => q[k]))
            const cell = (k: 'accuracy' | 'precision' | 'recall' | 'f1' | 'roc_auc') => <td className={cn('px-4 py-3', best(k) && 'font-bold text-teal-dark')}>{pct(r[k], 1)}</td>
            return <tr key={r.name} onClick={() => setSel(r.name)} className={cn('cursor-pointer border-t border-line transition hover:bg-mist/70', sel === r.name && 'bg-brand-tint/40')}>
              <td className="px-4 py-3 font-bold"><span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: MODEL_COLORS[r.name] }} />{r.name}</td>{cell('accuracy')}{cell('precision')}{cell('recall')}{cell('f1')}{cell('roc_auc')}
              <td className="px-4 py-3 text-slate">{pct(r.cv.accuracy_mean, 1)} <span className="text-xs text-muted">+/- {(r.cv.accuracy_std * 100).toFixed(1)}</span></td></tr>
          })}</tbody></table></div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Confusion matrix: ${sel}`} sub="Click a row above to switch model." />
          <CardBody>
            <div className="grid grid-cols-[auto_1fr_1fr] gap-2 text-center text-sm">
              <div /><div className="font-semibold text-slate">Predicted: no disease</div><div className="font-semibold text-slate">Predicted: disease</div>
              <div className="flex items-center font-semibold text-slate [writing-mode:vertical-rl] rotate-180">Actual: no disease</div>
              <Cell n={cur.tn} label="True negatives" good /><Cell n={cur.fp} label="False alarms" />
              <div className="flex items-center font-semibold text-slate [writing-mode:vertical-rl] rotate-180">Actual: disease</div>
              <Cell n={cur.fn} label="Missed cases" /><Cell n={cur.tp} label="True positives" good />
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm"><div className="rounded-xl bg-mist p-3"><dt className="flex items-center gap-1.5 text-slate">Sensitivity (recall)<Hint text="Of the patients who really had the disease, how many the model caught." /></dt><dd className="text-xl font-bold">{pct(cur.recall, 1)}</dd></div>
              <div className="rounded-xl bg-mist p-3"><dt className="flex items-center gap-1.5 text-slate">Specificity<Hint text="Of the patients without the disease, how many the model correctly cleared." /></dt><dd className="text-xl font-bold">{pct(cur.specificity, 1)}</dd></div></dl>
            <p className="mt-3 text-xs text-muted">Move the threshold left and sensitivity rises while specificity falls. That trade-off is the whole point of the slider.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="ROC curves" sub={`Dot = ${sel} at threshold ${thr.toFixed(2)}`} />
          <CardBody><div className="h-80" role="img" aria-label="ROC curves for five models"><ResponsiveContainer>
            <LineChart margin={{ left: -10, right: 8, top: 8 }}><CartesianGrid stroke="#e6edf5" /><XAxis type="number" dataKey="x" domain={[0, 1]} tick={{ fontSize: 12, fill: '#52667a' }} label={{ value: 'False positive rate', position: 'insideBottom', offset: -2, fontSize: 12, fill: '#52667a' }} height={42} />
              <YAxis type="number" domain={[0, 1]} tick={{ fontSize: 12, fill: '#52667a' }} label={{ value: 'True positive rate', angle: -90, position: 'insideLeft', fontSize: 12, fill: '#52667a', dx: 8 }} />
              <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#9aa9bb" strokeDasharray="4 4" />
              {Object.keys(data.models).map((n) => <Line key={n} data={rocData(n)} dataKey="y" name={n} dot={false} type="stepAfter" stroke={MODEL_COLORS[n]} strokeWidth={n === sel ? 3.5 : 1.5} strokeOpacity={n === sel ? 1 : 0.45} isAnimationActive={false} />)}
              <ReferenceDot {...pointFor(sel)} r={7} fill="#ff4057" stroke="#fff" strokeWidth={2} /><Legend wrapperStyle={{ fontSize: 12 }} /><RTooltip contentStyle={{ borderRadius: 12, border: '1px solid #dce5f0' }} formatter={(v) => Number(v).toFixed(2)} labelFormatter={() => ''} /></LineChart></ResponsiveContainer></div>
            <p className="mt-2 text-xs text-muted">The dashed diagonal is guessing. The higher a curve bows towards the top left, the better it separates patients. {roc.fpr.length} points for the selected model.</p></CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Read these numbers carefully" />
        <CardBody className="space-y-3 text-[15px] leading-relaxed text-slate">
          <p><strong className="text-ink">Why there is a test set and cross-validation.</strong> Models were fitted on {ds.n_train} patients ({ds.split}). Missing-value filling and scaling are learned inside each pipeline from training rows only, so nothing from the test patients leaks in. The cross-validation column repeats this 5 times on the training patients ({ds.cv}).</p>
          <p><strong className="text-ink">Why the numbers move so much.</strong> With only {ds.n_test} test patients, one patient changes accuracy by about {(100 / ds.n_test).toFixed(1)} points. Differences of a few points between models are not reliable.</p>
          <Notice tone="warn" title="Limits of the Cleveland dataset">The data has {ds.n} patients from one hospital, collected decades ago, with about twice as many men as women. Good scores here do not mean the models would work on other people.</Notice>
          <p className="text-xs text-muted">Models trained {new Date(data.trained_at).toLocaleString()} with random seed {data.seed}. Test split: {ds.disease} disease and {ds.no_disease} no-disease patients overall.</p>
        </CardBody>
      </Card>
    </div>
  )
}

function Cell({ n, label, good }: { n: number; label: string; good?: boolean }) {
  return <div className={cn('rounded-xl p-4', good ? 'bg-teal-tint text-teal-dark' : 'bg-rose-tint text-rose')}><p className="font-display text-3xl font-semibold">{n}</p><p className="mt-1 text-xs font-semibold">{label}</p></div>
}
