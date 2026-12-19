import { AnimatePresence, motion } from 'framer-motion'
import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'

const NAV = [
  { label: 'Home', to: '/' }, { label: 'Features', to: '/#features' }, { label: 'How It Works', to: '/#how-it-works' },
  { label: 'AI Technology', to: '/#technology' }, { label: 'About', to: '/about' },
]

function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) { setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }
    else window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}

export function PublicHeader() {
  const { user } = useAuth()
  const { pathname, hash } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname, hash])
  const active = (to: string) => (to.includes('#') ? pathname === '/' && hash === to.slice(1) : to === '/' ? pathname === '/' && !hash : pathname === to)
  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-ink-deep/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
        <Logo dark />
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.label} to={n.to} className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${active(n.to) ? 'bg-white/10 text-white' : 'text-white/65 hover:bg-white/6 hover:text-white'}`}>{n.label}</Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 lg:flex">
          {user ? <Button asChild variant="teal" size="sm"><Link to="/app">Open dashboard</Link></Button> : <>
            <Button asChild variant="ghostLight" size="sm"><Link to="/login">Login</Link></Button>
            <Button asChild variant="teal" size="sm"><Link to="/register">Get Started</Link></Button></>}
        </div>
        <button className="grid size-10 place-items-center rounded-lg text-white lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Toggle menu">
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-white/8 lg:hidden">
            <nav className="flex flex-col gap-1 px-4 py-3" aria-label="Mobile">
              {NAV.map((n) => <Link key={n.label} to={n.to} className="rounded-lg px-3 py-3 font-semibold text-white/85 hover:bg-white/8">{n.label}</Link>)}
              <div className="mt-2 grid grid-cols-2 gap-2">
                {user ? <Button asChild variant="teal" className="col-span-2"><Link to="/app">Open dashboard</Link></Button> : <>
                  <Button asChild variant="outlineLight"><Link to="/login">Login</Link></Button>
                  <Button asChild variant="teal"><Link to="/register">Get Started</Link></Button></>}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}

export function PublicFooter() {
  const col = (title: string, links: [string, string][]) => (
    <div>
      <h4 className="text-sm font-bold text-white">{title}</h4>
      <ul className="mt-4 space-y-2.5">{links.map(([l, to]) => <li key={l}><Link to={to} className="text-sm text-white/60 transition hover:text-teal">{l}</Link></li>)}</ul>
    </div>
  )
  return (
    <footer className="bg-ink-deep text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo dark />
          <p className="mt-4 text-sm leading-relaxed text-white/60">An educational heart health screening prototype. Six AI agents and five machine learning models work together to explain your inputs, built for the Pak Angels GenAI and Agentic AI hackathon.</p>
        </div>
        {col('Quick Links', [['Home', '/'], ['Login', '/login'], ['Get Started', '/register'], ['Reset password', '/forgot-password']])}
        {col('Features', [['Multi-agent workflow', '/#technology'], ['Five ML models', '/#features'], ['How it works', '/#how-it-works'], ['Explainable results', '/#features']])}
        {col('About Us', [['About CardioCheck', '/about'], ['Contact', '/contact']])}
        {col('Legal', [['Privacy Policy', '/privacy'], ['Terms of Service', '/terms'], ['Medical Disclaimer', '/disclaimer']])}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-white/50 sm:px-6 md:flex-row md:justify-between">
          <p>&copy; {new Date().getFullYear()} CardioCheck AI. Educational prototype.</p>
          <p>Not a medical device. Not a diagnosis. In an emergency, contact your local emergency services.</p>
        </div>
      </div>
    </footer>
  )
}

export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollManager />
      <PublicHeader />
      <main className="flex-1"><Outlet /></main>
      <PublicFooter />
    </div>
  )
}
