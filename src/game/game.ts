import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Audio } from '../engine/audio'
import type { Input } from '../engine/input'
import type { Renderer } from '../engine/renderer'

export type Mode = 'attract' | 'playing' | 'paused' | 'ended'
export type Mission = { name: string; detail: string; start: THREE.Vector3; target: THREE.Vector3; reward: number; accent: string }
export type Compass = { angle: number; distance: number; rise: number }
export type Hint = 'move' | 'look' | 'jump' | 'dash' | 'cores'

type Vehicle = { root: THREE.Group; name: string; color: string; speed: number; heading: number; parked: boolean; boat?: boolean }
type Pedestrian = { root: THREE.Group; phase: number; radius: number; speed: number }

type GameState = {
  mission: string
  detail: string
  objective: string
  objectiveDistance: number
  reward: number
  money: number
  speed: number
  vehicle: string
  district: string
  checkpoint: string
  progress: number
}

const SKY = new THREE.Color('#251c49')
const ROAD = new THREE.MeshStandardMaterial({ color: '#202b40', roughness: 0.84, metalness: 0.1 })
const SIDEWALK = new THREE.MeshStandardMaterial({ color: '#72798d', roughness: 0.95 })
const WATER = new THREE.MeshStandardMaterial({ color: '#0b4b70', roughness: 0.22, metalness: 0.28, emissive: '#06263b', emissiveIntensity: 0.22 })
const GLASS = new THREE.MeshStandardMaterial({ color: '#204c74', roughness: 0.18, metalness: 0.55, emissive: '#113b5d', emissiveIntensity: 0.18 })
const CONCRETE = new THREE.MeshStandardMaterial({ color: '#8b8490', roughness: 0.85 })
const NEON = new THREE.MeshStandardMaterial({ color: '#7ef9ff', emissive: '#24d5e8', emissiveIntensity: 2.4, toneMapped: false })
const CORAL = new THREE.MeshStandardMaterial({ color: '#ff8b62', emissive: '#ef4b45', emissiveIntensity: 1.7, toneMapped: false })
const PALMS = new THREE.MeshStandardMaterial({ color: '#265b4b', roughness: 0.9 })

function box(w: number, h: number, d: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function cylinder(radius: number, height: number, material: THREE.Material, radial = 10): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.92, height, radial), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function label(text: string, color = '#f5e8d0', scale = 0.32): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.font = '800 42px ManusCC0, sans-serif'
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.fillText(text, canvas.width / 2, 74)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(scale * 4, scale, 1)
  return sprite
}

export class Game {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(56, 1, 0.1, 900)
  readonly player: { root: THREE.Group; position: THREE.Vector3 } = { root: new THREE.Group(), position: new THREE.Vector3(0, 0, 64) }
  readonly run = { timeLeft: 0, elapsed: 0, phase: 'playing' as 'playing' | 'won' | 'lost', unranked: false }
  mode: Mode = 'attract'
  reducedMotion = false

  private readonly city = new THREE.Group()
  private readonly actors = new THREE.Group()
  private readonly vehicles: Vehicle[] = []
  private readonly pedestrians: Pedestrian[] = []
  private readonly markers: THREE.Group[] = []
  private readonly planes: THREE.Group[] = []
  private readonly venueLights: THREE.PointLight[] = []
  private readonly missions: Mission[] = [
    { name: 'Neon Courier', detail: 'Take the sealed drive from Harbor Market to the Meridian towers.', start: new THREE.Vector3(-44, 0, 70), target: new THREE.Vector3(32, 0, -42), reward: 850, accent: '#7ef9ff' },
    { name: 'Ghost Ride', detail: 'Recover the orange coupe before the tow drone locks it down.', start: new THREE.Vector3(32, 0, -42), target: new THREE.Vector3(94, 0, 16), reward: 1250, accent: '#ffb35c' },
    { name: 'Bluewater Drop', detail: 'Deliver the package to the marina launch at Pier Nine.', start: new THREE.Vector3(94, 0, 16), target: new THREE.Vector3(-106, 0, -34), reward: 1800, accent: '#ff7c9c' },
  ]
  private missionIndex = 0
  private missionActive = false
  private missionProgress = 0
  private money = 4200
  private time = 0
  private yaw = Math.PI
  private pitch = 0.36
  private vehicle?: Vehicle
  private boat?: Vehicle
  private shake = 0
  private flashTimer = 0
  private toast = ''
  private toastTimer = 0

  constructor(private readonly renderer: Renderer, private readonly input: Input, private readonly audio: Audio) {
    this.scene.background = SKY
    this.scene.fog = new THREE.FogExp2('#2b2852', 0.0074)
    this.scene.add(this.city, this.actors, this.player.root)
    this.buildEnvironment()
    this.buildPlayer()
    this.buildVehicles()
    this.buildPedestrians()
    this.buildMissionMarkers()
    this.player.position.copy(this.player.root.position)
    this.camera.position.set(0, 10, 105)
    this.camera.lookAt(0, 2, 80)
    void this.tryLoadHeroVehicle()
  }

