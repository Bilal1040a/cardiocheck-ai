// End-to-end browser test. Usage: BASE=http://127.0.0.1:5173 OUT=./shots node e2e.cjs
const { chromium } = require('playwright')
const fs = require('fs')
const BASE = process.env.BASE || 'http://127.0.0.1:5173'
const OUT = process.env.OUT || './shots'
fs.mkdirSync(OUT, { recursive: true })
const log = (...a) => console.log(...a)
let failures = 0
const ok = (c, m) => { if (!c) { failures++; log('FAIL', m) } else log('ok  ', m) }

async function run(viewport, tag) {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport, acceptDownloads: true, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|401/.test(m.text())) errors.push('console: ' + m.text()) })
  const shot = (n) => page.screenshot({ path: `${OUT}/${tag}-${n}.png` })

  // landing
  await page.goto(BASE); await page.waitForSelector('h1'); await page.waitForTimeout(1800)
  ok((await page.textContent('h1')).includes('Understand Your Heart Health'), `${tag} landing hero`)
  await shot('01-landing')
  await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(600); await shot('02-landing-features')
  await page.evaluate(() => document.getElementById('how-it-works').scrollIntoView()); await page.waitForTimeout(2800); await shot('03-how')
  await page.evaluate(() => document.getElementById('technology').scrollIntoView()); await page.waitForTimeout(600)
  await page.getByRole('tab', { name: 'Explainability Agent' }).click(); await page.waitForTimeout(500); await shot('04-tech')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(500); await shot('05-footer')

  // protected route redirect
  await page.goto(BASE + '/app'); await page.waitForURL('**/login')
  ok(true, `${tag} protected route redirects to login`)

  // register
  await page.goto(BASE + '/register')
  const email = `e2e${Date.now()}@example.com`
  await page.fill('#name', 'Bilal Saeed'); await page.fill('#email', email); await page.fill('#pw', 'short')
  await page.click('button[type=submit]'); await page.waitForSelector('text=at least 8 characters')
  ok(true, `${tag} password validation message`)
  await page.fill('#pw', 'Heart2026ok'); await shot('06-register')
  await page.click('button[type=submit]'); await page.waitForURL('**/app')
  await page.waitForSelector('main h1'); await page.waitForTimeout(800); await shot('07-dashboard-empty')

  // assessment: validation first
  await page.goto(BASE + '/app/assessment/new'); await page.waitForSelector('text=Step 1 of 4')
  await page.getByRole('button', { name: 'Next' }).click()
  ok(await page.locator('text=is required').count() > 0, `${tag} form blocks empty step`)
  await page.fill('#f-age', '300'); await page.getByRole('radio', { name: 'Male', exact: true }).click()
  await page.getByRole('radio', { name: 'Typical angina', exact: true }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  ok(await page.locator('text=between 18 and 120').count() > 0, `${tag} range validation`)
  await page.fill('#f-age', '63')
  await page.getByLabel('Fainting or feeling about to faint').check()
  ok(await page.locator('text=Please get medical help now').count() > 0, `${tag} urgent notice appears`)
  await shot('08-form-step1')
  await page.getByLabel('Fainting or feeling about to faint').uncheck()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.fill('#f-trestbps', '145'); await page.fill('#f-chol', '233'); await page.getByRole('radio', { name: 'Yes', exact: true }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('radio', { name: 'Left ventricular hypertrophy', exact: true }).click(); await page.fill('#f-thalach', '150')
  await page.getByRole('radiogroup', { name: 'Exercise-induced angina' }).getByRole('radio', { name: 'No', exact: true }).click()
  await page.fill('#f-oldpeak', '2.3'); await page.getByRole('radio', { name: 'Downsloping', exact: true }).click()
  await page.fill('#f-ca', '0'); await page.getByRole('radio', { name: 'Fixed defect', exact: true }).click()
  await shot('09-form-step3')
  await page.getByRole('button', { name: 'Next' }).click(); await page.waitForSelector('text=Settings for this run'); await shot('10-form-review')
  await page.getByRole('button', { name: 'Run the agents' }).click()

  // live workflow
  await page.waitForURL(/assessments\/[0-9a-f-]{36}/); await page.waitForSelector('text=Live agent workflow')
  await page.waitForTimeout(2200); await shot('11-live-mid')
  const midText = await page.locator('[role=log]').innerText()
  ok(/Patient Intake Agent/.test(midText), `${tag} live log shows backend events`)
  await page.waitForSelector('text=Model agreement', { timeout: 40000 }); await page.waitForTimeout(1500)
  ok(await page.locator('text=Estimates from five models').count() === 1, `${tag} results rendered`)
  await shot('12-results-top')
  await page.screenshot({ path: `${OUT}/${tag}-13-results-full.png`, fullPage: true })
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()])
  const p = await dl.path(); const head = fs.readFileSync(p).subarray(0, 4).toString()
  ok(head === '%PDF', `${tag} PDF downloaded`)
  fs.copyFileSync(p, `${OUT}/${tag}-report.pdf`)

  // other pages
  for (const [path, name, text] of [['/app', '14-dashboard', 'Recent assessments'], ['/app/assessments', '15-history', 'Assessment history'], ['/app/agents', '16-agents', 'AI Agent Center'],
    ['/app/lab', '17-lab', 'Model Laboratory'], ['/app/analytics', '18-analytics', 'Health analytics'], ['/app/reports', '19-reports', 'Reports'], ['/app/settings', '20-settings', 'Settings']]) {
    await page.goto(BASE + path); await page.waitForSelector(`main >> text=${text}`); await page.waitForTimeout(1300); await shot(name)
  }
  // lab slider
  await page.goto(BASE + '/app/lab'); await page.waitForSelector('text=Cross-checked with the server', { timeout: 8000 })
  const before = await page.locator('tbody tr').first().innerText()
  await page.locator('#thr').fill('0.2'); await page.waitForSelector('text=Cross-checked with the server', { timeout: 8000 }); await page.waitForTimeout(500)
  const after = await page.locator('tbody tr').first().innerText()
  ok(before !== after, `${tag} threshold slider changes metrics`); await shot('21-lab-low-threshold')

  // second assessment via sample + invalid path for correction
  await page.goto(BASE + '/app/assessment/new'); await page.getByText('Fill with a sample record').click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Run the agents' }).click(); await page.waitForSelector('text=Model agreement', { timeout: 40000 })
  await page.goto(BASE + '/app/assessments'); await page.waitForSelector('tbody tr')
  const boxes = page.locator('tbody input[type=checkbox]'); await boxes.nth(0).check(); await boxes.nth(1).check()
  await page.waitForSelector('text=Comparison over time'); await page.waitForTimeout(800); await shot('22-compare')
  // delete one
  const hist = page.locator('table').first(); const rowsBefore = await hist.locator('tbody tr').count()
  await page.getByRole('button', { name: 'Delete assessment' }).first().click(); await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.waitForFunction((n) => document.querySelectorAll('table')[0].querySelectorAll('tbody tr').length === n - 1, rowsBefore)
  ok(true, `${tag} delete from history`)

  // settings
  await page.goto(BASE + '/app/settings'); await page.fill('#name', 'Bilal S.'); await page.getByRole('button', { name: 'Save changes' }).click(); await page.waitForSelector('text=Settings saved')
  ok(true, `${tag} settings saved`)
  // logout
  await page.getByRole('button', { name: 'Log out' }).first().click().catch(async () => { await page.getByRole('button', { name: 'Open menu' }).click(); await page.getByRole('button', { name: 'Log out' }).click() })
  await page.waitForURL(BASE + '/'); ok(true, `${tag} logout`)
  await page.goto(BASE + '/app'); await page.waitForURL('**/login'); ok(true, `${tag} session ended`)
  // login again
  await page.fill('#email', email); await page.fill('#pw', 'Heart2026ok'); await page.click('button[type=submit]'); await page.waitForURL('**/app'); ok(true, `${tag} login`)
  ok(errors.length === 0, `${tag} no console errors ${errors.join(' | ')}`)
  await browser.close()
}
;(async () => {
  await run({ width: 1366, height: 820 }, 'desktop')
  await run({ width: 390, height: 844 }, 'mobile')
  log(failures ? `${failures} FAILURES` : 'ALL PASSED'); process.exit(failures ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
