import { Download, FileText } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHead } from '@/components/PageHead'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, ErrorBox, Notice, Skeleton, StatusBadge } from '@/components/ui/misc'
import { downloadFile } from '@/lib/api'
import { useApi } from '@/lib/hooks'
import { fmtDate } from '@/lib/utils'

interface Rep { id: string; assessment_id: string; assessment_date: string; created_at: string; size_bytes: number; status: string; url: string }
export default function Reports() {
  const { data, error, reload } = useApi<Rep[]>('/reports')
  const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState<string | null>(null)
  if (error) return <ErrorBox message={error} retry={reload} />
  if (!data) return <Skeleton className="h-72" />
  const dl = async (r: Rep) => { setBusy(r.id); setMsg(null); try { await downloadFile(r.url, `CardioCheck-report-${r.assessment_id.slice(0, 8)}.pdf`) } catch (e) { setMsg(e instanceof Error ? e.message : 'Download failed.') } finally { setBusy(null) } }
  return (
    <div className="space-y-6">
      <PageHead title="Reports" sub="Every PDF the Report Generation Agent has produced. Open an assessment to generate a fresh copy." />
      {msg && <Notice tone="warn">{msg}</Notice>}
      <Card>{data.length === 0 ? <Empty icon={<FileText className="size-7" />} title="No reports yet" text="A PDF report is created automatically when an assessment finishes." action={<Button asChild><Link to="/app/assessment/new">New assessment</Link></Button>} /> : (
        <ul className="divide-y divide-line">{data.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-4"><span className="grid size-11 place-items-center rounded-xl bg-rose-tint text-rose"><FileText className="size-5" /></span>
            <div className="min-w-0 flex-1"><Link to={`/app/assessments/${r.assessment_id}`} className="font-bold hover:text-brand">Assessment of {fmtDate(r.assessment_date, true)}</Link><p className="text-sm text-slate">Created {fmtDate(r.created_at, true)} / {(r.size_bytes / 1024).toFixed(0)} KB</p></div>
            <StatusBadge status={r.status} /><Button variant="outline" size="sm" loading={busy === r.id} onClick={() => dl(r)}><Download className="size-4" />Download</Button></li>))}</ul>)}</Card>
    </div>
  )
}
