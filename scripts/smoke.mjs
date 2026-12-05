import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const port = 4300 + Math.floor(Math.random() * 500)
const url = `http://127.0.0.1:${port}/`
const out = process.env.SHOTS_DIR ?? 'shots'
mkdirSync(out, { recursive: true })
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' })
let browser
const guard = setTimeout(() => fail('timed out'), 120_000)
function cleanup() { clearTimeout(guard); try { server.kill('SIGTERM') } catch {} }
async function fail(msg) { console.error(`smoke: FAIL — ${msg}`); await browser?.close().catch(() => {}); cleanup(); process.exit(1) }
async function waitForServer() { for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).ok) return } catch {} await new Promise(r => setTimeout(r, 250)) } throw new Error('preview server did not start') }
async function state(page) { return page.evaluate(() => { const { game } = window.__game; return { mode: game.mode, run: game.run, pos: { x: game.player.root.position.x, y: game.player.root.position.y, z: game.player.root.position.z }, vehicle: game.state.vehicle, mission: game.missionStarted } }) }

try {
  await waitForServer()
  browser = await chromium.launch({ args: ['--ignore-gpu-blocklist'] }).catch(() => chromium.launch({ args: ['--ignore-gpu-blocklist'], executablePath: '/usr/bin/chromium' }))
  const errors = []
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US' })
  const page = await context.newPage()
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(String(e)))
  page.on('response', r => r.status() >= 400 && errors.push(`HTTP ${r.status()} ${r.url()}`))
  await page.goto(url)
  await page.waitForSelector('[data-screen="title"].is-active', { timeout: 30_000 })
  await page.screenshot({ path: `${out}/01-title.png` })
  await page.click('[data-action="play"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
  const before = await state(page)
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(1100)
  await page.keyboard.up('KeyW')
  await page.screenshot({ path: `${out}/02-gameplay.png` })
  const after = await state(page)
  const moved = Math.hypot(after.pos.x - before.pos.x, after.pos.z - before.pos.z)
  if (after.mode !== 'playing') throw new Error(`expected playing, got ${after.mode}`)
  if (moved < 1.5) throw new Error(`player barely moved (${moved.toFixed(2)} m)`)
  if (!(after.run.elapsed > before.run.elapsed)) throw new Error('simulation clock did not advance')
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-screen="pause"].is-active')
  await page.screenshot({ path: `${out}/03-pause.png` })
  await page.click('[data-action="resume"]')
  await page.waitForSelector('[data-screen="hud"].is-active')
  await page.click('[data-action="map"]')
  await page.waitForSelector('[data-map-overlay].open')
  await page.screenshot({ path: `${out}/05-city-map.png` })
  await page.click('.map-close-btn')
  await page.waitForSelector('[data-map-overlay]:not(.open)')
  await page.evaluate(() => { const { game } = window.__game; game.player.root.position.set(-44, 0, 70); game.step(1 / 60) })
  await page.waitForTimeout(300)
  const mission = await state(page)
  if (!mission.mission) throw new Error('mission did not activate at the start marker')
  await page.screenshot({ path: `${out}/04-mission.png` })
  await context.close()
  if (errors.length) throw new Error(`console errors:\n  ${errors.join('\n  ')}`)
  await browser.close(); cleanup()
  console.log(`smoke: OK — moved ${moved.toFixed(1)} m; mission activated; screenshots in ${out}/`)
} catch (err) { await fail(err?.message ?? String(err)) }
