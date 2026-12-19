import { AnimatePresence, motion } from 'framer-motion'
import { Activity, BarChart3, Bell, Bot, ClipboardPlus, FileText, FlaskConical, History, LayoutDashboard, LogOut, Menu, Search, Settings, X } from 'lucide-react'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { Skeleton } from '@/components/ui/misc'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { fmtDate, cn } from '@/lib/utils'

const NAV = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/assessment/new', label: 'New Assessment', icon: ClipboardPlus },
  { to: '/app/assessments', label: 'Assessment History', icon: History },
  { to: '/app/agents', label: 'AI Agent Center', icon: Bot },
  { to: '/app/lab', label: 'Model Laboratory', icon: FlaskConical },
  { to: '/app/analytics', label: 'Health Analytics', icon: BarChart3 },
  { to: '/app/reports', label: 'Reports', icon: FileText },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, error } = useAuth()
  const loc = useLocation()
  if (loading) return <div className="grid min-h-dvh place-items-center"><Skeleton className="h-10 w-48" /></div>
  if (error) return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><p className="font-bold">The server is not reachable</p><p className="mt-1 text-sm text-slate">{error}</p></div></div>
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  return <>{children}</>
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { logout, config } = useAuth()
  const nav = useNavigate()
  return (
    <div className="flex h-full flex-col bg-ink-deep text-white">
      <div className="flex h-16 items-center px-5"><Logo dark to="/app" /></div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Dashboard">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate}
            className={({ isActive }) => cn('group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition',
              isActive ? 'bg-white/10 text-white' : 'text-white/60 hover:bg-white/6 hover:text-white')}>
            {({ isActive }) => (<>
              {isActive && <motion.span layoutId="nav-active" className="absolute inset-y-2 left-0 w-1 rounded-full bg-teal" />}
              <Icon className={cn('size-[18px]', isActive ? 'text-teal' : 'text-white/45 group-hover:text-white/70')} />{label}
            </>)}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-3 border-t border-white/10 p-4">
        {config && (
          <div className="rounded-xl bg-white/6 p-3 text-xs leading-relaxed text-white/60">
            <div className="mb-1 flex items-center gap-1.5 font-bold text-white/85"><Activity className="size-3.5 text-teal" />
              {config.llm.configured ? `AI narratives: ${config.llm.provider}` : 'Development mode'}</div>
            {config.llm.configured ? 'Agents use a language model for plain-language text.' : 'No AI key set. Agents write text from templates. Predictions are always real.'}
          </div>
        )}
        <button onClick={async () => { await logout(); nav('/') }} className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white/60 transition hover:bg-white/6 hover:text-white">
          <LogOut className="size-[18px]" />Log out</button>
      </div>
    </div>
  )
}

interface Note { id: string; kind: string; text: string; assessment_id: string; at: string }

function TopBar({ onMenu }: { onMenu: () => void }) {
  const { user } = useAuth()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [openSearch, setOpenSearch] = useState(false)
  const [notes, setNotes] = useState<Note[]>([])
  const [openNotes, setOpenNotes] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { api<Note[]>('/notifications').then(setNotes).catch(() => {}) }, [])
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) { setOpenNotes(false); setOpenSearch(false) } }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  const results = useMemo(() => {
    const s = q.trim().toLowerCase(); if (!s) return []
    return NAV.filter((n) => n.label.toLowerCase().includes(s)).map((n) => ({ label: n.label, to: n.to }))
  }, [q])
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line/80 bg-white/85 px-4 backdrop-blur-xl sm:px-6">
      <button className="grid size-10 place-items-center rounded-lg text-ink lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu className="size-6" /></button>
      <div className="min-w-0">
        <p className="truncate text-[15px] font-bold leading-tight">{hello}, {user?.name.split(' ')[0]}</p>
        <p className="hidden text-xs text-slate sm:block">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </div>
      <div ref={ref} className="ml-auto flex items-center gap-2">
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setOpenSearch(true) }} onFocus={() => setOpenSearch(true)} placeholder="Jump to a page"
            aria-label="Search pages" className="h-10 w-56 rounded-xl border border-line bg-mist pl-9 pr-3 text-sm placeholder:text-muted focus:border-brand focus:bg-white focus:outline-none" />
          {openSearch && q && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl border border-line bg-white p-1.5 shadow-lift">
              {results.length ? results.map((r) => <button key={r.to} onClick={() => { nav(r.to); setQ(''); setOpenSearch(false) }} className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-mist">{r.label}</button>)
                : <p className="px-3 py-2 text-sm text-slate">No page matches that.</p>}
            </div>
          )}
        </div>
        <div className="relative">
          <button onClick={() => setOpenNotes(!openNotes)} aria-label="Notifications" className="relative grid size-10 place-items-center rounded-xl text-slate transition hover:bg-mist hover:text-ink">
            <Bell className="size-5" />{notes.length > 0 && <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-heart ring-2 ring-white" />}
          </button>
          <AnimatePresence>
            {openNotes && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-white p-2 shadow-lift">
                <p className="px-3 py-2 text-sm font-bold">Notifications</p>
                {notes.length ? notes.map((n) => (
                  <Link key={n.id} to={`/app/assessments/${n.assessment_id}`} onClick={() => setOpenNotes(false)} className="block rounded-xl px-3 py-2.5 hover:bg-mist">
                    <p className={cn('text-sm font-semibold', n.kind === 'urgent' ? 'text-rose' : '')}>{n.text}</p>
                    <p className="text-xs text-muted">{fmtDate(n.at, true)}</p>
                  </Link>)) : <p className="px-3 pb-3 text-sm text-slate">Nothing new. Updates about your assessments appear here.</p>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <Link to="/app/settings" className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 transition hover:bg-mist" aria-label="Profile and settings">
          <span className="grid size-9 place-items-center rounded-full bg-ink text-sm font-bold text-white">{user?.name.slice(0, 1).toUpperCase()}</span>
          <span className="hidden text-left leading-tight sm:block"><span className="block text-sm font-bold">{user?.name}</span><span className="block max-w-36 truncate text-xs text-slate">{user?.email}</span></span>
        </Link>
      </div>
    </header>
  )
}

export function AppLayout() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [loc.pathname])
  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block"><SidebarBody /></aside>
      <AnimatePresence>
        {open && (<>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-ink-deep/50 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} />
          <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', damping: 30, stiffness: 320 }} className="fixed inset-y-0 left-0 z-50 w-64 lg:hidden">
            <button className="absolute right-3 top-4 z-10 text-white/70" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
            <SidebarBody onNavigate={() => setOpen(false)} />
          </motion.aside>
        </>)}
      </AnimatePresence>
      <TopBar onMenu={() => setOpen(true)} />
      <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8"><Suspense fallback={<Skeleton className="h-64" />}><Outlet /></Suspense></main>
    </div>
  )
}
