import './styles/main.css'
import { Audio } from './engine/audio'
import { Input } from './engine/input'
import { GameLoop } from './engine/loop'
import { Renderer, suggestQuality } from './engine/renderer'
import { SaveStore } from './engine/save'
import { Game } from './game/game'

const ui = document.querySelector<HTMLElement>('#ui')!
const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const save = new SaveStore()
const input = new Input(canvas)
const audio = new Audio()
let game: Game
let music: AudioBufferSourceNode | undefined
const loadedSounds = new Map<string, AudioBuffer>()
let lastMode = 'attract'

function template(): string {
  return /* html */ `
  <section class="screen boot is-active" data-screen="boot">
    <div class="boot-mark"><span>SD</span><b>COASTLINE CITY</b></div>
    <div class="boot-track"><i></i></div><small>LOADING CITY SYSTEMS</small>
  </section>
  <section class="screen title" data-screen="title">
    <div class="title-wash"></div>
    <div class="title-copy">
      <div class="eyebrow"><span class="dot"></span> OFFLINE SINGLE PLAYER • BUILD 01</div>
      <h1>Sunset<br><em>Drive</em></h1>
      <p class="tagline">Coastline City</p>
      <p class="subline">A neon coastal sandbox built for the long way home.</p>
      <button class="primary-btn" data-action="play">ENTER THE CITY <span>↗</span></button>
      <div class="title-notes"><span>WASD <b>MOVE / DRIVE</b></span><span>E <b>INTERACT</b></span><span>SHIFT <b>SPRINT</b></span></div>
    </div>
    <div class="title-side"><span class="side-kicker">CITY GUIDE / 001</span><b>DRIVE<br>EXPLORE<br>DISCOVER</b><small>MARINA • DOWNTOWN • AIRPORT</small></div>
    <div class="title-footer"><span>© COASTLINE CITY TRANSIT AUTHORITY</span><span>ORIGINAL GAME PROTOTYPE</span></div>
  </section>
  <section class="screen hud" data-screen="hud">
    <header class="hud-header"><div class="brand"><span>SD</span><b>SUNSET DRIVE</b><small>COASTLINE CITY</small></div><div class="weather"><i></i> 28°C &nbsp; / &nbsp; CLEAR</div><button class="pause-btn" data-action="pause">Ⅱ</button></header>
    <aside class="mission-card"><div class="card-label"><span class="live-dot"></span> ACTIVE CONTRACT</div><h2 data-slot="mission">Find Neon Courier</h2><p data-slot="detail"></p><div class="route-row"><span data-slot="objective">MISSION START</span><strong data-slot="distance">—</strong></div><div class="progress"><i data-slot="progress"></i></div><div class="card-foot"><span data-slot="checkpoint">STAND BY</span><b data-slot="reward">$850</b></div></aside>
    <div class="cash-card"><small>AVAILABLE CASH</small><b data-slot="money">$4,200</b></div>
    <div class="vehicle-card"><small>STATUS</small><b data-slot="vehicle">ON FOOT</b><span data-slot="district">SUNSET BOULEVARD</span></div>
    <div class="speed-card"><b data-slot="speed">0</b><span>KM/H</span></div>
    <div class="minimap-wrap"><canvas class="minimap" width="220" height="180"></canvas><div class="map-label">LIVE MAP <span>◉</span></div><button class="map-open-btn" data-action="map">OPEN CITY MAP <span>M</span></button></div>
    <div class="crosshair"><i></i><i></i></div>
    <div class="toast" data-slot="toast"></div>
    <div class="hud-footer"><span><kbd>W A S D</kbd> MOVE / DRIVE</span><span><kbd>E</kbd> ENTER / EXIT</span><span><kbd>SHIFT</kbd> SPRINT</span><span><kbd>ESC</kbd> PAUSE</span></div>
    <div class="map-overlay" data-map-overlay>
      <div class="map-panel">
        <div class="map-panel-head"><div><span class="eyebrow">COASTLINE CITY / NAVIGATION</span><h2>City map</h2><p>Every district. Every shoreline. Find your next route.</p></div><button class="map-close-btn" data-action="map">CLOSE <span>×</span></button></div>
        <canvas class="full-map" width="980" height="650"></canvas>
        <div class="map-legend"><span><i class="legend-dot player"></i> YOU</span><span><i class="legend-dot mission"></i> CONTRACT</span><span><i class="legend-dot venue"></i> VENUE</span><span><i class="legend-dot district"></i> DISTRICT</span></div>
      </div>
    </div>
  </section>
  <section class="screen overlay" data-screen="pause"><div class="modal"><span class="eyebrow">COASTLINE CITY / PAUSED</span><h2>Take five.</h2><p>The city will still be glowing when you get back.</p><button class="primary-btn" data-action="resume">RESUME <span>↗</span></button><button class="ghost-btn" data-action="quit">RETURN TO TITLE</button></div></section>
  <section class="screen overlay" data-screen="results"><div class="modal result-modal"><span class="eyebrow">CONTRACT REPORT</span><h2 data-slot="resultTitle">Run complete.</h2><p data-slot="resultCopy"></p><div class="result-number"><small>FINAL BALANCE</small><b data-slot="resultMoney">$0</b></div><button class="primary-btn" data-action="play">RUN IT BACK <span>↗</span></button><button class="ghost-btn" data-action="quit">RETURN TO TITLE</button></div></section>`
}

