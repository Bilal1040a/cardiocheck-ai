import { AnimatePresence, motion, useInView, useMotionValue, useSpring } from 'framer-motion'
import { ArrowRight, BarChart3, BookOpenCheck, Bot, Check, ClipboardCheck, Cpu, FileText, FlaskConical, Layers, ScanSearch, ShieldCheck, Sparkles, X, ChartScatter } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { HeartScene } from '@/components/HeartScene'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'

function Count({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const mv = useMotionValue(0)
  const sp = useSpring(mv, { duration: 1400, bounce: 0 })
  useEffect(() => { if (inView) mv.set(to) }, [inView, mv, to])
  useEffect(() => sp.on('change', (v) => { if (ref.current) ref.current.textContent = String(Math.round(v)) }), [sp])
  return <span ref={ref}>0</span>
}

const rise = { hidden: { opacity: 0, y: 22 }, show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: 0.1 + i * 0.09, duration: 0.7, ease: [0.2, 0.7, 0.2, 1] as const } }) }

function Hero() {
  const { user } = useAuth()
  const go = user ? '/app/assessment/new' : '/register'
  return (
    <section className="relative isolate overflow-hidden bg-ink-deep text-white">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_75%_40%,#17365a_0%,transparent_70%)]" />
      <div className="mx-auto grid max-w-7xl items-center gap-6 px-4 pb-16 pt-14 sm:px-6 lg:min-h-[640px] lg:grid-cols-[1.05fr_1fr] lg:pb-20 lg:pt-10">
        <div>
          <motion.h1 variants={rise} initial="hidden" animate="show" custom={0} className="font-display text-[clamp(2.1rem,4.6vw,3.6rem)] font-semibold leading-[1.08] tracking-tight">
            Understand Your Heart Health. Powered by AI.
          </motion.h1>
          <motion.p variants={rise} initial="hidden" animate="show" custom={1} className="mt-6 max-w-xl text-lg leading-relaxed text-white/70">
            Meet your intelligent heart health assistant. Analyze health indicators, explore machine learning predictions, and understand your results through collaborative AI agents.
          </motion.p>
          <motion.div variants={rise} initial="hidden" animate="show" custom={2} className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="primary"><Link to={go}>Start Health Assessment <ArrowRight className="size-4" /></Link></Button>
            <Button asChild size="lg" variant="outlineLight"><Link to="/#technology">Explore Technology</Link></Button>
          </motion.div>
          <motion.p variants={rise} initial="hidden" animate="show" custom={3} className="mt-7 flex items-center gap-2.5 text-sm font-semibold text-white/60">
            <ShieldCheck className="size-5 text-teal" />Powered by 5 Machine Learning Models and Multi-Agent AI.
          </motion.p>
        </div>
        <div className="relative mx-auto h-[400px] w-full max-w-[560px] sm:h-[500px] lg:h-[600px] lg:max-w-none"><HeartScene className="size-full" /></div>
      </div>
      <div className="border-t border-white/10 bg-ink-deep/70">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-4 sm:px-6 md:grid-cols-4">
          {[[5, 'ML Models'], [6, 'Specialized AI Agents'], [13, 'Health Parameters'], [1, 'Collaborative AI System']].map(([n, l]) => (
            <div key={l as string} className="py-7 md:px-6 md:first:pl-0">
              <dd className="font-display text-4xl font-semibold text-white"><Count to={n as number} /></dd>
              <dt className="mt-1 text-sm font-semibold text-white/55">{l}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

const FEATURES = [
  { icon: Bot, title: 'Multi-Agent Intelligence', text: 'Multiple specialized agents collaborate to analyze health information.', tint: 'bg-brand-tint text-brand' },
  { icon: Layers, title: 'Five ML Predictions', text: 'Compare predictions from five machine learning algorithms.', tint: 'bg-teal-tint text-teal-dark' },
  { icon: ScanSearch, title: 'Explainable AI', text: 'Understand the factors influencing model predictions.', tint: 'bg-brand-tint text-brand' },
  { icon: BarChart3, title: 'Interactive Analytics', text: 'Explore health indicators through beautiful visualizations.', tint: 'bg-teal-tint text-teal-dark' },
  { icon: BookOpenCheck, title: 'Smart Health Insights', text: 'Access educational explanations of health indicators.', tint: 'bg-brand-tint text-brand' },
  { icon: FileText, title: 'Downloadable Reports', text: 'Generate comprehensive assessment reports.', tint: 'bg-teal-tint text-teal-dark' },
]
function Features() {
  return (
    <section id="features" className="scroll-mt-20 bg-mist py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Built to explain, not just to predict</h2>
          <p className="mt-4 text-lg text-slate">Every result comes with the reasoning, the disagreement between models and the limits of the data behind it.</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.article key={f.title} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ delay: (i % 3) * 0.08, duration: 0.55 }}
              className="group rounded-2xl border border-line bg-white p-6 shadow-card transition duration-300 hover:-translate-y-1 hover:border-brand/30 hover:shadow-lift">
              <div className={cn('grid size-12 place-items-center rounded-xl transition group-hover:scale-105', f.tint)}><f.icon className="size-6" /></div>
              <h3 className="mt-5 text-lg font-bold">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-slate">{f.text}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}

const STEPS = [
  { icon: ClipboardCheck, t: 'Enter Health Information', d: 'Answer 13 questions in four short steps, with plain-language help on every term.' },
  { icon: Bot, t: 'AI Agents Analyze Data', d: 'The intake and analysis agents check every value and compare it with reference ranges.' },
  { icon: Cpu, t: 'Five ML Models Generate Predictions', d: 'Logistic Regression, Decision Tree, Random Forest, SVM and KNN each give an estimate.' },
  { icon: ScanSearch, t: 'Explainability Agent Interprets Results', d: 'It shows which inputs moved each estimate and why models may disagree.' },
  { icon: FileText, t: 'Generate Assessment Report', d: 'Everything is collected into a results page and a printable PDF.' },
]
function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, margin: '-120px' })
  return (
    <section id="how-it-works" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="max-w-2xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">From your numbers to a report in five steps</h2>
        <div ref={ref} className="relative mt-14">
          <svg className="absolute left-0 right-0 top-6 hidden h-10 w-full lg:block" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden>
            <motion.path d="M0 20 H80 l12 -14 l14 30 l12 -16 H280 l12 -14 l14 30 l12 -16 H480 l12 -14 l14 30 l12 -16 H680 l12 -14 l14 30 l12 -16 H880 l12 -14 l14 30 l12 -16 H1000"
              fill="none" stroke="#14B8A6" strokeOpacity=".55" strokeWidth="2" vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: inView ? 1 : 0 }} transition={{ duration: 2.2, ease: 'easeInOut' }} />
          </svg>
          <ol className="relative grid gap-8 lg:grid-cols-5 lg:gap-6">
            {STEPS.map((s, i) => (
              <motion.li key={s.t} initial={{ opacity: 0, y: 20 }} animate={inView ? { opacity: 1, y: 0 } : {}} transition={{ delay: 0.25 + i * 0.25, duration: 0.5 }} className="flex gap-4 lg:block">
                <div className="relative grid size-14 shrink-0 place-items-center rounded-2xl border border-line bg-white text-brand shadow-card">
                  <s.icon className="size-6" /><span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-ink text-xs font-bold text-white">{i + 1}</span>
                </div>
                <div className="lg:mt-5"><h3 className="font-bold leading-snug">{s.t}</h3><p className="mt-1.5 text-sm leading-relaxed text-slate">{s.d}</p></div>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

const AGENTS = [
  { icon: ClipboardCheck, name: 'Patient Intake Agent', role: 'Receives the 13 answers and checks each one is present, in range and uses a valid code. If something is wrong it stops the workflow and asks for a correction. It never fills in a missing value.', tools: ['validate_parameters'], input: 'Raw form answers', output: 'Validation report: errors and warnings' },
  { icon: ChartScatter, name: 'Data Analysis Agent', role: 'Compares your values with published reference bands and with the dataset, and notices unusual combinations such as a large ST depression with a downsloping segment.', tools: ['reference_category', 'dataset_position', 'pattern_checks'], input: 'Validated parameters', output: 'Structured findings and flagged inputs' },
  { icon: Cpu, name: 'ML Prediction Agent', role: 'Runs the five trained models, collects each estimated probability, applies your decision threshold and measures how far the models agree.', tools: ['run_models', 'summarize_predictions'], input: 'Validated parameters', output: 'Five predictions and an agreement score' },
  { icon: ScanSearch, name: 'Explainability Agent', role: 'Shows which inputs pushed each estimate up or down. When the models split, it investigates which inputs they read differently. It never claims an input causes a condition.', tools: ['logistic_contributions', 'occlusion_contributions', 'investigate_disagreement'], input: 'Predictions and parameters', output: 'Contributions and a plain-language explanation' },
  { icon: BookOpenCheck, name: 'Health Research Agent', role: 'Finds educational passages from trusted health organisations for the inputs that were flagged or influential, and labels each as general information or related to your results.', tools: ['retrieve_education'], input: 'Flagged and influential inputs', output: 'Referenced passages with source links' },
  { icon: FileText, name: 'Report Generation Agent', role: 'Collects everything the other agents produced into one structured report and a printable PDF. If any step failed, the report says so instead of hiding it.', tools: ['build_pdf'], input: 'All agent outputs', output: 'Report and PDF' },
]
function Technology() {
  const [i, setI] = useState(0)
  const a = AGENTS[i]
  return (
    <section id="technology" className="relative scroll-mt-20 overflow-hidden bg-ink-deep py-20 text-white sm:py-24">
      <div className="paper-grid absolute inset-0 opacity-[.07] invert" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <h2 className="max-w-2xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">Six agents, one shared state</h2>
        <p className="mt-4 max-w-2xl text-lg text-white/65">A LangGraph workflow passes a shared state from agent to agent. Each one has its own tools, and every tool call is written to a log you can read live.</p>
        <div className="mt-12 grid gap-6 lg:grid-cols-[360px_1fr]">
          <div role="tablist" aria-label="Agents" className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
            {AGENTS.map((g, k) => (
              <button key={g.name} role="tab" aria-selected={k === i} onClick={() => setI(k)}
                className={cn('relative flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition', k === i ? 'border-teal/50 bg-white/10 text-white' : 'border-white/10 text-white/60 hover:border-white/25 hover:text-white')}>
                <g.icon className={cn('size-5', k === i ? 'text-teal' : 'text-white/40')} />{g.name}
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={a.name} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.25 }}
              className="rounded-2xl border border-white/12 bg-white/[.04] p-6 sm:p-8">
              <div className="flex items-center gap-4"><span className="grid size-14 place-items-center rounded-2xl bg-teal/15 text-teal"><a.icon className="size-7" /></span>
                <h3 className="text-2xl font-bold">{a.name}</h3></div>
              <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-white/75">{a.role}</p>
              <dl className="mt-7 grid gap-5 text-sm sm:grid-cols-3">
                <div><dt className="font-bold text-white/45">Takes in</dt><dd className="mt-1.5 text-white/85">{a.input}</dd></div>
                <div><dt className="font-bold text-white/45">Hands on</dt><dd className="mt-1.5 text-white/85">{a.output}</dd></div>
                <div><dt className="font-bold text-white/45">Tools it calls</dt><dd className="mt-1.5 flex flex-wrap gap-1.5">{a.tools.map((t) => <code key={t} className="rounded-md bg-white/10 px-2 py-0.5 text-xs text-teal">{t}</code>)}</dd></div>
              </dl>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

function Why() {
  const rows: [string, string][] = [
    ['One model gives one number, with no context.', 'Five models are compared, and their disagreement is shown, not averaged away.'],
    ['Wrong or missing inputs are silently filled in.', 'The intake agent stops and asks for a correction. Nothing is guessed.'],
    ['A score appears with no reasoning.', 'Every estimate shows which inputs moved it, and the limits of the method.'],
    ['Failures are hidden behind a friendly screen.', 'A failed step is reported as failed, and no estimate is invented.'],
    ['Accuracy figures are quoted from the training run.', 'Test metrics come from patients held out of training, and you can move the threshold yourself.'],
  ]
  return (
    <section className="bg-mist py-20 sm:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Why a team of agents beats a single form</h2>
        <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-white shadow-card">
          <div className="grid grid-cols-2 bg-ink text-sm font-bold text-white"><div className="px-5 py-3.5 text-white/70">Typical prediction apps</div><div className="flex items-center gap-2 px-5 py-3.5"><Sparkles className="size-4 text-teal" />CardioCheck AI</div></div>
          {rows.map(([a, b], k) => (
            <div key={k} className="grid grid-cols-2 border-t border-line text-[15px]">
              <div className="flex gap-3 px-5 py-4 text-slate"><X className="mt-0.5 size-5 shrink-0 text-rose/70" />{a}</div>
              <div className="flex gap-3 bg-teal-tint/40 px-5 py-4 font-medium"><Check className="mt-0.5 size-5 shrink-0 text-teal-dark" />{b}</div>
            </div>
          ))}
        </div>
        <p className="mt-6 flex gap-2 text-sm text-slate"><FlaskConical className="mt-0.5 size-4 shrink-0" />CardioCheck AI is an educational prototype trained on 303 patients. It is not clinically validated and never gives a diagnosis.</p>
      </div>
    </section>
  )
}

function Cta() {
  const { user } = useAuth()
  return (
    <section className="bg-white px-4 py-20 sm:px-6">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-ink-deep px-6 py-16 text-center text-white sm:px-12">
        <div className="ecg-grid absolute inset-x-0 bottom-0 h-1/2 opacity-30 [mask-image:linear-gradient(to_top,#000,transparent)]" />
        <h2 className="relative font-display text-3xl font-semibold tracking-tight sm:text-4xl">Your Health Insights Start Here.</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-white/65">Create a free account, answer 13 questions and watch the agents work through your assessment.</p>
        <Button asChild size="lg" variant="teal" className="relative mt-8"><Link to={user ? '/app/assessment/new' : '/register'}>Get Started <ArrowRight className="size-4" /></Link></Button>
      </div>
    </section>
  )
}

export default function Landing() {
  return <><Hero /><Features /><HowItWorks /><Technology /><Why /><Cta /></>
}
