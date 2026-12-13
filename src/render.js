const $ = (id) => document.getElementById(id)
const canvas = $('sky'),
  ctx = canvas.getContext('2d'),
  cam = new Camera()
let width,
  height,
  ratio,
  hover = null,
  focusPoint = null,
  highlight = '',
  visible = [],
  labels = [],
  pending = 0
const flight = { open: false, stops: [null, null], route: null }
const ruler = { open: false, stops: [], hops: [], id: null, color: '#5df5bd' }
const enabled = {
  allNames: false,
  grid: true,
  labels: true,
  main: true,
  minor: true,
  ref: false,
  stars: true,
}
for (const id in categories) enabled[id] = true
const typeColor = {
  1: '#c3e6ff',
  2: '#e9e9dc',
  3: '#88b4d4',
  4: '#89cde9',
  5: '#c8acfc',
  6: '#ffc586',
  7: '#f8d994',
  8: '#a2abb2',
  9: '#90cdd8',
  11: '#b89d8a',
  12: '#abddbc',
}
function resize() {
  width = innerWidth
  height = innerHeight
  $('query').placeholder = width <= 460 ? 'Поиск' :
    width <= 580 || (width > 780 && width <= 1260) ? 'Поиск по карте' : 'Поиск планеты или системы'
  ratio = Math.min(devicePixelRatio || 1, 2)
  canvas.width = width * ratio
  canvas.height = height * ratio
  cam.update(width, height)
  draw()
}
function draw() {
  if (!pending) pending = requestAnimationFrame(render)
}
// Compositing the extruded star field over a projective image plane avoids
// seams at the edges of tiles and keeps the reference aligned at every tilt.
const backdrop = $('backdrop')
for (const img of [disc, reference]) {
  img.alt = ''
  img.draggable = false
  backdrop.append(img)
}
function projectPlane(img, left, top, w, h, opacity) {
  img.style.width = w + 'px'
  img.style.height = h + 'px'
  img.style.opacity = opacity
  img.style.transform = 'matrix3d(' + cam.planeMatrix(left, top).join(',') + ')'
}
function background() {
  ctx.clearRect(0, 0, width, height)
  disc.hidden = !enabled.stars || enabled.ref
  reference.hidden = !enabled.ref
  if (enabled.ref) projectPlane(reference, 0, H, W, H, 1)
  if (!disc.hidden) {
    projectPlane(disc, -743, 2740, 2920, 2920, clamp(1.05 / Math.sqrt(cam.zoom), 0.18, 1))
    ctx.fillStyle = '#cde6ff'
    for (const [a, b, z, alpha, size] of stars) {
      if (cam.l * (cam.t * (a - cam.x) + cam.c * (cam.y - b)) + z * cam.k >= cam.distance) continue
      const [u, v] = cam.screen(a, b, z)
      if (u < 0 || u > width || v < 0 || v > height) continue
      ctx.globalAlpha = 0.13 + 0.75 * alpha
      const r = 0.55 + size * 1.35
      ctx.fillRect(u, v, r, r)
    }
    ctx.globalAlpha = 1
  }
}
function gridLines() {
  const { left, top, dx, dy } = grid
  ctx.save()
  ctx.font = '11px ui-monospace, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const sub = cam.zoom > 9 ? 10 : cam.zoom > 2.8 ? 4 : 1
  const topGap = width < 781 ? 126 : 106
  function line(a, b, text, axisA, axisB, isRow) {
    const [x, y] = a
    ctx.lineWidth = text ? 0.9 : 0.58
    ctx.strokeStyle = text ? '#82bbdf42' : '#6d9fc62e'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(...b)
    ctx.stroke()
    if (!text) return
    const [xx, yy] = axisA,
      u = axisB[0] - xx,
      v = axisB[1] - yy
    // Clip each cell's centreline against the visible map, then label its
    // leading end. This also handles a rotated plane and inverted headings.
    let q = 0,
      end = 1
    for (const [origin, delta, low, high] of [
      [xx, u, 24, width - 24],
      [yy, v, topGap, height - 44],
    ]) {
      if (Math.abs(delta) < 1e-8) {
        if (origin < low || origin > high) return
        continue
      }
      const a = (low - origin) / delta,
        b = (high - origin) / delta
      q = Math.max(q, Math.min(a, b))
      end = Math.min(end, Math.max(a, b))
    }
    if (q > end) return
    const length = Math.hypot(u, v) || 1
    const l = xx + u * (q - 11 / length),
      m = yy + v * (q - 11 / length)
    if (
      l < 6 ||
      l > width - 6 ||
      m < topGap - 17 ||
      m > height - 36 ||
      (l < 215 && m > height - 240 && !$('keys').hidden)
    )
      return
    ctx.fillStyle = '#91b6d6c9'
    ctx.fillText(text, l, m)
  }
  for (let i = 0; i <= 16 * sub; i++) {
    const x = left + (dx * i) / sub
    line(
      cam.screen(x, H - top),
      cam.screen(x, H - top - dy * 21),
      i % sub === 0 && i < 16 * sub ? letter(i / sub) : '',
      cam.screen(x + dx / 2, H - top),
      cam.screen(x + dx / 2, H - top - dy * 21),
    )
  }
  for (let j = 0; j <= 21 * sub; j++) {
    const y = H - top - (dy * j) / sub
    line(
      cam.screen(left, y),
      cam.screen(left + dx * 16, y),
      j % sub === 0 && j < 21 * sub ? String(1 + j / sub) : '',
      cam.screen(left, y - dy / 2),
      cam.screen(left + dx * 16, y - dy / 2),
      true,
    )
  }
  ctx.fillStyle = '#acd7ef66'
  for (let i = 0; i <= 16; i++)
    for (let j = 0; j <= 21; j++) {
      const [x, y] = cam.screen(left + i * dx, H - top - j * dy)
      ctx.fillRect(x - 1, y - 1, 2, 2)
    }
  ctx.restore()
}
function drawRoutes() {
  const selected = hover?.cat === 7 ? hover.name : highlight
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  // The highlighted lane is drawn last, including on shared segments.
  const activeIndex = selected ? paths.findIndex((p) => p.name === selected) : -1
  for (let i = paths.length - 1; i >= -1; i--) {
    if (i === activeIndex || (i === -1 && activeIndex < 0)) continue
    const { color, vertices } = paths[i === -1 ? activeIndex : i],
      active = i === -1
    if (!active && !(color ? enabled.main : enabled.minor)) continue
    const size = clamp(cam.zoom ** 0.23, 0.7, 2.4)
    ctx.globalAlpha = (selected || flight.route || (ruler.open && ruler.hops.length)) && !active ? 0.24 : enabled.ref && !active ? 0.6 : 1
    ctx.beginPath()
    for (const [x, y] of vertices) ctx.lineTo(...cam.screen(x, y))
    const tone = color || (active ? '#fff5b4' : '#80cfff')
    const weight = (active ? 3 : color ? 1.95 : 0.98) * size
    ctx.lineWidth = weight * 4
    ctx.strokeStyle = tone + '15'
    ctx.stroke()
    ctx.lineWidth = weight * 2
    ctx.strokeStyle = tone + '35'
    ctx.stroke()
    ctx.lineWidth = weight
    ctx.strokeStyle = tone + (color || active ? 'ff' : 'ac')
    ctx.stroke()
    if (active) {
      ctx.lineWidth = 1
      ctx.strokeStyle = 'white'
      ctx.stroke()
    }
  }
  ctx.restore()
}
function glow(x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}
function circle(x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
}
function drawFlight() {
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const { name, vertices } of flight.route.legs) {
    ctx.beginPath()
    for (const { x, y } of vertices) ctx.lineTo(...cam.screen(x, y))
    ctx.setLineDash([])
    ctx.lineWidth = 7
    ctx.strokeStyle = '#010919d9'
    ctx.stroke()
    if (name === null) ctx.setLineDash([6, 8])
    ctx.lineWidth = 3.5
    ctx.strokeStyle = name === null ? '#ffcf80' : '#64f3ff'
    ctx.shadowColor = ctx.strokeStyle
    ctx.shadowBlur = 9
    ctx.stroke()
    ctx.shadowBlur = 0
  }
  for (const leg of flight.route.legs.slice(1)) {
    const { x, y } = leg.vertices[0]
    circle(...cam.screen(x, y), 4)
    ctx.fillStyle = '#06101e'
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.setLineDash([])
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.restore()
}
function drawRuler() {
  const { color, hops } = ruler
  const rgb = parseInt(color.slice(1), 16)
  const light = (rgb >> 16) * 0.299 + ((rgb >> 8) & 255) * 0.587 + (rgb & 255) * 0.114
  const outline = light < 95 ? '#def3ff' : '#030c19'
  const arrows = []
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const hop of hops) {
    const projected = []
    for (const { name, vertices } of hop.legs) {
      ctx.beginPath()
      for (const p of vertices) {
        const xy = cam.screen(p.x, p.y)
        ctx.lineTo(...xy)
        projected.push(xy)
      }
      ctx.setLineDash(name === null ? [6, 8] : [])
      ctx.lineWidth = 6.5
      ctx.strokeStyle = outline
      ctx.stroke()
      ctx.lineWidth = 3.5
      ctx.strokeStyle = color
      ctx.stroke()
    }
    for (const arrow of rulerArrows(projected, width, height)) arrows.push(arrow)
  }
  ctx.setLineDash([])
  ctx.strokeStyle = outline
  ctx.lineWidth = 2
  ctx.fillStyle = color
  for (const [x, y, angle] of arrows) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(9, 0)
    ctx.lineTo(-7, -7)
    ctx.lineTo(-4, 0)
    ctx.lineTo(-7, 7)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
  drawStops(ruler.stops, light < 95 ? '#def3ff' : color)
}
function drawStops(stops, lineColor) {
  ctx.save()
  ctx.font = 'bold 13px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const badges = new Map()
  if (lineColor) {
    for (const [i, p] of stops.entries())
      badges.set(p, badges.has(p) ? badges.get(p) + '/' + (i + 1) : String(i + 1))
  }
  for (const [i, p] of stops.entries()) {
    if (!p || (lineColor && !badges.has(p))) continue
    const label = lineColor ? badges.get(p) : i ? 'Б' : 'А'
    badges.delete(p)
    const [x, y] = cam.screen(p.x, p.y)
    if (x < -15 || x > width + 15 || y < -40 || y > height + 40) continue
    const color = lineColor || (i ? '#ffcf80' : '#64f3ff')
    circle(x, y, 13)
    ctx.fillStyle = '#051324'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.stroke()
    ctx.fillText(label, x, y, 21)
    const cx = clamp(x, ctx.measureText(p.name).width / 2 + 5, width - ctx.measureText(p.name).width / 2 - 5)
    ctx.lineWidth = 5
    ctx.strokeStyle = '#020814'
    ctx.strokeText(p.name, cx, y + 26)
    ctx.fillText(p.name, cx, y + 26)
  }
  ctx.restore()
}
function markers() {
  visible = []
  labels = []
  const z = cam.zoom,
    mobile = width < 781
  const pinned = hover || focusPoint
  for (const p of points) {
    if (!enabled[p.cat]) continue
    const [x, y] = cam.screen(p.x, p.y)
    if (x < -130 || x > width + 130 || y < -100 || y > height + 100) continue
    const body = p.cat === 1 || p.cat === 2,
      major = p.priority < featured.length
    let radius = body
      ? major
        ? (p.priority < 8 ? 10 : 7.6) * clamp(z ** 0.55, 0.44, 6)
        : clamp((1.8 + (p.id % 3) * 0.38) * z ** 0.77, 1.3, 36)
      : clamp((p.cat === 7 ? 3 : 1.55) * z ** 0.45, 1.1, 7)
    // Keep the less prominent member of a close pair small until it separates.
    if (major) {
      for (const v of visible) {
        if (v.p.priority >= featured.length) break
        if (!v.major) continue
        const dist = Math.hypot(x - v.x, y - v.y)
        radius = Math.min(radius, Math.max(1.7, dist - v.r - 3))
        if (y > v.y && y - v.y < v.r + radius + 26 && Math.abs(x - v.x) < v.p.name.length * 3.9 + radius)
          radius = Math.min(radius, 2.4)
      }
    }
    const depth = clamp(1 + ((y - cam.cy) * cam.l) / (cam.k * cam.s * cam.distance), 0.75, 1.3)
    const r = (p === pinned ? Math.max(8, radius * 1.26) : radius) * depth
    visible.push({ p, x, y, r, major: major && r >= 3, body })
  }
  if (pinned) visible.sort((a, b) => (b.p === pinned) - (a.p === pinned))
  for (let i = visible.length - 1; i >= 0; i--) {
    const { p, x, y, r, body, major } = visible[i],
      on = p === pinned
    const color = typeColor[p.cat]
    if (on) {
      glow(x, y, r * 2.7, '#ffcb7180')
      ctx.strokeStyle = '#ffda91'
      ctx.lineWidth = 1.6
      for (let j = 0; j < 4; j++) {
        ctx.beginPath()
        ctx.arc(x, y, r + 6, (j * tau) / 4 + 0.22, ((j + 1) * tau) / 4 - 0.22)
        ctx.stroke()
      }
    }
    if (body && r >= 3.3) {
      glow(x, y, r * 2.35, '#83c8ff6a')
      circle(x, y, r + 0.25)
      ctx.fillStyle = '#09101a'
      ctx.fill()
      ctx.drawImage(sphere(p, r > 28 || (on && r > 18)), x - r, y - r, 2 * r, 2 * r)
      ctx.lineWidth = major || on ? 1 : 0.6
      ctx.strokeStyle = '#c4e7ffa8'
      ctx.stroke()
    } else if (p.cat === 7) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = '#0a1525'
      ctx.fillRect(-r, -r, r * 2, r * 2)
      ctx.strokeStyle = color
      ctx.lineWidth = 1.25
      ctx.strokeRect(-r, -r, r * 2, r * 2)
      ctx.restore()
    } else {
      if (body || on) glow(x, y, r * 3, color + '52')
      circle(x, y, r)
      ctx.fillStyle = color + (body || on ? 'ff' : 'ce')
      ctx.fill()
    }
  }
  // Never move markers for decluttering. Suppress only colliding text.
  const blocked = []
  const stops = ruler.open ? ruler.stops : flight.open ? flight.stops : null
  if (stops) {
    for (const p of stops) {
      if (!p) continue
      const [x, y] = cam.screen(p.x, p.y)
      const half = p.name.length * 4 + 8
      blocked.push([x - half, x + half, y - 15, y + 36])
    }
  }
  for (const { p, x, y, r, major } of visible) {
    if (stops?.includes(p)) continue
    const on = p === pinned
    const forceName = enabled.allNames && p.cat === 1
    if (
      !on &&
      !forceName &&
      (!enabled.labels ||
        enabled.ref ||
        (z < 0.65 && !major) ||
        (z < 1.6 && p.cat !== 1 && !major) ||
        (z < 0.94 && p.priority > 12) ||
        (!major && p.priority < featured.length))
    )
      continue
    const fs = on ? 16 : major ? (mobile ? 12 : 14) : z >= 2 ? 13 : 11.5
    const base = y + r + (on ? 10 : major ? 5 : 4)
    ctx.font =
      (on || major ? '600 ' : '500 ') +
      fs +
      'px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif'
    const half = ctx.measureText(p.name).width * 0.5 + 4,
      a = x - half,
      b = x + half,
      t = base - 2,
      d = base + fs + 3
    const gap = major ? 4 : clamp(40 / z, 3, 48)
    if (
      !on &&
      !forceName &&
      (a < 3 ||
        b > width - 3 ||
        t < (mobile ? 132 : 104) ||
        d > height - 36 ||
        (x > width - 85 && Math.abs(y - height / 2) < 151) ||
        (x < 215 && base > height - 235 && !$('keys').hidden) ||
        blocked.some(
          (box) => box[0] < b + gap && box[1] > a - gap && box[2] < d + gap * 0.5 && box[3] > t - gap * 0.5,
        ) ||
        visible.some(
          (v) =>
            v.p !== p &&
            (v.major || v.r > 4) &&
            v.x + v.r > a &&
            v.x - v.r < b &&
            v.y + v.r > t &&
            v.y - v.r < d,
        ))
    )
      continue
    ctx.textBaseline = 'top'
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = '#020814ed'
    ctx.strokeText(p.name, x, base)
    ctx.fillStyle = on ? '#ffe2a3' : major ? '#ffffff' : '#c6daef'
    ctx.fillText(p.name, x, base)
    labels.push({ p, a, b, t, d })
    blocked.push([a, b, t, d])
  }
}
function hit(x, y, touch = false) {
  const picking = flight.open || ruler.open
  let best = null,
    dist = Infinity
  for (const v of visible) {
    if (picking && v.p.cat !== 1 && v.p.cat !== 2) continue
    const r = Math.hypot(v.x - x, v.y - y)
    if (r < Math.max(touch ? 13 : 6, v.r + 3) && r - v.r * 0.25 < dist) {
      best = v
      dist = r - v.r * 0.25
    }
  }
  const label = labels.find((b) =>
    (!picking || b.p.cat === 1 || b.p.cat === 2) && x >= b.a && x <= b.b && y >= b.t && y <= b.d)
  // A small dot behind a visible label should not steal clicks on its text.
  if (label && (label.p === hover || !best || dist > 3 || (!enabled.allNames && best.r <= 4)))
    return label.p
  return best?.p || null
}
function render() {
  pending = 0
  cam.update(width, height)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  background()
  if (enabled.grid) gridLines()
  drawRoutes()
  ctx.globalAlpha = flight.route || (ruler.open && ruler.hops.length) ? 0.55 : 1
  markers()
  ctx.globalAlpha = 1
  if (flight.route) drawFlight()
  if (flight.open) drawStops(flight.stops)
  if (ruler.open) drawRuler()
  $('scale').textContent = Math.round(cam.zoom * 100) + '%'
  $('needle').setAttribute('transform', 'rotate(' + (cam.angle * 360) / tau + ' 40 40)')
  $('flat').classList.toggle('active', cam.tilt === 0)
  $('space').classList.toggle('active', cam.tilt !== 0)
  $('flat').setAttribute('aria-pressed', cam.tilt === 0)
  $('space').setAttribute('aria-pressed', cam.tilt !== 0)
  $('minus').disabled = cam.zoom <= 0.3
  $('plus').disabled = cam.zoom >= 72
  $('coord').textContent =
    cam.x < 0 || cam.y < 0 || cam.x > W || cam.y > H ? 'За границей карты' : 'Квадрат ' + cellAt(cam.x, cam.y)
}