  private buildEnvironment(): void {
    const hemi = new THREE.HemisphereLight('#ffb197', '#162035', 1.9)
    this.scene.add(hemi)
    const sun = new THREE.DirectionalLight('#ffd8bb', 4.2)
    sun.position.set(-120, 160, 90)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.left = -180
    sun.shadow.camera.right = 180
    sun.shadow.camera.top = 180
    sun.shadow.camera.bottom = -180
    this.scene.add(sun)
    const fill = new THREE.PointLight('#36b9dc', 18, 85, 2)
    fill.position.set(-18, 22, -30)
    this.scene.add(fill)

    const ocean = box(460, 0.7, 360, WATER)
    ocean.position.set(0, -0.2, 0)
    this.city.add(ocean)
    this.addIslandTerrain()

    // A legible arterial network gives the district a large-city silhouette while staying fast.
    for (const x of [-125, -82, -42, 0, 42, 82, 122]) this.addRoad(x, 0, 5.2, 278, false)
    for (const z of [-118, -76, -36, 6, 48, 90, 128]) this.addRoad(0, z, 350, 5.2, true)
    for (let i = 0; i < 16; i++) {
      const x = -120 + (i % 8) * 34
      const z = -104 + Math.floor(i / 8) * 66
      this.addBuildingCluster(x, z, i < 7 ? 'downtown' : 'residential')
    }
    this.addBuildingCluster(-28, 38, 'downtown')
    this.addBuildingCluster(28, 22, 'residential')
    for (let i = 0; i < 11; i++) this.addBuildingCluster(52 + (i % 4) * 22, -102 + Math.floor(i / 4) * 32, 'industrial')
    this.addInfillBlocks()
    this.addMarina()
    this.addAirport()
    this.addRoadsideLife()
    this.addLandmarks()
  }

