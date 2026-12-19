import { motion } from 'framer-motion'
import { Eye, EyeOff, MailCheck } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Mark } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Field, Notice, inputCls } from '@/components/ui/misc'
import { useAuth } from '@/lib/auth'

function Shell({ title, sub, children, foot }: { title: string; sub: string; children: ReactNode; foot: ReactNode }) {
  const { config } = useAuth()
  return (
    <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_1.1fr]">
      <div className="relative hidden overflow-hidden bg-ink-deep p-12 text-white lg:flex lg:flex-col lg:justify-end">
        <div className="ecg-grid absolute inset-x-[-10%] bottom-[-8%] h-3/5 origin-bottom opacity-70 [mask-image:radial-gradient(ellipse_70%_80%_at_50%_80%,#000_30%,transparent_78%)] [transform:perspective(380px)_rotateX(66deg)]" />
        <svg viewBox="0 0 600 120" className="relative mb-10 w-full max-w-md" aria-hidden>
          <motion.path d="M0 70 H170 l14 -10 l12 -50 l18 100 l14 -60 H330 l20 -16 l16 16 H600" fill="none" stroke="#ff4057" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2.4, ease: 'easeInOut', repeat: Infinity, repeatDelay: 1.2 }} />
        </svg>
        <p className="relative max-w-sm font-display text-2xl font-semibold leading-snug">Six agents check your work before any model runs.</p>
        <p className="relative mt-3 max-w-sm text-white/60">Your answers are validated, never guessed, and every step is logged for you to read.</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12 sm:px-6">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="w-full max-w-md">
          <Mark className="mb-6 size-11" />
          <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 text-slate">{sub}</p>
          {config?.auth_mode === 'local' && config.env !== 'production' && (
            <Notice tone="info" className="mt-5" title="Development mode">Accounts are stored in the local database. Set the Supabase keys in the backend to use Supabase Auth.</Notice>
          )}
          <div className="mt-6">{children}</div>
          <div className="mt-6 text-center text-sm text-slate">{foot}</div>
        </motion.div>
      </div>
    </div>
  )
}

function Password({ id, value, onChange, autoComplete, error }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; error?: string | null }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required aria-invalid={!!error} className={inputCls + ' pr-11'} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink">
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
    </div>
  )
}

const pwError = (p: string) => p.length < 8 ? 'Use at least 8 characters.' : !/[a-z]/i.test(p) || !/\d/.test(p) ? 'Include at least one letter and one number.' : null

export function Login() {
  const { login, user } = useAuth()
  const nav = useNavigate()
  const loc = useLocation() as { state?: { from?: string } }
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false)
  if (user) return <Navigate to={loc.state?.from ?? '/app'} replace />
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try { await login(email.trim(), pw); nav(loc.state?.from ?? '/app', { replace: true }) }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not sign in.') } finally { setBusy(false) }
  }
  return (
    <Shell title="Welcome back" sub="Sign in to open your dashboard." foot={<>New here? <Link to="/register" className="font-bold text-brand hover:underline">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err && <Notice tone="warn">{err}</Notice>}
        <Field label="Email" htmlFor="email"><input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></Field>
        <Field label="Password" htmlFor="pw"><Password id="pw" value={pw} onChange={setPw} autoComplete="current-password" /></Field>
        <div className="text-right"><Link to="/forgot-password" className="text-sm font-semibold text-brand hover:underline">Forgot password?</Link></div>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Log in</Button>
      </form>
    </Shell>
  )
}