function setScreen(screen: string): void {
  for (const el of ui.querySelectorAll<HTMLElement>('[data-screen]')) el.classList.toggle('is-active', el.dataset.screen === screen)
}
function slot(name: string): HTMLElement { return ui.querySelector<HTMLElement>(`[data-slot="${name}"]`)! }
function formatMoney(value: number): string { return `$${Math.round(value).toLocaleString('en-US')}` }

function renderMinimap(): void {
  const map = ui.querySelector<HTMLCanvasElement>('.minimap')!
  const ctx = map.getContext('2d')!
  ctx.clearRect(0, 0, map.width, map.height)
  ctx.fillStyle = 'rgba(9,20,35,.82)'; ctx.fillRect(0, 0, map.width, map.height)
  ctx.strokeStyle = 'rgba(126,249,255,.13)'; ctx.lineWidth = 1
  for (let x = 12; x < 220; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 180); ctx.stroke() }
  for (let y = 12; y < 180; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(220, y); ctx.stroke() }
  ctx.strokeStyle = 'rgba(242,225,187,.35)'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(0, 88); ctx.lineTo(220, 88); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(113, 0); ctx.lineTo(113, 180); ctx.stroke()
  ctx.fillStyle = 'rgba(11,75,112,.9)'; ctx.fillRect(0, 0, 66, 180)
  for (const item of game.mapObjects) {
    const x = THREE_MAP(item.x, 0, 220)
    const y = THREE_MAP(item.z, -140, 180)
    ctx.beginPath(); ctx.arc(x, y, item.kind === 'player' ? 5 : 3.5, 0, Math.PI * 2)
    ctx.fillStyle = item.kind === 'player' ? '#fff1c7' : item.kind === 'target' ? '#ff8b62' : item.kind === 'start' ? '#ffd35c' : '#7ef9ff'
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = item.kind === 'player' ? 12 : 6; ctx.fill(); ctx.shadowBlur = 0
  }
}
function renderCityMap(): void {
  const map = ui.querySelector<HTMLCanvasElement>('.full-map')!
  const ctx = map.getContext('2d')!
  const w = map.width; const h = map.height
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#071c34'; ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(126,249,255,.08)'; ctx.lineWidth = 1
  for (let x = 40; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
  for (let y = 35; y < h; y += 35) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
  const sx = (x: number) => 110 + ((x + 150) / 300) * 760
  const sy = (z: number) => 54 + ((z + 140) / 280) * 530
  const coast = [[-138,118],[-116,91],[-128,58],[-112,32],[-126,4],[-117,-24],[-132,-58],[-112,-91],[-79,-120],[-42,-133],[-8,-119],[24,-136],[68,-122],[108,-128],[137,-96],[124,-61],[142,-27],[126,4],[137,36],[116,67],[108,106],[70,126],[35,113],[2,133],[-34,116],[-70,130],[-108,126]]
  ctx.beginPath(); coast.forEach(([x, z], i) => i ? ctx.lineTo(sx(x), sy(z)) : ctx.moveTo(sx(x), sy(z))); ctx.closePath()
  ctx.fillStyle = '#40553f'; ctx.shadowColor = 'rgba(86,220,190,.2)'; ctx.shadowBlur = 22; ctx.fill(); ctx.shadowBlur = 0
  ctx.strokeStyle = '#9dbf9b'; ctx.lineWidth = 3; ctx.stroke()
  ctx.fillStyle = 'rgba(212,181,123,.24)'; ctx.fill()
  const districts = [
    ['MERIDIAN HEIGHTS', -75, 74, '#c77b7c'], ['SUNSET BOULEVARD', -5, 54, '#e7bf78'], ['DOWNTOWN CORE', 4, -4, '#7ef9ff'],
    ['BLUEWATER MARINA', -91, -49, '#70b9d7'], ['FOUNDRY ROW', 82, -63, '#c99577'], ['COASTLINE AIRPORT', 101, 67, '#b69adb'],
  ]
  ctx.font = '800 15px ManusCC0, sans-serif'; ctx.textAlign = 'center'
  for (const [name, x, z, color] of districts) { ctx.fillStyle = String(color); ctx.globalAlpha = .86; ctx.fillText(String(name), sx(Number(x)), sy(Number(z))); ctx.globalAlpha = 1 }
  ctx.strokeStyle = 'rgba(245,232,208,.62)'; ctx.lineWidth = 7; ctx.lineCap = 'round'
  for (const x of [-125, -82, -42, 0, 42, 82, 122]) { ctx.beginPath(); ctx.moveTo(sx(x), sy(-130)); ctx.lineTo(sx(x), sy(130)); ctx.stroke() }
  for (const z of [-118, -76, -36, 6, 48, 90, 128]) { ctx.beginPath(); ctx.moveTo(sx(-145), sy(z)); ctx.lineTo(sx(145), sy(z)); ctx.stroke() }
  ctx.strokeStyle = '#ffcf7c'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(sx(-135), sy(102)); ctx.bezierCurveTo(sx(-40), sy(60), sx(38), sy(88), sx(132), sy(42)); ctx.stroke()
  for (const item of game.mapObjects) {
    const x = sx(item.x); const y = sy(item.z)
    ctx.beginPath(); ctx.arc(x, y, item.kind === 'player' ? 9 : 6, 0, Math.PI * 2)
    ctx.fillStyle = item.kind === 'player' ? '#fff1c7' : item.kind === 'target' ? '#ff8b62' : item.kind === 'start' ? '#ffd35c' : '#7ef9ff'
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0
  }
  for (const [x, z, color] of [[0, -99, '#ff7c9c'], [80, -90, '#7ef9ff'], [12, 112, '#ffc57f']]) { ctx.fillStyle = String(color); ctx.fillRect(sx(Number(x)) - 5, sy(Number(z)) - 5, 10, 10) }
}
function THREE_MAP(value: number, _min: number, _size: number): number { return ((value + 150) / 300) * 220 }

async function loadSound(url: string): Promise<AudioBuffer | undefined> {
  const cached = loadedSounds.get(url); if (cached) return cached
  try { const buffer = await audio.load(url); loadedSounds.set(url, buffer); return buffer } catch { return undefined }
}
function updateHud(): void {
  const state = game.state
  slot('mission').textContent = state.mission
  slot('detail').textContent = state.detail
  slot('objective').textContent = state.objective.toUpperCase()
  slot('distance').textContent = `${Math.max(0, Math.round(state.objectiveDistance))} M`
  slot('money').textContent = formatMoney(state.money)
  slot('vehicle').textContent = state.vehicle.toUpperCase()
  slot('district').textContent = state.district.toUpperCase()
  slot('speed').textContent = String(state.speed).padStart(2, '0')
  slot('checkpoint').textContent = state.checkpoint.toUpperCase()
  slot('reward').textContent = formatMoney(state.reward)
  slot('progress').style.transform = `scaleX(${state.progress || 0.04})`
  const toast = slot('toast')
  toast.textContent = game.toastVisible ? game.toastMessage : ''
  toast.classList.toggle('show', game.toastVisible)
  renderMinimap()
  if (ui.querySelector<HTMLElement>('[data-map-overlay]')?.classList.contains('open')) renderCityMap()
}

function start(): void {
  audio.unlock()
  if (!music) void loadSound('/assets/audio/coastline-drive.mp3').then(buffer => {
    if (buffer) music = audio.playBuffer(buffer, 'music', true)
    else audio.startMusic()
  })
  game.start()
  setScreen('hud')
}
function pause(): void { if (game.mode === 'playing') { game.pause(); setScreen('pause'); input.unlockPointer() } }
function resume(): void { if (game.mode === 'paused') { game.resume(); setScreen('hud') } }
function quit(): void { game.toTitle(); setScreen('title'); input.unlockPointer() }
function toggleMap(): void {
  const overlay = ui.querySelector<HTMLElement>('[data-map-overlay]')!
  overlay.classList.toggle('open')
  if (overlay.classList.contains('open')) { renderCityMap(); input.unlockPointer() }
}

ui.innerHTML = template()
ui.addEventListener('click', event => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')
  if (!target) return
  audio.unlock(); audio.play('ui')
  const action = target.dataset.action
  if (action === 'play') start()
  else if (action === 'pause') pause()
  else if (action === 'resume') resume()
  else if (action === 'quit') quit()
  else if (action === 'map') toggleMap()
})
document.addEventListener('keydown', event => {
  if (event.key.toLowerCase() === 'm' && game?.mode === 'playing') toggleMap()
})
canvas.addEventListener('click', () => { if (game?.mode === 'playing') input.lockPointer() })

