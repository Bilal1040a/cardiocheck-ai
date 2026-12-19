let tokenGetter: () => Promise<string | null> = async () => null
let onUnauthorized: () => void = () => {}
export const setTokenGetter = (f: () => Promise<string | null>) => { tokenGetter = f }
export const setOnUnauthorized = (f: () => void) => { onUnauthorized = f }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}

function messageFrom(body: unknown, status: number): string {
  const d = (body as { detail?: unknown })?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d) && d.length) {
    const first = d[0] as { loc?: string[]; msg?: string }
    const where = first.loc?.filter((x) => x !== 'body').join(' ')
    return `${where ? where + ': ' : ''}${first.msg ?? 'Invalid input'}`
  }
  return status >= 500 ? 'The server had a problem. Try again in a moment.' : 'Request failed.'
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  if (opts.auth !== false) {
    const t = await tokenGetter()
    if (t) headers.Authorization = `Bearer ${t}`
  }
  let res: Response
  try {
    res = await fetch(`/api${path}`, { method: opts.method ?? 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check that the backend is running.')
  }
  if (res.status === 401 && opts.auth !== false) onUnauthorized()
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, messageFrom(body, res.status))
  return body as T
}

export async function downloadFile(url: string, filename: string) {
  const t = await tokenGetter()
  const res = await fetch(url.startsWith('/api') ? url : `/api${url}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} })
  if (!res.ok) throw new ApiError(res.status, 'The file could not be downloaded.')
  const blob = await res.blob()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
