const icons = {
  picture: 'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 5M11 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  ruler: 'M2 16 16 2l6 6L8 22zM6 12l3 3m0-6 2 2m1-5 3 3',
  undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  copy: 'M8 8h13v13H8zM15 5V3H3v12h2',
  route: 'M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M16 18a3 3 0 1 1 6 0 3 3 0 1 1-6 0M8 6h10a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h10',
  swap: 'M6 20V4m-4 4 4-4 4 4M18 4v16m-4-4 4 4 4-4',
  reset: 'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14M12 17h.01',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18L18 6',
  full: 'M9 3H3v6M15 3h6v6M3 15v6h6M21 15v6h-6',
  fit: 'M3 3l6 6H4M9 9V4M21 3l-6 6h5M15 9V4M3 21l6-6H4M9 15v5M21 21l-6-6h5M15 15v5',
  target:
    'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M12 1v4M12 19v4M1 12h4M19 12h4',
  up: 'M6 15l6-6 6 6',
  mouse: 'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4',
  orbit: 'M9 7H4V2M4 7a10 10 0 1 1-1 8M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  hand: 'M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3M9 19l3 3 3-3M19 9l3 3-3 3',
}
for (const el of document.querySelectorAll('[data-icon]')) {
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    icons[el.dataset.icon] +
    '"/></svg>'
}
for (const el of document.querySelectorAll('button[title]')) el.setAttribute('aria-label', el.title)
$('counts').textContent =
  points.length +
  ' метки, из них ' +
  points.filter((p) => p.cat === 1).length +
  ' планетных. Две метки Atollon ведут к одной статье. На карте отмечено ' +
  Object.keys(lanes.routes).length +
  ' именованных гиперпутей.'
const input = $('query'),
  results = $('results'),
  settings = $('settings'),
  tip = $('tip')
let moveId = 0,
  hoverArea = null
