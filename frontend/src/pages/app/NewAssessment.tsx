import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, Pencil, Send } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHead } from '@/components/PageHead'
import { ParamField, validateField, type Values } from '@/components/ParamField'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { ErrorBox, Notice, Skeleton } from '@/components/ui/misc'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApi } from '@/lib/hooks'
import type { FeatureMeta, Meta } from '@/lib/types'
import { cn } from '@/lib/utils'

const STEPS = [
  { title: 'About you', sub: 'Basic details and the symptoms you have', groups: ['About you', 'Symptoms'], symptoms: true },
  { title: 'Vitals and blood tests', sub: 'Numbers from a check-up or lab report', groups: ['Vitals and blood tests'] },
  { title: 'Heart tests', sub: 'Results from an ECG and exercise or scan tests', groups: ['Heart tests'] },
  { title: 'Review', sub: 'Check everything before the agents start', groups: [] },
]
const SAMPLE: Values = { age: '63', sex: '1', cp: '1', trestbps: '145', chol: '233', fbs: '1', restecg: '2', thalach: '150', exang: '0', oldpeak: '2.3', slope: '3', ca: '0', thal: '6' }

export const display = (m: FeatureMeta, v: string) => m.kind === 'choice' ? (m.options!.find((o) => String(o.value) === v)?.label ?? v) : `${v} ${m.unit ?? ''}`.trim()

export default function NewAssessment() {
  const { data: meta, error, reload } = useApi<Meta>('/meta')
  const { user } = useAuth()
  const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [vals, setVals] = useState<Values>({})
  const [urgent, setUrgent] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const [model, setModel] = useState(user?.preferences.preferred_model ?? 'Logistic Regression')
  const [threshold, setThreshold] = useState(user?.preferences.default_threshold ?? 0.5)
  const [busy, setBusy] = useState(false); const [submitErr, setSubmitErr] = useState<string | null>(null)

  const fields = useMemo(() => meta?.features ?? [], [meta])
  const stepFields = (i: number) => fields.filter((f) => STEPS[i].groups.includes(f.group))
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }, [step])

  if (error) return <ErrorBox message={error} retry={reload} />
  if (!meta) return <Skeleton className="h-96" />

  const next = () => {
    const errs: Record<string, string | null> = {}
    stepFields(step).forEach((f) => { errs[f.name] = validateField(f, vals[f.name]) })
    setErrors((e) => ({ ...e, ...errs }))
    if (Object.values(errs).some(Boolean)) return
    setStep(step + 1)
  }
  const submit = async () => {
    setBusy(true); setSubmitErr(null)
    try {
      const parameters = Object.fromEntries(fields.map((f) => [f.name, Number(vals[f.name])]))
      const r = await api<{ id: string }>('/assessments', { method: 'POST', body: { parameters, urgent_symptoms: urgent, threshold, selected_model: model } })
      nav(`/app/assessments/${r.id}`)
    } catch (e) { setSubmitErr(e instanceof Error ? e.message : 'Could not submit.'); setBusy(false) }
  }
  const cur = STEPS[step]
  const set = (name: string, v: string) => { setVals({ ...vals, [name]: v }); if (errors[name]) setErrors({ ...errors, [name]: null }) }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHead title="New assessment" sub="Thirteen answers, four short steps. Nothing is guessed: every field is required, and missing values are never filled in for you."
        action={<button type="button" onClick={() => { setVals(SAMPLE); setErrors({}) }} className="text-sm font-semibold text-brand hover:underline">Fill with a sample record for a demo</button>} />
      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s.title} aria-current={i === step ? 'step' : undefined}>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink/8"><motion.div className="h-full bg-brand" initial={false} animate={{ width: i < step ? '100%' : i === step ? '50%' : '0%' }} /></div>
            <p className={cn('mt-2 hidden text-xs font-bold sm:block', i <= step ? 'text-ink' : 'text-muted')}>{i < step && <Check className="mr-1 inline size-3.5 text-teal-dark" />}{s.title}</p>
          </li>
        ))}
      </ol>
      <Card>
        <CardBody className="sm:p-8">
          <p className="text-sm font-semibold text-brand">Step {step + 1} of {STEPS.length}</p>
          <h2 className="mt-1 text-xl font-bold">{cur.title}</h2><p className="mt-1 text-slate">{cur.sub}</p>
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }} className="mt-7 space-y-6">
              {step < 3 && stepFields(step).map((f) => <ParamField key={f.name} meta={f} value={vals[f.name] ?? ''} onChange={(v) => set(f.name, v)} error={errors[f.name]} />)}
              {cur.symptoms && (
                <fieldset className="rounded-xl border border-line p-4">
                  <legend className="px-1.5 text-sm font-semibold">Do you have any of these right now?</legend>
                  <div className="space-y-2.5">
                    {meta.urgent_symptoms.map((s) => (
                      <label key={s.id} className="flex cursor-pointer items-start gap-3 text-sm">
                        <input type="checkbox" className="mt-0.5 size-4 accent-[#be123c]" checked={urgent.includes(s.id)} onChange={(e) => setUrgent(e.target.checked ? [...urgent, s.id] : urgent.filter((u) => u !== s.id))} />{s.label}
                      </label>))}
                  </div>
                  <p className="mt-3 text-xs text-muted">Leave all unticked if none apply.</p>
                </fieldset>)}
              {step < 3 && urgent.length > 0 && (
                <Notice tone="urgent" title="Please get medical help now">These symptoms can need urgent evaluation. Contact your local emergency services or a clinician right away instead of relying on this tool. You can still continue to see the educational results afterwards.</Notice>)}
              {step === 3 && <Review fields={fields} vals={vals} urgent={urgent} meta={meta} edit={setStep} model={model} setModel={setModel} threshold={threshold} setThreshold={setThreshold} />}
            </motion.div>
          </AnimatePresence>
          {submitErr && <Notice tone="warn" className="mt-6">{submitErr}</Notice>}
          <div className="mt-8 flex items-center justify-between border-t border-line pt-6">
            <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0}><ArrowLeft className="size-4" />Previous</Button>
            {step < 3 ? <Button onClick={next}>Next <ArrowRight className="size-4" /></Button> : <Button onClick={submit} loading={busy} size="lg"><Send className="size-4" />Run the agents</Button>}
          </div>
        </CardBody>
      </Card>
      <p className="mt-5 text-center text-xs text-muted">Educational prototype. Read the <Link to="/disclaimer" className="underline">medical disclaimer</Link>.</p>
    </div>
  )
}

