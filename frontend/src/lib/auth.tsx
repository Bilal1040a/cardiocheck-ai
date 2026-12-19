import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { api, setOnUnauthorized, setTokenGetter } from './api'
import type { AppConfig, User } from './types'

interface Ctx {
  config: AppConfig | null; user: User | null; loading: boolean; error: string | null
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<{ needsConfirm: boolean }>
  logout: () => Promise<void>
  forgot: (email: string) => Promise<{ message: string; devToken?: string }>
  reset: (token: string | null, password: string) => Promise<void>
  refreshUser: () => Promise<void>
  setUser: (u: User) => void
  supabase: SupabaseClient | null
}
const AuthCtx = createContext<Ctx>(null as never)
export const useAuth = () => useContext(AuthCtx)
const KEY = 'cardiocheck.token'
const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const write = (v: string | null) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY) } catch { /* private mode */ } }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null)

  const fetchMe = useCallback(async () => { setUser(await api<User>('/me')) }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const cfg = await api<AppConfig>('/config', { auth: false })
        if (!alive) return
        setConfig(cfg)
        let sb: SupabaseClient | null = null
        if (cfg.auth_mode === 'supabase' && cfg.supabase) {
          sb = createClient(cfg.supabase.url, cfg.supabase.anon_key)
          setSupabase(sb)
          setTokenGetter(async () => (await sb!.auth.getSession()).data.session?.access_token ?? null)
        } else {
          setTokenGetter(async () => read())
        }
        setOnUnauthorized(() => { write(null); setUser(null) })
        const has = sb ? !!(await sb.auth.getSession()).data.session : !!read()
        if (has) { try { await fetchMe() } catch { write(null) } }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Cannot reach the server.')
      } finally { if (alive) setLoading(false) }
    })()
    return () => { alive = false }
  }, [fetchMe])

  const value = useMemo<Ctx>(() => ({
    config, user, loading, error, supabase, setUser,
    refreshUser: fetchMe,
    async login(email, password) {
      if (supabase) {
        const { error: e } = await supabase.auth.signInWithPassword({ email, password })
        if (e) throw new Error(e.message)
      } else {
        const r = await api<{ token: string }>('/auth/login', { method: 'POST', body: { email, password }, auth: false })
        write(r.token)
      }
      await fetchMe()
    },
    async register(name, email, password) {
      if (supabase) {
        const { data, error: e } = await supabase.auth.signUp({ email, password, options: { data: { name } } })
        if (e) throw new Error(e.message)
        if (!data.session) return { needsConfirm: true }
        await fetchMe(); return { needsConfirm: false }
      }
      const r = await api<{ token: string }>('/auth/register', { method: 'POST', body: { name, email, password }, auth: false })
      write(r.token); await fetchMe(); return { needsConfirm: false }
    },
    async logout() {
      if (supabase) await supabase.auth.signOut()
      write(null); setUser(null)
    },
    async forgot(email) {
      if (supabase) {
        const { error: e } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` })
        if (e) throw new Error(e.message)
        return { message: 'If an account exists for that email, a reset link has been sent.' }
      }
      const r = await api<{ message: string; dev_reset_token?: string }>('/auth/forgot-password', { method: 'POST', body: { email }, auth: false })
      return { message: r.message, devToken: r.dev_reset_token }
    },
    async reset(token, password) {
      if (supabase) {
        const { error: e } = await supabase.auth.updateUser({ password })
        if (e) throw new Error(e.message)
        return
      }
      await api('/auth/reset-password', { method: 'POST', body: { token, password }, auth: false })
    },
  }), [config, user, loading, error, supabase, fetchMe])

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}