async function boot(): Promise<void> {
  const track = ui.querySelector<HTMLElement>('.boot-track i')!
  const renderer = new Renderer(canvas, save.data.quality || suggestQuality())
  game = new Game(renderer, input, audio)
  ;(window as unknown as { __game: unknown }).__game = { game, input, save }
  for (let i = 1; i <= 5; i++) { await new Promise(resolve => setTimeout(resolve, 70)); track.style.transform = `scaleX(${i / 5})` }
  setScreen('title')
  const loop = new GameLoop({
    beforeFrame: () => {
      input.update()
      if (input.consume('pause')) { if (game.mode === 'playing') pause(); else if (game.mode === 'paused') resume() }
    },
    step: dt => game.step(dt),
    render: (_alpha, frameSeconds) => {
      game.render(_alpha, frameSeconds)
      if (game.mode === 'playing') updateHud()
      if (game.mode === 'ended' && lastMode !== 'ended') {
        slot('resultTitle').textContent = game.run.phase === 'won' ? 'Coastline legend.' : 'City time expired.'
        slot('resultCopy').textContent = game.run.phase === 'won' ? 'Three contracts. One very good night.' : 'The route got away this time. Reset the run and take the fast lane.'
        slot('resultMoney').textContent = formatMoney(game.state.money)
        setScreen('results'); input.unlockPointer()
      }
      lastMode = game.mode
    },
  })
  loop.start()
}

boot().catch(error => {
  console.error(error)
  ui.innerHTML = `<div class="fatal">CITY SYSTEMS OFFLINE<br><small>${String(error)}</small></div>`
})