function Review({ fields, vals, urgent, meta, edit, model, setModel, threshold, setThreshold }: {
  fields: FeatureMeta[]; vals: Values; urgent: string[]; meta: Meta; edit: (s: number) => void; model: string; setModel: (m: string) => void; threshold: number; setThreshold: (n: number) => void }) {
  return (
    <>
      {urgent.length > 0 && <Notice tone="urgent" title="You reported symptoms that can need urgent care">{meta.urgent_symptoms.filter((s) => urgent.includes(s.id)).map((s) => s.label).join('; ')}. Please seek medical evaluation now. The results below are educational only.</Notice>}
      {STEPS.slice(0, 3).map((s, i) => (
        <section key={s.title}>
          <div className="mb-2 flex items-center justify-between"><h3 className="font-bold">{s.title}</h3>
            <button onClick={() => edit(i)} className="flex items-center gap-1 text-sm font-semibold text-brand hover:underline"><Pencil className="size-3.5" />Edit</button></div>
          <dl className="divide-y divide-line rounded-xl border border-line">
            {fields.filter((f) => s.groups.includes(f.group)).map((f) => (
              <div key={f.name} className="flex justify-between gap-4 px-4 py-2.5 text-sm"><dt className="text-slate">{f.label}</dt><dd className="text-right font-bold">{display(f, vals[f.name])}</dd></div>))}
          </dl>
        </section>))}
      <section className="rounded-xl bg-mist p-4">
        <h3 className="font-bold">Settings for this run</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">Highlighted model
            <select value={model} onChange={(e) => setModel(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 font-medium">{meta.models.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className="text-sm font-semibold">Decision threshold: <span className="font-bold text-brand">{threshold.toFixed(2)}</span>
            <input type="range" min={0.1} max={0.9} step={0.05} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="mt-3.5 w-full accent-[#2563eb]" /></label>
        </div>
        <p className="mt-3 text-xs text-slate">The threshold is the estimated probability above which a model counts as leaning towards the disease pattern. 0.50 is the usual default.</p>
      </section>
    </>
  )
}
