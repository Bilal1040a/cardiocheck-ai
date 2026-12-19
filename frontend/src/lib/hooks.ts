import { useCallback, useEffect, useState } from 'react'
import { api } from './api'

export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(!!path)
  const load = useCallback(async () => {
    if (!path) return
    try { setError(null); setData(await api<T>(path)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.') }
    finally { setLoading(false) }
  }, [path])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setLoading(!!path); load() }, [load, ...deps])
  return { data, error, loading, reload: load, setData }
}