function stop() {
  cancelAnimationFrame(moveId)
  moveId = 0
}
function showResidents(entries) {
  const list = $('residentList')
  list.replaceChildren()
  $('residents').hidden = !entries?.length
  $('residentCount').textContent = entries?.length || ''
  for (const { name, description, databank, subject, wiki } of entries || []) {
    const row = document.createElement('li')
    const text = document.createElement('div')
    const link = document.createElement('a')
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = name
    link.href = databank ? 'https://www.starwars.com/databank/' + databank : article(wiki)
    link.title = databank ? 'Star Wars Databank · ' + (subject || name) : 'Вукипедия · ' + wiki.replaceAll('_', ' ')
    text.append(link)
    if (databank) {
      const photo = document.createElement('img')
      photo.src = portraits[databank]
      photo.alt = subject || name
      row.append(photo)
      if (subject) {
        const caption = document.createElement('span')
        caption.lang = 'en'
        caption.textContent = subject
        text.append(caption)
      }
    }
    const summary = document.createElement('p')
    summary.textContent = description
    text.append(summary)
    row.append(text)
    list.append(row)
  }
}
function updateMore() {
  const panel = $('details')
  $('moreDetails').hidden = panel.scrollHeight - panel.clientHeight - panel.scrollTop < 2
}
$('details').onscroll = updateMore
$('moreDetails').onclick = () => {
  const panel = $('details')
  panel.scrollBy({ top: panel.clientHeight * 0.8, behavior: 'instant' })
  panel.focus({ preventScroll: true })
}
function positionTip(x, y) {
  const w = tip.offsetWidth, h = tip.offsetHeight
  const left = x + w + 26 > width - 12 ? x - w - 26 : x + 26
  tip.style.left = clamp(left, 6, width - w - 6) + 'px'
  tip.style.top = clamp(y - h * 0.52, 12, height - h - 12) + 'px'
}
let held = false
function pointAt(p, x, y, pin = false) {
  if (p === hover && held === pin) return
  if (!pin && hoverArea && x >= hoverArea.a && x <= hoverArea.b && y >= hoverArea.t && y <= hoverArea.d)
    return
  hoverArea = p ? labels.find((b) => b.p === p) : null
  if (held || pin) setNotePlanet(pin && p?.cat === 1 ? p : null, x, y)
  hover = p
  held = pin
  tip.hidden = !p
  $('details').tabIndex = held ? 0 : -1
  if (!held) $('residents').hidden = true
  tip.classList.toggle('held', held)
  tip.setAttribute('role', held ? 'dialog' : 'tooltip')
  canvas.style.cursor = p && !held ? 'pointer' : 'grab'
  if (p) {
    $('name').textContent = p.name
    $('type').textContent = kinds[p.cat]
    $('cell').textContent = p.cell
    $('description').textContent = p.description
    $('article').href = p.link
    $('tipHint').textContent = ruler.open ? 'Добавить остановку' : flight.open ? 'Нажмите для выбора точки' :
      p.cat === 1 || p.cat === 2 ? 'Нажмите для подробностей' : 'Открыть в Вукипедии ↗'
    if (held) showResidents(p.cat === 1 || p.cat === 2 ? inhabitants[p.name] : null)
    $('details').scrollTop = 0
    positionTip(x, y)
    if (held) {
      updateMore()
      tip.focus({ preventScroll: true })
    }
  }
  draw()
}
function closeTip() {
  pointAt(null)
  canvas.focus({ preventScroll: true })
}
$('closeTip').onclick = closeTip
function activatePoint(p, x, y) {
  if (ruler.open) addRulerStop(p)
  else if (flight.open) pickStop(p)
  else if (p.cat === 1 || p.cat === 2) pointAt(p, x, y, true)
  else window.open(p.link, '_blank', 'noopener,noreferrer')
}
function fly(dest) {
  stop()
  pointAt(null)
  const start = performance.now(),
    from = { ...cam },
    duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 560
  function frame(now) {
    const u = duration ? clamp((now - start) / duration, 0, 1) : 1,
      e = u * u * (3 - 2 * u)
    for (const key in dest) cam[key] = u === 1 ? dest[key] : from[key] + (dest[key] - from[key]) * e
    cam.update(width, height)
    draw()
    moveId = u < 1 ? requestAnimationFrame(frame) : 0
  }
  moveId = requestAnimationFrame(frame)
}
function zoomBy(factor, x = cam.cx, y = cam.cy) {
  stop()
  pointAt(null)
  const pos = cam.world(x, y)
  cam.zoom = clamp(cam.zoom * factor, 0.3, 72)
  cam.update(width, height)
  cam.anchor(pos, x, y)
  draw()
}
const filters = {}
function addToggle(group, id, title, count) {
  const label = document.createElement('label'),
    box = document.createElement('input')
  filters[id] = box
  box.type = 'checkbox'
  box.checked = enabled[id]
  label.append(box, title)
  if (count) {
    const span = document.createElement('span')
    span.textContent = count
    label.append(span)
  }
  box.onchange = () => {
    enabled[id] = box.checked
    if (id === 'allNames' && box.checked) enabled.labels = filters.labels.checked = true
    if (id === 'labels' && !box.checked) enabled.allNames = filters.allNames.checked = false
    if (!box.checked && focusPoint?.cat === +id) focusPoint = null
    if (id === 'ref' && box.checked) {
      fly({ tilt: 0, angle: 0 })
      focusPoint = null
    }
    if (id === 'minor' || id === 'main') selectRoute('')
    draw()
  }
  $(group).append(label)
}
for (const [id, title] of Object.entries({
  labels: 'Названия',
  grid: 'Координатная сетка',
  main: 'Главные гиперпути',
  minor: 'Остальные пути',
  stars: 'Звёздный фон',
  ref: 'Оригинал Вукипедии',
  allNames: 'Все названия планет',
}))
  addToggle('switches', id, title)
for (const id in categories)
  addToggle('categories', id, categories[id], points.filter((p) => p.cat == id).length)
