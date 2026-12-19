import { useEffect, useRef } from 'react'

/** The signature visual: a 3D particle heart that beats at 72 bpm over ECG paper, with an ECG trace. */
export function HeartScene({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, dpr = 1, raf = 0, visible = true
    const resize = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
    resize(); addEventListener('resize', resize)
    const hx = (t: number) => 16 * Math.pow(Math.sin(t), 3)
    const hy = (t: number) => 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    type P = { x: number; y: number; z: number; rim: number }
    const pts: P[] = []
    for (let i = 0; i < 6200; i++) {
      const t = Math.random() * 6.2832, r = Math.sqrt(Math.random()), s = Math.random() < .5 ? -1 : 1, zz = Math.sqrt(Math.max(0, 1 - r * r))
      pts.push({ x: r * hx(t), y: r * hy(t) + 2, z: s * 9.5 * Math.pow(zz, .85) * (.92 + Math.random() * .16), rim: r > .93 ? 1 : 0 })
    }
    for (let i = 0; i < 1000; i++) {
      const t = Math.random() * 6.2832, r = .965 + Math.random() * .035
      pts.push({ x: r * hx(t), y: r * hy(t) + 2, z: (Math.random() - .5) * 2.2, rim: 1 })
    }
    const ring = Array.from({ length: 150 }, () => ({ a: Math.random() * 6.2832, v: .4 + Math.random() * .5, o: (Math.random() - .5) * 5 }))
    const PER = 60000 / 72
    const pulse = (p: number) => Math.exp(-Math.pow((p - .25) / .045, 2)) + .55 * Math.exp(-Math.pow((p - .44) / .06, 2))
    const g = (p: number, c: number, w: number, a: number) => a * Math.exp(-Math.pow((p - c) / w, 2))
    const ecg = (p: number) => g(p, .10, .028, .14) + g(p, .165, .008, -.16) + g(p, .19, .010, 1) + g(p, .215, .011, -.28) + g(p, .40, .05, .26)
    let mx = 0, my = 0, tmx = 0, tmy = 0
    const onMove = (e: MouseEvent) => { tmx = e.clientX / innerWidth - .5; tmy = e.clientY / innerHeight - .5 }
    addEventListener('mousemove', onMove)
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting }); io.observe(cv)
    const t0 = performance.now()

    const draw = (now: number) => {
      const t = now - t0, ph = (t % PER) / PER, k = 1 + .07 * pulse(ph)
      mx += (tmx - mx) * .05; my += (tmy - my) * .05
      const ang = t * .00032 + mx * 1.3 + .35, tilt = -.10 + my * .35
      const ca = Math.cos(ang), sa = Math.sin(ang), ct = Math.cos(tilt), st = Math.sin(tilt)
      const unit = Math.min(W * .60, H * .72) / 32, cx = W * .5, cy = H * .42, F = 95
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'source-over'
      const sg = ctx.createRadialGradient(cx, H * .80, 2, cx, H * .80, W * .30 * k)
      sg.addColorStop(0, 'rgba(255,64,87,.34)'); sg.addColorStop(1, 'rgba(255,64,87,0)')
      ctx.save(); ctx.translate(0, H * .80); ctx.scale(1, .2); ctx.translate(0, -H * .80)
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(cx, H * .80, W * .30 * k, 0, 6.2832); ctx.fill(); ctx.restore()
      ctx.globalCompositeOperation = 'lighter'
      const proj = (x0: number, y0: number, z0: number) => {
        const x = x0 * k, y = y0 * k, z = z0 * k
        const x1 = x * ca + z * sa, z1 = -x * sa + z * ca, y1 = y * ct - z1 * st, z2 = y * st + z1 * ct
        const f = F / (F + z2)
        return { sx: cx + x1 * f * unit, sy: cy - y1 * f * unit, near: Math.max(0, Math.min(1, (-z2 + 22) / 44)), f }
      }
      for (const p of pts) {
        const d = proj(p.x, p.y, p.z)
        let r: number, gg: number, b: number
        if (p.rim) { r = 90 + 120 * d.near; gg = 170 + 60 * d.near; b = 255 } else { r = 140 + 115 * d.near; gg = 22 + 46 * d.near; b = 52 + 40 * d.near }
        let a = .20 + .70 * d.near
        if (!p.rim && d.sx < cx && d.sy < cy && d.near > .62) a += .18
        const sz = (1.25 + 1.7 * d.near) * d.f * (W / 560)
        ctx.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${a.toFixed(3)})`
        ctx.fillRect(d.sx - sz / 2, d.sy - sz / 2, sz, sz)
      }
      for (const p of ring) {
        p.a += .012 * p.v
        const e = proj(Math.cos(p.a) * 27, p.o + Math.sin(p.a) * 7, Math.sin(p.a) * 27)
        const sz = (1.1 + 1.7 * e.near) * e.f * (W / 560)
        ctx.fillStyle = `rgba(76,195,255,${(.25 + .6 * e.near).toFixed(3)})`
        ctx.fillRect(e.sx - sz / 2, e.sy - sz / 2, sz, sz)
      }
      ctx.globalCompositeOperation = 'source-over'
      const base = H * .90, amp = H * .085, speed = .14, span = W + 80, head = (t * speed) % span
      let prevY: number | null = null, px = 0
      ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      for (let x0 = 0; x0 <= W; x0 += 2) {
        let d2 = head - x0; if (d2 < 0) d2 += span; if (d2 > span - 46) continue
        const al = Math.max(0, 1 - d2 / (W * .78)); if (al <= .02) { prevY = null; continue }
        const tt = t - d2 / speed, ty = base - ecg(((tt % PER) + PER) % PER / PER) * amp
        if (prevY !== null) { ctx.strokeStyle = `rgba(255,92,112,${al.toFixed(3)})`; ctx.beginPath(); ctx.moveTo(px, prevY); ctx.lineTo(x0, ty); ctx.stroke() }
        prevY = ty; px = x0
      }
      ctx.fillStyle = '#fff'; ctx.shadowColor = '#ff4057'; ctx.shadowBlur = 14
      ctx.beginPath(); ctx.arc(Math.min(head, W), base - ecg((t % PER) / PER) * amp, 3.2, 0, 6.2832); ctx.fill(); ctx.shadowBlur = 0
    }
    const loop = (now: number) => { if (visible) draw(now); raf = requestAnimationFrame(loop) }
    if (reduce) draw(t0 + PER * .3); else raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('mousemove', onMove); io.disconnect() }
  }, [])

  return (
    <div className={`relative ${className}`} aria-hidden>
      <div className="ecg-grid absolute inset-x-[-14%] bottom-[-2%] h-1/2 origin-bottom [transform:perspective(380px)_rotateX(66deg)] [mask-image:radial-gradient(ellipse_70%_80%_at_50%_80%,#000_30%,transparent_78%)]" />
      <div className="absolute left-1/2 top-[41%] aspect-square w-[78%] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(circle,rgba(255,64,87,.30),rgba(122,18,48,.12)_45%,transparent_66%)] blur-sm" />
      <canvas ref={ref} className="absolute inset-0 size-full" />
      <div className="absolute right-1.5 top-2 flex items-baseline gap-2 rounded-xl border border-white/15 bg-ink-deep/60 px-3.5 py-2 text-xs font-semibold text-white/60 backdrop-blur">
        <i className="size-2 animate-pulse-dot rounded-full bg-heart" />
        <b className="font-display text-2xl font-semibold leading-none text-heart">72</b>beats per minute
      </div>
      <div className="absolute bottom-1.5 left-1.5 text-xs font-semibold text-white/50">Sample heartbeat, not your data</div>
    </div>
  )
}