export function Register() {
  const { register, user } = useAuth()
  const nav = useNavigate()
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState(false)
  const [touched, setTouched] = useState(false)
  if (user) return <Navigate to="/app" replace />
  const pwErr = touched ? pwError(pw) : null
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true); setErr(null)
    if (pwError(pw)) return
    setBusy(true)
    try { const r = await register(name.trim(), email.trim(), pw); if (r.needsConfirm) setConfirm(true); else nav('/app', { replace: true }) }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not create the account.') } finally { setBusy(false) }
  }
  if (confirm) return (
    <Shell title="Check your email" sub="We sent a confirmation link." foot={<Link to="/login" className="font-bold text-brand hover:underline">Back to login</Link>}>
      <Notice tone="ok" title="One more step"><MailCheck className="mb-1 size-5 text-teal-dark" />Open the link in the email from Supabase to confirm {email}, then log in.</Notice>
    </Shell>)
  return (
    <Shell title="Create your account" sub="Save your assessments and reports in one private place." foot={<>Already registered? <Link to="/login" className="font-bold text-brand hover:underline">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err && <Notice tone="warn">{err}</Notice>}
        <Field label="Full name" htmlFor="name"><input id="name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputCls} /></Field>
        <Field label="Email" htmlFor="email"><input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputCls} /></Field>
        <Field label="Password" htmlFor="pw" error={pwErr} hint="At least 8 characters with a letter and a number."><Password id="pw" value={pw} onChange={setPw} autoComplete="new-password" error={pwErr} /></Field>
        <Button type="submit" size="lg" className="w-full" loading={busy}>Create account</Button>
        <p className="text-xs leading-relaxed text-slate">By creating an account you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>. This is an educational prototype.</p>
      </form>
    </Shell>
  )
}

export function Forgot() {
  const { forgot } = useAuth()
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null); const [res, setRes] = useState<{ message: string; devToken?: string } | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try { setRes(await forgot(email.trim())) } catch (x) { setErr(x instanceof Error ? x.message : 'Something went wrong.') } finally { setBusy(false) }
  }
  return (
    <Shell title="Reset your password" sub="Enter your email and we will prepare a reset link." foot={<Link to="/login" className="font-bold text-brand hover:underline">Back to login</Link>}>
      {res ? (
        <div className="space-y-4">
          <Notice tone="ok" title="Request received">{res.message}</Notice>
          {res.devToken && <Button asChild variant="navy" className="w-full"><Link to={`/reset-password?token=${res.devToken}`}>Open the reset link (development mode)</Link></Button>}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {err && <Notice tone="warn">{err}</Notice>}
          <Field label="Email" htmlFor="email"><input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>Send reset link</Button>
        </form>)}
    </Shell>
  )
}

export function ResetPassword() {
  const { reset, config } = useAuth()
  const [params] = useSearchParams(); const nav = useNavigate()
  const token = params.get('token')
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null); const [done, setDone] = useState(false)
  const needsToken = config?.auth_mode === 'local' && !token
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    const p = pwError(pw); if (p) return setErr(p)
    if (pw !== pw2) return setErr('The two passwords do not match.')
    setBusy(true)
    try { await reset(token, pw); setDone(true); setTimeout(() => nav('/login'), 1800) }
    catch (x) { setErr(x instanceof Error ? x.message : 'Could not reset the password.') } finally { setBusy(false) }
  }
  return (
    <Shell title="Choose a new password" sub="Pick something you have not used here before." foot={<Link to="/login" className="font-bold text-brand hover:underline">Back to login</Link>}>
      {done ? <Notice tone="ok" title="Password updated">Taking you to the login page.</Notice>
        : needsToken ? <Notice tone="warn" title="This link is incomplete">Request a new link from the <Link to="/forgot-password" className="font-semibold text-brand underline">forgot password page</Link>.</Notice>
        : (
          <form onSubmit={submit} className="space-y-4">
            {err && <Notice tone="warn">{err}</Notice>}
            <Field label="New password" htmlFor="pw"><Password id="pw" value={pw} onChange={setPw} autoComplete="new-password" /></Field>
            <Field label="Repeat new password" htmlFor="pw2"><Password id="pw2" value={pw2} onChange={setPw2} autoComplete="new-password" /></Field>
            <Button type="submit" size="lg" className="w-full" loading={busy}>Update password</Button>
          </form>)}
    </Shell>
  )
}
