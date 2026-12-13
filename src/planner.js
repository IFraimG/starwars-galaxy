const planner = $('planner'), matches = $('matches')
const fields = [$('departure'), $('arrival')]
const destinations = points.filter((p) => p.cat === 1 || p.cat === 2)
const formatPc = (value) => Math.round(value).toLocaleString('ru-RU') + ' пк'
let editing = 0, matchIndex = 0

function setPlanner(open) {
  if (open && ruler.open) setRuler(false)
  flight.open = open
  planner.hidden = !open
  document.body.classList.toggle('planning', open)
  $('plan').setAttribute('aria-expanded', open)
  matches.hidden = true
  pointAt(null)
  if (open) {
    if (!flight.stops[0] && destinations.includes(focusPoint)) flight.stops[0] = focusPoint
    focusPoint = null
    selectRoute('')
    editing = flight.stops[0] ? 1 : 0
    updatePlan()
  } else {
    flight.route = null
    canvas.focus()
    draw()
  }
}
$('plan').onclick = () => setPlanner(!flight.open)
$('endPlan').onclick = () => setPlanner(false)
$('resetPlan').onclick = () => {
  flight.stops = [null, null]
  editing = 0
  updatePlan()
}
$('sample').onclick = () => {
  flight.stops = ['Coruscant', 'Tatooine'].map((name) => destinations.find((p) => p.name === name))
  editing = 1
  updatePlan()
}
$('swap').onclick = () => {
  flight.stops.reverse()
  editing = 1 - editing
  updatePlan()
}
function pickStop(p) {
  if (!destinations.includes(p)) return
  flight.stops[editing] = p
  if (!flight.stops[1 - editing]) editing = 1 - editing
  updatePlan()
}
function updatePlan() {
  matches.hidden = true
  flight.route = null
  fields.forEach((field, i) => {
    const stop = flight.stops[i]
    field.value = stop?.name || ''
    field.nextElementSibling.textContent = stop?.cell || ''
    field.parentElement.classList.toggle('pick', i === editing)
    field.blur()
  })
  const [a, b] = flight.stops
  const ready = a && b && a !== b
  $('trips').hidden = !ready
  $('prompt').hidden = !!ready
  $('sample').hidden = !!(a || b)
  $('swap').disabled = $('resetPlan').disabled = !a && !b
  $('planHint').textContent = a && a === b ? 'Выберите две разные точки.' :
    'Выберите ' + (a || b ? (a ? 'конечную' : 'начальную') + ' точку' : 'планеты или спутники') +
    ' на карте или введите название.'
  $('choices').replaceChildren()
  if (ready) {
    const routes = flightOptions(a, b)
    for (const [i, route] of routes.entries()) {
      const button = document.createElement('button'), length = document.createElement('strong')
      const title = !route.edges.size ? 'Напрямую' : i === 0 ? 'Основной' : 'Вариант ' + (i + 1)
      length.textContent = '≈ ' + formatPc(route.distance)
      button.append(title, length)
      button.onclick = () => showFlight(route, button)
      $('choices').append(button)
    }
    $('choices').firstChild.click()
  }
  draw()
}
function showFlight(route, active) {
  flight.route = route
  for (const button of $('choices').children) button.setAttribute('aria-pressed', button === active)
  const { distance, offLane } = route
  $('coverage').textContent = !offLane ? 'Весь путь по гиперпутям' :
    route.edges.size ? 'По гиперпутям ' + formatPc(distance - offLane) + ' · вне сети ' + formatPc(offLane) :
    'Вне сети гиперпутей'
  $('legs').replaceChildren()
  for (const { name, length } of route.legs) {
    const row = document.createElement('li'), size = document.createElement('span')
    row.classList.toggle('outside', name === null)
    size.textContent = formatPc(length)
    row.append(name === null ? 'По прямой' : name || 'Ответвление', size)
    $('legs').append(row)
  }
  $('legs').scrollTop = 0
  frameFlight()
}

// Fit the entire polyline into the area left free by the panel and controls.
function frameFlight() {
  frameRoute(planner, flight.route.legs)
}
function frameRoute(element, legs) {
  const panel = element.getBoundingClientRect()
  const bottomPanel = panel.width > width / 2
  const left = bottomPanel ? 40 : panel.right + 55
  const right = width - (bottomPanel ? 68 : 100)
  const top = element === rulerPanel && width <= 780 ? 148 : bottomPanel ? 95 : 112
  // Leave room for expanding stop details and save feedback on small screens.
  const panelTop = element === rulerPanel ? Math.min(panel.top, height / 2 - 10) : panel.top
  const bottom = bottomPanel ? panelTop - 44 : height - 78
  const vertices = legs.flatMap((leg) => leg.vertices)
  const xs = vertices.map((p) => p.x), ys = vertices.map((p) => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  const dx = Math.max(...xs) - x, dy = Math.max(...ys) - y
  const fit = Math.min((right - left) / dx, (bottom - top) / dy) / cam.base
  const closePair = 110 / (Math.hypot(dx, dy) * cam.base)
  const zoom = dx || dy ? clamp(fit, 0.05, clamp(closePair, 16, 72)) : 3
  const scale = cam.base * zoom
  fly({
    x: x + dx / 2 + (cam.cx - (left + right) / 2) / scale,
    y: y + dy / 2 - (cam.cy - (top + bottom) / 2) / scale,
    tilt: 0, angle: 0, zoom,
  })
}
window.addEventListener('resize', () => {
  if (flight.route && !fields.includes(document.activeElement)) frameFlight()
})

for (const [i, field] of fields.entries()) {
  field.onfocus = () => {
    if (editing !== i && !matches.hidden) {
      fields[editing].value = ''
      matches.hidden = true
      $('prompt').hidden = false
      $('planHint').textContent = 'Выберите точку на карте или введите название.'
    }
    editing = i
    fields.forEach((el) => el.parentElement.classList.toggle('pick', el === field))
    field.select()
  }
  field.oninput = () => {
    const q = field.value.trim().toLowerCase()
    flight.stops[i] = null
    flight.route = null
    field.nextElementSibling.textContent = ''
    $('trips').hidden = $('prompt').hidden = true
    $('resetPlan').disabled = false
    draw()
    matches.hidden = false
    matches.replaceChildren()
    matchIndex = 0
    for (const p of searchPoints(q, destinations)) {
      const button = document.createElement('button'), cell = document.createElement('span')
      cell.textContent = p.cell
      button.append(p.name, cell)
      button.classList.toggle('selected', !matches.childElementCount)
      button.onclick = () => pickStop(p)
      matches.append(button)
    }
    if (!matches.childElementCount) matches.textContent = 'Ничего не найдено'
    matches.scrollTop = 0
  }
  field.onkeydown = (e) => {
    const buttons = matches.children
    if (e.key === 'Escape') {
      if (matches.hidden) setPlanner(false)
      else updatePlan()
    } else if (matches.hidden) return
    else if (e.key === 'Enter' && buttons.length) {
      buttons[matchIndex].click()
      if (!flight.stops[editing]) fields[editing].focus()
    } else if (buttons.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      buttons[matchIndex].classList.remove('selected')
      matchIndex = (matchIndex + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      buttons[matchIndex].classList.add('selected')
      buttons[matchIndex].scrollIntoView({ block: 'nearest' })
    }
  }
}
document.addEventListener('pointerdown', (event) => {
  if (!matches.hidden && !planner.contains(event.target)) updatePlan()
})