  private addIslandTerrain(): void {
    const coastline = new THREE.Shape()
    const points = [
      [-138, 118], [-116, 91], [-128, 58], [-112, 32], [-126, 4], [-117, -24], [-132, -58],
      [-112, -91], [-79, -120], [-42, -133], [-8, -119], [24, -136], [68, -122], [108, -128],
      [137, -96], [124, -61], [142, -27], [126, 4], [137, 36], [116, 67], [108, 106],
      [70, 126], [35, 113], [2, 133], [-34, 116], [-70, 130], [-108, 126],
    ]
    coastline.moveTo(points[0][0], points[0][1])
    for (const [x, z] of points.slice(1)) coastline.lineTo(x, z)
    coastline.closePath()

    const cliff = new THREE.Mesh(new THREE.ExtrudeGeometry(coastline, { depth: 1.2, bevelEnabled: true, bevelSegments: 2, bevelSize: 1.3, bevelThickness: 0.6 }), new THREE.MeshStandardMaterial({ color: '#394636', roughness: 0.98 }))
    cliff.rotation.x = -Math.PI / 2
    cliff.position.y = -0.58
    cliff.receiveShadow = true
    this.city.add(cliff)

    const land = new THREE.Mesh(new THREE.ShapeGeometry(coastline), new THREE.MeshStandardMaterial({ color: '#667355', roughness: 0.94 }))
    land.rotation.x = -Math.PI / 2
    land.position.y = -0.02
    land.receiveShadow = true
    this.city.add(land)

    const beach = new THREE.Mesh(new THREE.ShapeGeometry(coastline), new THREE.MeshBasicMaterial({ color: '#d4b57b', transparent: true, opacity: 0.18, side: THREE.DoubleSide }))
    beach.scale.set(0.985, 0.985, 0.985)
    beach.rotation.x = -Math.PI / 2
    beach.position.y = 0.015
    this.city.add(beach)

    for (const [x, z, scale] of [[-104, 92, 1.2], [-76, 112, 0.8], [105, -93, 1.1], [84, 112, 0.7], [-120, -42, 0.65]]) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(15 * scale, 16 * scale, 9), new THREE.MeshStandardMaterial({ color: '#526344', roughness: 1 }))
      hill.position.set(x, 8 * scale, z)
      hill.rotation.y = (x + z) * 0.02
      hill.castShadow = true
      hill.receiveShadow = true
      this.city.add(hill)
    }
  }

  private addInfillBlocks(): void {
    const xCenters = [-103, -62, -21, 21, 62, 103]
    const zCenters = [-97, -56, -15, 27, 69, 109]
    for (const x of xCenters) for (const z of zCenters) {
      if (x > 55 && z > 70) continue
      const district = x > 48 && z < -50 ? 'industrial' : Math.abs(x) < 35 && z < 35 ? 'downtown' : 'residential'
      this.addBuildingCluster(x, z, district)
    }
  }

  private addRoad(x: number, z: number, width: number, length: number, horizontal: boolean): void {
    const road = box(horizontal ? length : width, 0.12, horizontal ? width : length, ROAD)
    road.position.set(x, 0.06, z)
    this.city.add(road)
    const dashes = Math.floor(length / 12)
    for (let i = -dashes; i <= dashes; i++) {
      const mark = box(horizontal ? 5 : 0.24, 0.025, horizontal ? 0.24 : 5, new THREE.MeshStandardMaterial({ color: '#d8c791', roughness: 0.8 }))
      mark.position.set(horizontal ? x + i * 12 : x, 0.14, horizontal ? z : z + i * 12)
      this.city.add(mark)
    }
  }

  private addBuildingCluster(x: number, z: number, district: 'downtown' | 'residential' | 'industrial'): void {
    const count = district === 'downtown' ? 3 : 2
    for (let j = 0; j < count; j++) {
      const w = district === 'downtown' ? 10 + (j % 2) * 4 : 12
      const d = district === 'downtown' ? 12 : 11
      const h = district === 'downtown' ? 18 + Math.abs((j * 13 + Math.round(x)) % 35) : district === 'industrial' ? 6 + (j % 3) * 2 : 8 + (j % 2) * 3
      const palette = ['#9aa8b1', '#b7a29a', '#7c8f9d', '#c18e78', '#718493']
      const material = district === 'industrial' ? CONCRETE : district === 'downtown' ? GLASS : new THREE.MeshStandardMaterial({ color: palette[Math.abs(Math.round(x + z + j)) % palette.length], roughness: 0.72 })
      const b = box(w, h, d, material)
      b.position.set(x + (j - 1) * 15, h / 2, z + (j % 2 ? 5 : -5))
      b.rotation.y = ((j * 17 + Math.round(x * 0.3)) % 7 - 3) * 0.025
      this.city.add(b)
      if (district !== 'industrial') {
        for (let floor = 1; floor < Math.min(12, Math.floor(h / 3.4)); floor++) {
          const windows = box(Math.max(2, w - 2), 0.18, 0.08, floor % 2 ? CORAL : NEON)
          windows.position.set(b.position.x, floor * 3.25, b.position.z + d / 2 + 0.06)
          this.city.add(windows)
          if (floor % 3 === 0 && district === 'residential') {
            const balcony = box(Math.max(3, w - 4), 0.12, 1.1, SIDEWALK)
            balcony.position.set(b.position.x, floor * 3.25 - 0.35, b.position.z + d / 2 + 0.38)
            this.city.add(balcony)
          }
        }
      }
      const roof = box(w + 0.5, 0.25, d + 0.5, district === 'downtown' ? NEON : SIDEWALK)
      roof.position.set(b.position.x, h + 0.1, b.position.z)
      this.city.add(roof)
      const rooftop = cylinder(district === 'industrial' ? 1.3 : 0.8, 1.2, district === 'downtown' ? NEON : CONCRETE, 8)
      rooftop.position.set(b.position.x + (j - 1) * 1.5, h + 0.7, b.position.z)
      this.city.add(rooftop)
    }
  }

  private addMarina(): void {
    const deck = box(72, 0.7, 15, new THREE.MeshStandardMaterial({ color: '#5d443c', roughness: 0.75 }))
    deck.position.set(-90, 0.25, -36)
    this.city.add(deck)
    for (let i = 0; i < 9; i++) {
      const pier = box(3, 0.9, 18, new THREE.MeshStandardMaterial({ color: '#6d5345', roughness: 0.85 }))
      pier.position.set(-118 + i * 7, 0.3, -48)
      this.city.add(pier)
    }
    const sign = label('PIER NINE  •  BLUEWATER', '#ffca89', 0.46)
    sign.position.set(-104, 8, -29)
    this.city.add(sign)
    const buoy = cylinder(0.9, 2.2, CORAL)
    buoy.position.set(-115, 1, -59)
    this.city.add(buoy)
    this.boat = this.createBoat(-100, 0.8, -52, '#f1d8bd')
    this.vehicles.push(this.boat)
  }

  private addAirport(): void {
    const runway = box(105, 0.16, 26, new THREE.MeshStandardMaterial({ color: '#2a303b', roughness: 0.92 }))
    runway.position.set(100, 0.1, 74)
    this.city.add(runway)
    for (let i = -4; i <= 4; i++) {
      const stripe = box(8, 0.025, 0.35, new THREE.MeshStandardMaterial({ color: '#ece4c8', roughness: 0.8 }))
      stripe.position.set(100 + i * 12, 0.2, 74)
      this.city.add(stripe)
    }
    const terminal = box(38, 7, 14, GLASS)
    terminal.position.set(100, 3.5, 49)
    this.city.add(terminal)
    const terminalRoof = box(42, 0.35, 18, NEON)
    terminalRoof.position.set(100, 7.2, 49)
    this.city.add(terminalRoof)
    const sign = label('COASTLINE AIRPORT', '#8feaff', 0.52)
    sign.position.set(100, 11, 47)
    this.city.add(sign)
    for (let i = 0; i < 3; i++) {
      const plane = new THREE.Group()
      const fuselage = box(5.4, 0.5, 0.65, new THREE.MeshStandardMaterial({ color: '#f4ead7', roughness: 0.48, metalness: 0.25 }))
      const wing = box(1.3, 0.08, 5.2, GLASS)
      const tail = box(0.7, 0.7, 0.12, CORAL)
      tail.position.x = -2.2
      plane.add(fuselage, wing, tail)
      plane.position.set(55 + i * 38, 24 + i * 4, 100 + i * 18)
      plane.rotation.y = Math.PI / 2
      plane.traverse(obj => { obj.castShadow = true })
      this.actors.add(plane)
      this.planes.push(plane)
    }
  }

  private addRoadsideLife(): void {
    for (let i = 0; i < 64; i++) {
      const x = -136 + ((i * 37) % 270)
      const z = -128 + ((i * 61) % 245)
      const trunk = cylinder(0.34 + (i % 3) * 0.08, 4.6 + (i % 4) * 0.35, new THREE.MeshStandardMaterial({ color: '#76513c', roughness: 1 }), 8)
      trunk.position.set(x, 2.3, z)
      const crown = new THREE.Mesh(new THREE.SphereGeometry(2.2 + (i % 3) * 0.35, 8, 6), PALMS)
      crown.position.set(x, 5.7, z)
      crown.scale.set(0.6, 1.4, 0.6)
      crown.castShadow = true
      this.city.add(trunk, crown)
    }
    for (let i = 0; i < 36; i++) {
      const x = -126 + (i % 12) * 23
      const z = -110 + Math.floor(i / 12) * 72 + (i % 2 ? 7 : -7)
      const pole = cylinder(0.07, 3.8, new THREE.MeshStandardMaterial({ color: '#24374b', metalness: 0.55, roughness: 0.4 }), 8)
      pole.position.set(x, 1.9, z)
      const lamp = new THREE.PointLight(i % 2 ? '#ffc48f' : '#76e8f4', 2.8, 11, 2)
      lamp.position.set(x, 3.9, z)
      this.city.add(pole, lamp)
    }
    for (const p of [[-48, 0, 102], [9, 0, 42], [74, 0, -26], [-8, 0, -80]]) {
      const market = box(9, 3.4, 6, new THREE.MeshStandardMaterial({ color: '#d36c50', roughness: 0.68 }))
      market.position.set(p[0], 1.7, p[2])
      this.city.add(market)
      const awning = box(9.8, 0.35, 6.8, CORAL)
      awning.position.set(p[0], 3.7, p[2])
      this.city.add(awning)
      const sign = label('MARKET', '#ffe4a3', 0.25)
      sign.position.set(p[0], 4.45, p[2] - 3.1)
      this.city.add(sign)
    }
  }

  private addLandmarks(): void {
    const customs = box(18, 5, 12, new THREE.MeshStandardMaterial({ color: '#26384e', roughness: 0.62, metalness: 0.24 }))
    customs.position.set(80, 2.5, -90)
    this.city.add(customs)
    const neon = box(15, 0.4, 0.4, NEON)
    neon.position.set(80, 5.9, -96.2)
    this.city.add(neon)
    const sign = label('COASTLINE CUSTOMS', '#8ffbff', 0.5)
    sign.position.set(80, 8.4, -96)
    this.city.add(sign)
    const garage = box(12, 4.8, 9, new THREE.MeshStandardMaterial({ color: '#493a58', roughness: 0.78 }))
    garage.position.set(12, 2.4, 112)
    this.city.add(garage)
    const garageDoor = box(7, 3.1, 0.2, new THREE.MeshStandardMaterial({ color: '#152538', metalness: 0.4, roughness: 0.45 }))
    garageDoor.position.set(12, 2.1, 107.45)
    this.city.add(garageDoor)
    const garageSign = label('RANDOM GARAGE', '#ffc57f', 0.37)
    garageSign.position.set(12, 6.4, 107)
    this.city.add(garageSign)

    const club = new THREE.Group()
    const shell = new THREE.MeshStandardMaterial({ color: '#17172b', roughness: 0.52, metalness: 0.28 })
    const wall = box(24, 7, 0.7, shell)
    wall.position.set(0, 3.5, -100)
    const sideL = box(0.7, 7, 16, shell)
    sideL.position.set(-11.7, 3.5, -92)
    const sideR = box(0.7, 7, 16, shell)
    sideR.position.set(11.7, 3.5, -92)
    const roof = box(25, 0.45, 17, NEON)
    roof.position.set(0, 7.25, -92)
    const canopy = box(20, 0.5, 3.4, CORAL)
    canopy.position.set(0, 6.25, -100.8)
    const doorway = box(5.5, 4.5, 0.18, new THREE.MeshStandardMaterial({ color: '#0b1020', emissive: '#5d174c', emissiveIntensity: 1.5, toneMapped: false }))
    doorway.position.set(0, 2.25, -100.42)
    const doorGlow = box(6.2, 4.9, 0.12, new THREE.MeshStandardMaterial({ color: '#ff82c7', emissive: '#ff3ea6', emissiveIntensity: 3, toneMapped: false, transparent: true, opacity: 0.42 }))
    doorGlow.position.set(0, 2.45, -100.55)
    const signBar = box(17, 0.28, 0.28, NEON)
    signBar.position.set(0, 5.7, -101.15)
    const clubSign = label('VELVET TIDE', '#ff9bd5', 0.58)
    clubSign.position.set(0, 9.25, -99.9)
    const clubSub = label('ADULT NIGHTLIFE  •  LOUNGE & SHOWS', '#ffd3ea', 0.22)
    clubSub.position.set(0, 8.35, -99.9)
    club.add(wall, sideL, sideR, roof, canopy, doorway, doorGlow, signBar, clubSign, clubSub)

    for (const x of [-8.8, 8.8]) {
      const post = box(0.35, 5.3, 0.35, CORAL)
      post.position.set(x, 2.65, -100.65)
      club.add(post)
      const lamp = new THREE.PointLight(x < 0 ? '#ff4aa9' : '#63efff', 18, 22, 2)
      lamp.position.set(x, 4.2, -102)
      this.venueLights.push(lamp)
      club.add(lamp)
    }

    for (const x of [-4.2, 4.2]) {
      const bouncer = new THREE.Group()
      const body = box(0.7, 1.8, 0.45, new THREE.MeshStandardMaterial({ color: '#111522', roughness: 0.85 }))
      body.position.y = 0.9
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: '#8b5e52', roughness: 0.9 }))
      head.position.y = 2.08
      bouncer.add(body, head)
      bouncer.position.set(x, 0, -99.7)
      club.add(bouncer)
    }

    const lounge = box(15, 0.18, 2.4, new THREE.MeshStandardMaterial({ color: '#552345', roughness: 0.7 }))
    lounge.position.set(0, 0.22, -97.5)
    club.add(lounge)
    this.city.add(club)
  }

  private buildPlayer(): void {
    const root = new THREE.Group()
    const jacket = new THREE.MeshStandardMaterial({ color: '#e66d3d', roughness: 0.8 })
    const dark = new THREE.MeshStandardMaterial({ color: '#1a2431', roughness: 0.82 })
    const body = box(1.15, 1.6, 0.6, jacket)
    body.position.y = 2.25
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 14, 10), new THREE.MeshStandardMaterial({ color: '#c98263', roughness: 0.9 }))
    head.position.y = 3.45
    const legL = box(0.35, 1.15, 0.42, dark); legL.position.set(-0.28, 0.9, 0)
    const legR = box(0.35, 1.15, 0.42, dark); legR.position.set(0.28, 0.9, 0)
    const armL = box(0.28, 1.1, 0.32, jacket); armL.position.set(-0.78, 2.35, 0); armL.rotation.z = -0.12
    const armR = box(0.28, 1.1, 0.32, jacket); armR.position.set(0.78, 2.35, 0); armR.rotation.z = 0.12
    root.add(body, head, legL, legR, armL, armR)
    root.position.set(0, 0, 64)
    this.player.root.add(root)
    this.player.position.copy(root.position)
    root.traverse(o => { o.castShadow = true; o.receiveShadow = true })
  }

  private buildVehicles(): void {
    const parked = [
      { x: -44, z: 76, color: '#f2bc57', name: 'Vela GT' },
      { x: 18, z: 42, color: '#7ed6d4', name: 'Mako S' },
      { x: 72, z: -24, color: '#c973c3', name: 'Orbit RS' },
      { x: 35, z: -42, color: '#e66b38', name: 'Courier Coupe' },
    ]
    for (const car of parked) this.vehicles.push(this.createCar(car.x, 0.6, car.z, car.color, car.name))
    for (let i = 0; i < 9; i++) {
      const traffic = this.createCar(-120 + i * 28, 0.6, 6 + (i % 3) * 2, ['#73a6d6', '#d06e57', '#c7c8cc'][i % 3], 'City Traffic')
      traffic.parked = false
      traffic.speed = 5 + (i % 4) * 1.5
      traffic.heading = i % 2 ? Math.PI / 2 : 0
      this.vehicles.push(traffic)
    }
  }

  private createCar(x: number, y: number, z: number, color: string, name: string): Vehicle {
    const root = new THREE.Group()
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.58 })
    const dark = new THREE.MeshStandardMaterial({ color: '#121d2b', roughness: 0.34, metalness: 0.44 })
    const body = box(3.8, 0.65, 1.9, paint); body.position.y = 0.75
    const cabin = box(2.05, 0.62, 1.55, GLASS); cabin.position.set(-0.15, 1.28, 0)
    const hood = box(1.1, 0.18, 1.7, paint); hood.position.set(1.3, 1.03, 0)
    root.add(body, cabin, hood)
    for (const wx of [-1.3, 1.3]) for (const wz of [-1, 1]) {
      const wheel = cylinder(0.38, 0.24, dark, 14)
      wheel.rotation.x = Math.PI / 2
      wheel.position.set(wx, 0.43, wz * 0.82)
      root.add(wheel)
    }
    const head = box(0.14, 0.16, 1.15, NEON); head.position.set(1.95, 0.84, 0); root.add(head)
    root.position.set(x, y, z)
    root.rotation.y = Math.PI
    root.castShadow = true
    root.receiveShadow = true
    this.actors.add(root)
    return { root, name, color, speed: 0, heading: root.rotation.y, parked: true }
  }

  private createBoat(x: number, y: number, z: number, color: string): Vehicle {
    const root = new THREE.Group()
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 3.2, 4, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.35 }))
    hull.rotation.z = Math.PI / 2
    hull.scale.set(1, 0.45, 0.7)
    const canopy = box(1.35, 0.9, 1.5, GLASS); canopy.position.set(0, 0.65, 0)
    const mast = cylinder(0.06, 2.4, CORAL, 8); mast.position.set(-0.2, 1.45, 0)
    root.add(hull, canopy, mast)
    root.position.set(x, y, z)
    this.actors.add(root)
    return { root, name: 'Bluewater Skiff', color, speed: 0, heading: 0, parked: true, boat: true }
  }

  private buildPedestrians(): void {
    for (let i = 0; i < 18; i++) {
      const root = new THREE.Group()
      const shirt = new THREE.MeshStandardMaterial({ color: ['#f4a261', '#65c5c0', '#e1c45a', '#d986b5'][i % 4], roughness: 0.92 })
      const torso = box(0.45, 0.85, 0.28, shirt); torso.position.y = 1.2
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({ color: '#b8755f', roughness: 1 })); head.position.y = 1.8
      root.add(torso, head)
      const radius = 24 + (i % 5) * 11
      const phase = i * 0.7
      root.position.set(Math.sin(phase) * radius, 0, 32 + Math.cos(phase) * radius)
      this.actors.add(root)
      this.pedestrians.push({ root, phase, radius, speed: 0.08 + (i % 4) * 0.018 })
    }
  }

  private buildMissionMarkers(): void {
    for (const mission of this.missions) {
      const group = new THREE.Group()
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 8, 28), new THREE.MeshStandardMaterial({ color: mission.accent, emissive: mission.accent, emissiveIntensity: 1.8, toneMapped: false }))
      ring.rotation.x = Math.PI / 2
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 8), new THREE.MeshStandardMaterial({ color: mission.accent, emissive: mission.accent, emissiveIntensity: 3, transparent: true, opacity: 0.55, toneMapped: false }))
      beam.position.y = 3
      group.add(ring, beam)
      group.position.copy(mission.target)
      this.city.add(group)
      this.markers.push(group)
    }
    const start = new THREE.Group()
    const startRing = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.16, 8, 28), new THREE.MeshStandardMaterial({ color: '#ffd35c', emissive: '#ff9d3c', emissiveIntensity: 2.2, toneMapped: false }))
    startRing.rotation.x = Math.PI / 2
    const startBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 7, 8), new THREE.MeshStandardMaterial({ color: '#ffd35c', emissive: '#ff9d3c', emissiveIntensity: 3, transparent: true, opacity: 0.62, toneMapped: false }))
    startBeam.position.y = 3.5
    start.add(startRing, startBeam)
    start.position.copy(this.missions[0].start)
    this.city.add(start)
    this.markers.push(start)
  }

  private async tryLoadHeroVehicle(): Promise<void> {
    try {
      const gltf = await new GLTFLoader().loadAsync('/assets/models/hero-coupe.glb')
      const model = gltf.scene
      model.scale.setScalar(2.25)
      model.position.set(35, 0.55, -42)
      model.traverse(obj => { obj.castShadow = true; obj.receiveShadow = true })
      const target = this.vehicles.find(v => v.name === 'Courier Coupe')
      if (!target) return
      target.root.visible = false
      this.actors.add(model)
    } catch {
      // Procedural vehicle remains as an intentional runtime fallback if generation is unavailable.
    }
  }

  start(): void {
    this.mode = 'playing'
    this.run.timeLeft = 420
    this.run.elapsed = 0
    this.run.phase = 'playing'
    this.missionIndex = 0
    this.missionActive = false
    this.missionProgress = 0
    this.money = 4200
    this.vehicle = undefined
    this.player.root.position.set(0, 0, 64)
    this.player.root.visible = true
    this.toast = 'Welcome to Coastline City'
    this.toastTimer = 3
    this.audio.startMusic()
  }

  pause(): void { if (this.mode === 'playing') this.mode = 'paused' }
  resume(): void { if (this.mode === 'paused') this.mode = 'playing' }
  toTitle(): void { this.mode = 'attract'; this.vehicle = undefined }

  step(dt: number): void {
    this.time += dt
    for (const marker of this.markers) marker.rotation.y += dt * 0.8
    for (const ped of this.pedestrians) {
      ped.phase += dt * ped.speed
      ped.root.position.x = Math.sin(ped.phase) * ped.radius
      ped.root.position.z = 32 + Math.cos(ped.phase) * ped.radius
      ped.root.rotation.y = -ped.phase + Math.PI / 2
    }
    for (const [i, plane] of this.planes.entries()) {
      plane.position.x -= dt * (4 + i * 1.6)
      plane.position.z += dt * (1.2 + i * 0.6)
      if (plane.position.x < -10) { plane.position.x = 155 + i * 18; plane.position.z = 100 + i * 18 }
    }
    for (const [i, light] of this.venueLights.entries()) light.intensity = 13 + Math.sin(this.time * 3.2 + i * Math.PI) * 5
    for (const v of this.vehicles) {
      if (v.parked || v.boat) continue
      v.root.position.x += Math.sin(v.heading) * v.speed * dt
      v.root.position.z += Math.cos(v.heading) * v.speed * dt
      if (v.root.position.x > 150) v.root.position.x = -150
      if (v.root.position.z > 145) v.root.position.z = -145
      v.root.rotation.y = v.heading
    }
    if (this.mode !== 'playing') return
    this.run.elapsed += dt
    this.run.timeLeft = Math.max(0, 420 - this.run.elapsed)
    this.flashTimer = Math.max(0, this.flashTimer - dt)
    this.toastTimer = Math.max(0, this.toastTimer - dt)
    this.shake = Math.max(0, this.shake - dt * 2.2)
    const interact = this.input.consume('interact')
    if (interact) this.interact()
    if (this.vehicle) this.drive(dt)
    else this.walk(dt)
    this.updateMission()
    if (this.run.timeLeft <= 0 && this.run.phase === 'playing') { this.run.phase = 'lost'; this.mode = 'ended'; this.toast = 'Run expired'; this.toastTimer = 3 }
  }

  private walk(dt: number): void {
    const move = this.input.move
    const len = Math.hypot(move.x, move.y)
    if (len < 0.01) return
    const dir = new THREE.Vector3(move.x, 0, -move.y).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw)
    this.player.root.position.addScaledVector(dir.normalize(), dt * (this.input.held('sprint') ? 10 : 6.4))
    this.player.root.position.x = THREE.MathUtils.clamp(this.player.root.position.x, -150, 150)
    this.player.root.position.z = THREE.MathUtils.clamp(this.player.root.position.z, -135, 135)
    this.player.root.rotation.y = Math.atan2(dir.x, dir.z)
    this.player.position.copy(this.player.root.position)
  }

  private drive(dt: number): void {
    if (!this.vehicle) return
    const throttle = this.input.move.y
    const steer = this.input.move.x
    this.vehicle.speed = THREE.MathUtils.damp(this.vehicle.speed, throttle * 28, 4.2, dt)
    this.vehicle.heading -= steer * dt * (1.25 + Math.abs(this.vehicle.speed) * 0.055)
    this.vehicle.root.position.x += Math.sin(this.vehicle.heading) * this.vehicle.speed * dt
    this.vehicle.root.position.z += Math.cos(this.vehicle.heading) * this.vehicle.speed * dt
    this.vehicle.root.position.x = THREE.MathUtils.clamp(this.vehicle.root.position.x, -150, 150)
    this.vehicle.root.position.z = THREE.MathUtils.clamp(this.vehicle.root.position.z, -135, 135)
    this.vehicle.root.rotation.y = this.vehicle.heading
    this.player.root.position.copy(this.vehicle.root.position)
    this.player.root.position.y = -0.2
    this.player.root.visible = false
    if (Math.abs(this.vehicle.speed) > 18) this.shake = Math.min(0.07, this.shake + dt * 0.15)
  }

  private interact(): void {
    const p = this.player.root.position
    if (this.vehicle) {
      if (this.vehicle.boat) this.toast = 'Disembarked at Pier Nine'
      else this.toast = `Exited ${this.vehicle.name}`
      this.vehicle.speed = 0
      this.vehicle = undefined
      this.player.root.visible = true
      this.player.root.position.y = 0
      this.toastTimer = 2
      return
    }
    let nearest: Vehicle | undefined
    let distance = 5.2
    for (const candidate of this.vehicles) {
      const d = candidate.root.position.distanceTo(p)
      if (d < distance) { distance = d; nearest = candidate }
    }
    if (nearest) {
      this.vehicle = nearest
      this.player.root.visible = false
      this.toast = nearest.boat ? 'Boarded Bluewater Skiff' : `Entered ${nearest.name}`
      this.toastTimer = 2
      this.audio.play('ui')
      return
    }
    const customs = new THREE.Vector3(80, 0, -90)
    if (p.distanceTo(customs) < 12) {
      this.money = Math.max(0, this.money - 250)
      this.flashTimer = 2
      this.toast = 'Coastline Customs • setup applied  -$250'
      this.toastTimer = 3
      this.audio.play('ui')
      return
    }
    const garage = new THREE.Vector3(7, 0, 91)
    if (p.distanceTo(garage) < 12) {
      this.toast = 'Random Garage discovered • new parts inside'
      this.toastTimer = 3
      this.audio.play('ui')
      return
    }
    const velvetTide = new THREE.Vector3(0, 0, -99)
    if (p.distanceTo(velvetTide) < 12) {
      this.toast = 'Velvet Tide • adult nightlife lounge discovered'
      this.toastTimer = 3
      this.audio.play('ui')
    }
  }

  private updateMission(): void {
    const mission = this.missions[this.missionIndex]
    const p = this.vehicle ? this.vehicle.root.position : this.player.root.position
    if (!this.missionActive) {
      if (p.distanceTo(mission.start) < 8) {
        this.missionActive = true
        this.missionProgress = 0
        this.toast = `Mission accepted • ${mission.name}`
        this.toastTimer = 3
        this.audio.play('ui')
      }
      return
    }
    const distance = p.distanceTo(mission.target)
    this.missionProgress = THREE.MathUtils.clamp(1 - distance / 110, 0, 1)
    if (distance < 8) {
      this.money += mission.reward
      this.toast = `${mission.name} complete  +$${mission.reward.toLocaleString()}`
      this.toastTimer = 4
      this.audio.play('win')
      this.missionIndex += 1
      this.missionActive = false
      this.missionProgress = 0
      if (this.missionIndex >= this.missions.length) {
        this.run.phase = 'won'
        this.mode = 'ended'
        this.toast = 'Coastline legend status unlocked'
      }
    }
  }

  render(_alpha: number, frameSeconds: number): void {
    const look = this.input.takeLook()
    if (this.mode === 'playing') {
      this.yaw -= look.x * 0.85
      this.pitch = THREE.MathUtils.clamp(this.pitch - look.y * 0.6, 0.12, 0.72)
    } else if (this.mode === 'attract') {
      this.yaw = this.time * 0.16 + Math.PI
      this.pitch = 0.3
    }
    const target = this.vehicle ? this.vehicle.root.position : this.player.root.position
    const distance = this.vehicle ? 12 : 9
    const height = this.vehicle ? 6.6 : 5.2
    const offset = new THREE.Vector3(Math.sin(this.yaw) * distance, height + Math.sin(this.pitch) * 3, Math.cos(this.yaw) * distance)
    const desired = target.clone().add(offset)
    if (this.mode === 'attract') {
      const center = new THREE.Vector3(0, 10, -5)
      const orbit = new THREE.Vector3(Math.sin(this.time * 0.07) * 118, 44, Math.cos(this.time * 0.07) * 118)
      this.camera.position.lerp(center.clone().add(orbit), 1 - Math.pow(0.001, frameSeconds))
      this.camera.lookAt(center)
    } else {
      if (this.shake > 0) desired.add(new THREE.Vector3((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake))
      this.camera.position.lerp(desired, 1 - Math.pow(0.0001, frameSeconds))
      this.camera.lookAt(target.clone().add(new THREE.Vector3(0, this.vehicle ? 1.6 : 1.9, 0)))
    }
    this.renderer.render(this.scene, this.camera)
  }

  get state(): GameState {
    const mission = this.missions[Math.min(this.missionIndex, this.missions.length - 1)]
    const p = this.vehicle ? this.vehicle.root.position : this.player.root.position
    const target = this.missionActive ? mission.target : mission.start
    const distance = p.distanceTo(target)
    const district = p.x < -45 && p.z < 10 ? 'Bluewater Marina' : p.x > 60 && p.z > 45 ? 'Coastline Airport' : p.x > 55 ? 'Foundry Row' : p.x < -15 && p.z < -30 ? 'Meridian Heights' : 'Sunset Boulevard'
    return { mission: this.missionActive ? mission.name : `Find ${mission.name}`, detail: this.missionActive ? mission.detail : `Head to the amber marker to start • $${mission.reward.toLocaleString()}`, objective: this.missionActive ? (distance < 10 ? 'Arrive at the marker' : 'Follow the route') : 'Mission start', objectiveDistance: distance, reward: mission.reward, money: this.money, speed: Math.round(Math.abs(this.vehicle?.speed ?? 0) * 3.6), vehicle: this.vehicle?.name ?? 'On foot', district, checkpoint: this.missionActive ? `${Math.round(this.missionProgress * 100)}% route` : 'Stand by', progress: this.missionActive ? this.missionProgress : 0 }
  }

  get toastMessage(): string { return this.toast }
  get toastVisible(): boolean { return this.toastTimer > 0 }
  get currentMission(): Mission { return this.missions[Math.min(this.missionIndex, this.missions.length - 1)] }
  get missionStarted(): boolean { return this.missionActive }
  get mapObjects(): Array<{ x: number; z: number; kind: string }> {
    const p = this.vehicle ? this.vehicle.root.position : this.player.root.position
    return [{ x: p.x, z: p.z, kind: 'player' }, { x: this.currentMission.target.x, z: this.currentMission.target.z, kind: this.missionActive ? 'target' : 'start' }, ...this.vehicles.filter(v => v.parked).slice(0, 5).map(v => ({ x: v.root.position.x, z: v.root.position.z, kind: 'car' }))]
  }
}