function selectRoute(name) {
  highlight = name
  for (const el of $('keys').children) el.setAttribute('aria-pressed', el.textContent === name)
  draw()
}
for (const { color, name } of paths.slice(0, 5)) {
  const b = document.createElement('button'),
    line = document.createElement('i')
  line.style.setProperty('--color', color)
  b.append(line, name)
  b.setAttribute('aria-pressed', 'false')
  b.onclick = () => selectRoute(highlight === name ? '' : name)
  $('keys').append(b)
}
function collapse(value) {
  $('keys').hidden = value
  $('collapse').setAttribute('aria-expanded', !value)
  draw()
}
$('collapse').onclick = () => collapse(!$('keys').hidden)
collapse(innerWidth < 781 || innerHeight < 600)
function showSettings(show) {
  settings.hidden = !show
  $('layers').setAttribute('aria-expanded', show)
}
$('layers').onclick = () => showSettings(settings.hidden)
$('help').onclick = () => $('info').showModal()
$('dismiss').onclick = () => $('info').close()
$('flat').onclick = () => fly({ tilt: 0, angle: 0 })
$('space').onclick = () => fly({ tilt: homeView.tilt })
$('compass').onclick = () => fly({ angle: 0 })
$('plus').onclick = () => zoomBy(1.45)
$('minus').onclick = () => zoomBy(1 / 1.45)
$('home').onclick = () => {
  focusPoint = null
  selectRoute('')
  fly(homeView)
}
$('fit').onclick = () => {
  focusPoint = null
  const zoom = clamp(Math.min((width - 48) / W, (height - 190) / H) / cam.base, 0.3, 72)
  fly({ x: W / 2, y: H / 2 - 18 / (cam.base * zoom), angle: 0, tilt: 0, zoom })
}
if (!document.fullscreenEnabled) $('full').hidden = true
$('full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
document.onfullscreenchange = () => {
  $('full').title = document.fullscreenElement ? 'Выйти из полноэкранного режима' : 'На весь экран'
}
let choice = 0
function searchPoints(q, items = points) {
  const cell = q.match(/^([e-v])[ -]?(\d{1,2})$/i)
  const hits = items.filter((p) =>
    cell ? p.cell === cell[1].toUpperCase() + '-' + Number(cell[2]) : p.search.includes(q),
  )
  hits.sort((a, b) => a.search.indexOf(q) - b.search.indexOf(q))
  return hits
}
function search() {
  results.replaceChildren()
  choice = 0
  const q = input.value.trim().toLowerCase()
  results.hidden = !q
  $('clear').hidden = !input.value
  document.querySelector('.field kbd').hidden = !!input.value
  if (!q) return
  results.scrollTop = 0
  const hits = searchPoints(q, ruler.open ? destinations : points)
  if (!hits.length) {
    const el = document.createElement('p')
    el.textContent = 'Объекты не найдены'
    results.append(el)
  }
  for (const p of hits) {
    const b = document.createElement('button'),
      cell = document.createElement('span')
    cell.textContent = p.cell
    b.append(p.name, cell)
    b.title = kinds[p.cat]
    b.className = results.childElementCount ? '' : 'selected'
    b.onclick = () => {
      if ((flight.open || ruler.open) && destinations.includes(p)) {
        input.value = ''
        search()
        input.blur()
        if (ruler.open) addRulerStop(p, true)
        else pickStop(p)
        return
      }
      focusPoint = p
      enabled[p.cat] = filters[p.cat].checked = true
      selectRoute(p.cat === 7 ? p.name : '')
      input.value = ''
      search()
      canvas.focus()
      fly({
        x: p.x,
        y: p.y,
        zoom: p.cat === 7 ? 1.7 : Math.max(width < 781 ? 8 : 5.5, Math.min(cam.zoom, 18)),
      })
    }
    results.append(b)
  }
}
input.oninput = search
input.onfocus = search
input.onkeydown = (e) => {
  const buttons = results.querySelectorAll('button')
  if (e.key === 'Escape') {
    input.value = ''
    search()
    input.blur()
    e.stopPropagation()
  } else if (e.key === 'Enter') buttons[choice]?.click()
  else if (buttons.length && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault()
    buttons[choice].className = ''
    choice = (choice + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    buttons[choice].className = 'selected'
    buttons[choice].scrollIntoView({ block: 'nearest' })
  }
}
$('clear').onclick = () => {
  input.value = ''
  search()
  input.focus()
}
document.addEventListener('pointerdown', (e) => {
  if (held && !tip.contains(e.target)) pointAt(null)
  if (!$('finder').contains(e.target)) results.hidden = true
  if (!settings.contains(e.target) && !$('layers').contains(e.target)) showSettings(false)
})
const fingers = new Map()
let drag = null,
  pressTimer = 0
function gesture() {
  const [[x, y], other] = fingers.values()
  if (!other) return { x, y }
  const [a, b] = other
  return {
    x: (x + a) / 2,
    y: (y + b) / 2,
    distance: Math.max(1, Math.hypot(a - x, b - y)),
    angle: Math.atan2(b - y, a - x),
  }
}
function startGesture(rotate, moved) {
  const g = gesture()
  drag = { ...g, rotate, moved, start: { ...cam }, anchor: cam.world(g.x, g.y) }
}
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onpointerdown = (e) => {
  if (e.button !== 0 && e.button !== 2) return
  const touch = e.pointerType === 'touch'
  const target = !touch && !held && hover ? hover : hit(e.clientX, e.clientY, touch)
  stop()
  pointAt(null)
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  startGesture(e.button === 2 || e.shiftKey, fingers.size > 1)
  drag.target = target
  canvas.style.cursor = 'grabbing'
  clearTimeout(pressTimer)
  if (e.pointerType === 'touch' && target && fingers.size === 1) {
    pressTimer = setTimeout(() => {
      if (!drag || drag.moved) return
      drag.held = true
      pointAt(target, drag.x, drag.y, true)
    }, 490)
  }
}
canvas.onpointermove = (e) => {
  const x = e.clientX,
    y = e.clientY
  if (!drag) {
    if (!held && e.pointerType !== 'touch' && !moveId) pointAt(hit(x, y), x, y)
    return
  }
  if (!fingers.has(e.pointerId)) return
  fingers.set(e.pointerId, [x, y])
  const g = gesture(),
    dx = g.x - drag.x,
    dy = g.y - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 4) return
  clearTimeout(pressTimer)
  if (drag.held) pointAt(null)
  drag.moved = true
  const start = drag.start
  if (g.distance) {
    cam.zoom = clamp((start.zoom * g.distance) / drag.distance, 0.3, 72)
    if (start.tilt) {
      cam.angle = start.angle + g.angle - drag.angle
      cam.tilt = clamp(start.tilt + dy * 0.004, 0.08, 1.36)
    }
  } else if (drag.rotate) {
    cam.angle = start.angle + dx * 0.006
    cam.tilt = clamp((start.tilt || 0.15) + dy * 0.005, 0.04, 1.36)
  }
  cam.update(width, height)
  if (!drag.rotate) cam.anchor(drag.anchor, g.x, g.y)
  draw()
}
function release(e) {
  if (!fingers.delete(e.pointerId)) return
  clearTimeout(pressTimer)
  if (fingers.size) {
    startGesture(false, true)
    return
  }
  const click =
      e.type === 'pointerup' &&
      !drag.held &&
      !drag.moved &&
      !drag.rotate &&
      Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6,
    target = drag.target
  drag = null
  canvas.style.cursor = 'grab'
  if (click) {
    if (target) activatePoint(target, e.clientX, e.clientY)
    else {
      focusPoint = null
      selectRoute('')
    }
  }
}
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release
canvas.onpointerleave = () => {
  if (!drag && !held) pointAt(null)
}
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > 0)) {
      stop()
      pointAt(null)
      const dx = e.deltaX || (e.shiftKey ? e.deltaY : 0),
        dy = e.deltaX ? e.deltaY : 0
      cam.anchor(cam.world(cam.cx + dx, cam.cy + dy), cam.cx, cam.cy)
      draw()
    } else {
      const rate = e.deltaMode ? 0.04 : e.ctrlKey ? 0.009 : 0.002
      zoomBy(Math.exp(clamp(-e.deltaY * rate, -0.6, 0.6)), e.clientX, e.clientY)
    }
  },
  { passive: false },
)
document.addEventListener('keydown', (e) => {
  if ($('info').open || e.target.tagName === 'INPUT' || e.altKey || e.ctrlKey || e.metaKey) return
  if (held && e.key === 'Escape') return closeTip()
  if (held && tip.contains(e.target) && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
  if (e.key === '/') {
    pointAt(null)
    e.preventDefault()
    if (flight.open) fields[editing].focus()
    else input.focus()
  }
  if (e.key === 'Escape') {
    if (ruler.open && settings.hidden) setRuler(false)
    if (flight.open && settings.hidden) setPlanner(false)
    results.hidden = true
    showSettings(false)
    selectRoute('')
    focusPoint = null
    pointAt(null)
  }
  if (e.key === 'Enter' && focusPoint && e.target === canvas) {
    e.preventDefault()
    stop()
    activatePoint(focusPoint, ...cam.screen(focusPoint.x, focusPoint.y))
  }
  if (e.key === '0') $('home').click()
  if (e.key.toLowerCase() === 'f') $('fit').click()
  if (e.key === '+' || e.key === '=') zoomBy(1.4)
  if (e.key === '-') zoomBy(1 / 1.4)
  const dir = { ArrowUp: [0, -90], ArrowDown: [0, 90], ArrowRight: [90, 0], ArrowLeft: [-90, 0] }[e.key]
  if (dir) {
    stop()
    pointAt(null)
    e.preventDefault()
    cam.anchor(cam.world(cam.cx + dir[0], cam.cy + dir[1]), cam.cx, cam.cy)
    draw()
  }
})
disc.onload = reference.onload = draw
window.addEventListener('resize', () => {
  if (!$('noteDialog').open) pointAt(null)
  resize()
  if ($('noteDialog').open) positionTip(notePlanet.x, notePlanet.y)
})
resize()
