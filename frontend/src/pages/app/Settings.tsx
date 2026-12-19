import { Download, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { PageHead } from '@/components/PageHead'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Confirm, Field, Notice, inputCls } from '@/components/ui/misc'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useApi } from '@/lib/hooks'
import type { Meta, User } from '@/lib/types'

export default function Settings() {
  const { user, setUser, config } = useAuth()
  const { data: meta } = useApi<Meta>('/meta')
  const [name, setName] = useState(user?.name ?? ''); const [model, setModel] = useState(user?.preferences.preferred_model ?? 'Logistic Regression')
  const [thr, setThr] = useState(user?.preferences.default_threshold ?? 0.5)
  const [saved, setSaved] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null)
  const [cur, setCur] = useState(''); const [nw, setNw] = useState(''); const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [del, setDel] = useState(false); const [busy, setBusy] = useState(false)
  useEffect(() => { if (saved) { const t = setTimeout(() => setSaved(null), 3000); return () => clearTimeout(t) } }, [saved])
  if (!user) return null
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    try { setUser(await api<User>('/me', { method: 'PATCH', body: { name, preferred_model: model, default_threshold: thr } })); setSaved('Settings saved.') } catch (x) { setErr(x instanceof Error ? x.message : 'Could not save.') }
  }
  const changePw = async (e: FormEvent) => {
    e.preventDefault(); setPwMsg(null)
    try { await api('/me/change-password', { method: 'POST', body: { current_password: cur, new_password: nw } }); setPwMsg({ ok: true, text: 'Password changed.' }); setCur(''); setNw('') }
    catch (x) { setPwMsg({ ok: false, text: x instanceof Error ? x.message : 'Could not change the password.' }) }
  }
  const exp = async () => {
    try { const d = await api<unknown>('/me/export'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = 'cardiocheck-data.json'; a.click() }
    catch (x) { setErr(x instanceof Error ? x.message : 'Export failed.') }
  }
  const wipe = async () => { setBusy(true); try { const r = await api<{ deleted_assessments: number }>('/me/data', { method: 'DELETE' }); setSaved(`Deleted ${r.deleted_assessments} assessment(s).`) } catch (x) { setErr(x instanceof Error ? x.message : 'Could not delete.') } finally { setBusy(false); setDel(false) } }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHead title="Settings" sub="Your profile, assessment defaults and data controls." />
      {saved && <Notice tone="ok" className="sticky top-20 z-10">{saved}</Notice>}{err && <Notice tone="warn">{err}</Notice>}
      <Card><CardHeader title="Profile and defaults" /><CardBody>
        <form onSubmit={save} className="space-y-5">
          <Field label="Name" htmlFor="name"><input id="name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
          <Field label="Email" htmlFor="em"><input id="em" value={user.email} disabled className={inputCls + ' bg-mist text-slate'} /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Highlighted model" htmlFor="m" hint="The model shown first on new assessments. All five always run."><select id="m" value={model} onChange={(e) => setModel(e.target.value)} className={inputCls}>{meta?.models.map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label={`Default threshold: ${thr.toFixed(2)}`} hint="Used as the starting decision threshold for new assessments."><input type="range" min={0.1} max={0.9} step={0.05} value={thr} onChange={(e) => setThr(Number(e.target.value))} className="mt-4 w-full accent-[#2563eb]" /></Field></div>
          <Button type="submit">Save changes</Button></form></CardBody></Card>
      <Card><CardHeader title="Password" /><CardBody>
        {config?.auth_mode === 'supabase' ? <p className="text-sm text-slate">Your account uses Supabase Auth. Use the reset link on the login page to change your password.</p> : (
          <form onSubmit={changePw} className="space-y-4"><div className="grid gap-4 sm:grid-cols-2">
            <Field label="Current password" htmlFor="cp"><input id="cp" type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} className={inputCls} /></Field>
            <Field label="New password" htmlFor="np" hint="At least 8 characters with a letter and a number."><input id="np" type="password" autoComplete="new-password" required value={nw} onChange={(e) => setNw(e.target.value)} className={inputCls} /></Field></div>
            {pwMsg && <Notice tone={pwMsg.ok ? 'ok' : 'warn'}>{pwMsg.text}</Notice>}<Button type="submit" variant="outline">Change password</Button></form>)}</CardBody></Card>
      <Card><CardHeader title="Your data" sub="You own your assessments. Export or remove them at any time." /><CardBody className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={exp}><Download className="size-4" />Export all data (JSON)</Button>
        <Button variant="danger" onClick={() => setDel(true)}><Trash2 className="size-4" />Delete all my assessments</Button></CardBody></Card>
      <Confirm open={del} onOpenChange={setDel} title="Delete all assessments?" text="Every assessment, agent log and report in your account will be permanently deleted. Your account itself stays." confirmLabel="Delete everything" onConfirm={wipe} busy={busy} />
    </div>
  )
}
