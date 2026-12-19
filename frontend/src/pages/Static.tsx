import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Field, Notice, inputCls } from '@/components/ui/misc'
import { api } from '@/lib/api'
import { useApi } from '@/lib/hooks'
import type { Meta } from '@/lib/types'

function Doc({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="bg-white">
      <div className="border-b border-line bg-mist"><div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>{sub && <p className="mt-3 text-lg text-slate">{sub}</p>}</div></div>
      <div className="prose-doc mx-auto max-w-3xl space-y-5 px-4 py-12 text-[16px] leading-relaxed text-slate sm:px-6 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-ink [&_a]:font-semibold [&_a]:text-brand [&_a]:underline">{children}</div>
    </div>
  )
}

export function About() {
  const { data } = useApi<Meta>('/meta')
  return (
    <Doc title="About CardioCheck AI" sub="A hackathon prototype that shows how a team of AI agents can make a machine learning result easier to understand.">
      <p>CardioCheck AI began as a machine learning course project that compared five classical models on the UCI Cleveland Heart Disease dataset. For the Pak Angels GenAI and Agentic AI hackathon it grew into a full application: a React front end, a FastAPI back end, a database, and a LangGraph workflow of six agents.</p>
      <h2>What it is</h2>
      <p>You enter 13 health parameters. The agents validate them, compare them with reference ranges, run all five models, explain what moved each estimate, collect educational material from trusted organisations and build a report. Every agent step is logged from real execution, and the model figures in the Model Laboratory come from patients held out of training.</p>
      <h2>What it is not</h2>
      <p><strong>It is not a medical device and it does not diagnose anything.</strong> It has not been clinically validated. The dataset is small and historical, so the results are a way to learn how models behave, not a reason to change any health decision.</p>
      {data && <><h2>Known limitations</h2><ul>{data.limitations.map((l) => <li key={l}>{l}</li>)}</ul></>}
      <h2>How it is built</h2>
      <ul><li>React, TypeScript, Tailwind CSS, Recharts and Framer Motion on the front end.</li><li>FastAPI, SQLAlchemy and PostgreSQL or SQLite on the back end.</li><li>scikit-learn pipelines with imputation and scaling fitted on training rows only.</li><li>LangGraph for orchestration, with optional Gemini or OpenAI text generation.</li><li>Supabase Auth when configured, with a clearly labelled local mode for development.</li></ul>
      <p><Link to="/contact">Contact the team</Link> or <Link to="/register">try an assessment</Link>.</p>
    </Doc>
  )
}

export function Contact() {
  const [f, setF] = useState({ name: '', email: '', message: '' }); const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try { await api('/feedback', { method: 'POST', body: f, auth: false }); setOk(true) } catch (x) { setErr(x instanceof Error ? x.message : 'Could not send.') } finally { setBusy(false) }
  }
  return (
    <Doc title="Contact" sub="Questions, feedback or a bug to report? Leave a message and it is saved for the team.">
      {ok ? <Notice tone="ok" title="Message saved">Thank you. The team will read it.</Notice> : (
        <form onSubmit={submit} className="max-w-xl space-y-4">
          {err && <Notice tone="warn">{err}</Notice>}
          <Field label="Name" htmlFor="n"><input id="n" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} /></Field>
          <Field label="Email" htmlFor="e"><input id="e" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={inputCls} /></Field>
          <Field label="Message" htmlFor="m"><textarea id="m" required minLength={5} rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className={inputCls + ' h-auto py-3'} /></Field>
          <Button type="submit" loading={busy}>Send message</Button>
          <p className="text-sm">Do not include health details in this form. It is not a clinical channel.</p>
        </form>)}
    </Doc>
  )
}

export function Privacy() {
  return (
    <Doc title="Privacy Policy" sub="What CardioCheck AI stores and how it is protected.">
      <h2>What we store</h2><p>Your name, email, a password hash (never the password) when you use local accounts, the 13 health values you submit, the results the models and agents produce, the agent execution log and the PDF reports you generate.</p>
      <h2>How it is protected</h2><ul><li>Every request is authenticated and every assessment is tied to your account. Other users cannot open, download or delete your records.</li><li>Passwords are hashed with scrypt. Sessions use signed, expiring tokens.</li><li>When Supabase is configured, row level security policies enforce the same rule inside the database.</li></ul>
      <h2>Your controls</h2><p>In Settings you can export all your data as JSON, delete any assessment from History, or delete all your assessments at once. Deleting an assessment also deletes its reports.</p>
      <h2>Third parties</h2><p>If the operator enables Gemini or OpenAI, short summaries of the results (numbers and labels, not your name or email) are sent to that provider to write plain-language text. Without a key, nothing leaves the server.</p>
      <p>This is a hackathon prototype. Do not enter data you are not comfortable storing in a demo system.</p>
    </Doc>
  )
}

export function Terms() {
  return (
    <Doc title="Terms of Service">
      <p>CardioCheck AI is provided for education and demonstration, as is, without warranty.</p>
      <h2>Acceptable use</h2><ul><li>Do not use the service to make or change medical decisions.</li><li>Do not submit another person's data without their permission.</li><li>Do not try to access other users' data or disrupt the service.</li></ul>
      <h2>No medical advice</h2><p>Results are statistical estimates from a small historical dataset. They are not a diagnosis, a recommendation or a substitute for a qualified healthcare professional. See the <Link to="/disclaimer">Medical Disclaimer</Link>.</p>
      <h2>Changes</h2><p>The service and these terms may change as the prototype develops.</p>
    </Doc>
  )
}

export function Disclaimer() {
  const { data } = useApi<Meta>('/meta')
  return (
    <Doc title="Medical Disclaimer">
      <Notice tone="urgent" title="If you think you are having a medical emergency">Contact your local emergency services immediately. Do not use this website.</Notice>
      <p>{data?.disclaimer ?? 'CardioCheck AI is an educational hackathon prototype. It is not a medical device, it has not been clinically validated, and its estimates are not a diagnosis.'}</p>
      <h2>Why the results cannot be relied on clinically</h2>
      <ul>{(data?.limitations ?? []).map((l) => <li key={l}>{l}</li>)}</ul>
      <p>Agreement between models is not certainty. Two or five models can agree and still be wrong. Feature influence describes the model, not the cause of any condition.</p>
    </Doc>
  )
}
