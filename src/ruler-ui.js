const rulerPanel = $('rulerPanel'), sketchName = $('sketchName')
const rulerSwatches = {
  '#5df5bd': 'Мятный', '#64dfff': 'Голубой', '#b69bff': 'Сиреневый',
  '#ff84ca': 'Розовый', '#ff796d': 'Коралловый', '#ffce67': 'Золотой', '#ffffff': 'Белый',
}
const worldsByPosition = new Map(destinations.map((p) => [p.x + ',' + p.y, p.name]))
let savedSketches = []

function setRuler(open) {
  if (open && flight.open) setPlanner(false)
  ruler.open = open
  rulerPanel.hidden = !open
  document.body.classList.toggle('measuring', open)
  $('measure').setAttribute('aria-expanded', open)
  pointAt(null)
  results.hidden = true
  input.value = ''
  search()
  if (open) {
    focusPoint = null
    selectRoute('')
    refreshSketch()
    try {
      showLibrary(readSketches(localStorage))
    } catch {
      $('rulerStatus').textContent = 'Хранилище недоступно. Можно строить путь без сохранения.'
    }
  } else canvas.focus()
  draw()
}
$('measure').onclick = () => setRuler(!ruler.open)
$('endRuler').onclick = () => setRuler(false)

function fitSketch() {
  const legs = ruler.hops.flatMap((hop) => hop.legs)
  if (ruler.stops.length) frameRoute(rulerPanel, legs.length ? legs : [{ vertices: ruler.stops }])
}
$('fitSketch').onclick = fitSketch
$('undoStop').onclick = () => {
  ruler.stops.pop()
  ruler.hops.pop()
  if (!ruler.stops.length) ruler.id = null
  refreshSketch()
}
$('clearSketch').onclick = () => {
  ruler.stops = []
  ruler.hops = []
  ruler.id = null
  sketchName.value = ''
  refreshSketch()
}
function addRulerStop(p, fit = false) {
  if (!destinations.includes(p)) return
  const last = ruler.stops.at(-1)
  if (last) {
    if (last === p) {
      $('rulerStatus').textContent = 'Выберите другую точку для продолжения.'
      return
    }
    const hop = rulerPassage(last, p)
    if (!hop) {
      $('rulerStatus').textContent = 'Между этими точками нет связного гиперпути.'
      return
    }
    ruler.hops.push(hop)
  }
  ruler.stops.push(p)
  refreshSketch()
  // At overview zoom both badges can cover the entire first hop.
  if (!fit && ruler.stops.length === 2) {
    const [x, y] = cam.screen(last.x, last.y), [u, v] = cam.screen(p.x, p.y)
    fit = Math.hypot(x - u, y - v) < 46
  }
  if (fit) fitSketch()
}

// Expand a stop to see the actual corridor and the worlds passed on the way.
function stopDetails(hop, from, to) {
  const details = document.createElement('details'), summary = document.createElement('summary')
  const distance = document.createElement('span'), lanes = document.createElement('p')
  distance.textContent = formatPc(hop.distance)
  summary.append(distance, to.name)
  lanes.textContent = hop.legs.map(({ name }) => name === null ? 'Вне сети' : name || 'Ответвление').join(' → ')
  details.append(summary, lanes)
  const via = new Set()
  for (const leg of hop.legs) {
    for (const { x, y } of leg.vertices) {
      const name = worldsByPosition.get(x + ',' + y)
      if (name && name !== from.name && name !== to.name) via.add(name)
    }
  }
  if (via.size) {
    const worlds = document.createElement('p')
    worlds.textContent = 'Через ' + [...via].join(' → ')
    details.append(worlds)
  }
  return details
}

function refreshSketch(message = '') {
  const { stops, hops, id } = ruler
  const list = $('rulerStops')
  list.replaceChildren()
  let length = 0, outside = 0
  for (const [i, p] of stops.entries()) {
    const row = document.createElement('li')
    if (!i) row.textContent = p.name
    else {
      const hop = hops[i - 1]
      length += hop.distance
      outside += hop.offLane
      row.append(stopDetails(hop, stops[i - 1], p))
    }
    list.append(row)
  }
  list.scrollTop = list.scrollHeight
  $('rulerHint').textContent = !stops.length ? 'Выберите начальную планету на карте или через поиск вверху.' :
    !hops.length ? 'Теперь выберите следующую планету или спутник.' : 'Добавляйте точки на карте или через поиск.'
  $('rulerTotal').hidden = !hops.length
  $('rulerLength').textContent = '≈ ' + formatPc(length)
  $('rulerOutside').textContent = outside ? 'Вне сети ' + formatPc(outside) : 'По гиперпутям'
  $('rulerOutside').classList.toggle('outside', !!outside)
  $('undoStop').disabled = $('fitSketch').disabled = !stops.length
  $('clearSketch').disabled = !stops.length && !sketchName.value
  $('saveLine').disabled = $('copyLine').disabled = !hops.length
  $('saveLine').textContent = id ? 'Обновить' : 'Сохранить'
  $('copyLine').hidden = !id
  $('rulerStatus').textContent = message
  draw()
}

function useLineColor(color) {
  ruler.color = color
  $('lineColor').value = color
  $('palette').style.setProperty('--custom', color)
  for (const button of $('palette').querySelectorAll('button'))
    button.setAttribute('aria-pressed', button.dataset.color === color)
  $('rulerStatus').textContent = ''
  draw()
}
for (const [color, title] of Object.entries(rulerSwatches)) {
  const button = document.createElement('button')
  button.title = title
  button.setAttribute('aria-label', title)
  button.dataset.color = color
  button.style.setProperty('--swatch', color)
  button.onclick = () => useLineColor(color)
  $('palette').insertBefore(button, $('palette').lastElementChild)
}
$('lineColor').oninput = (e) => useLineColor(e.target.value)
useLineColor(ruler.color)

function openSketch(item) {
  const stops = item.stops.map((id) => byId.get(id))
  const hops = stops.slice(1).map((p, i) => rulerPassage(stops[i], p))
  if (hops.some((hop) => !hop)) {
    $('rulerStatus').textContent = 'Этот путь больше недоступен на карте.'
    return
  }
  Object.assign(ruler, { id: item.id, stops, hops })
  sketchName.value = item.name
  useLineColor(item.color)
  $('library').open = false
  rulerPanel.scrollTop = 0
  refreshSketch()
  fitSketch()
}
function deleteSketch(item) {
  if (!confirm('Удалить маршрут «' + item.name + '» из этого браузера?')) return
  try {
    showLibrary(writeSketch(localStorage, item.id, null))
  } catch {
    $('rulerStatus').textContent = 'Не удалось удалить маршрут из хранилища.'
    return
  }
  if (ruler.id === item.id) ruler.id = null
  refreshSketch('Маршрут удалён из списка.')
}

$('library').ontoggle = () => {
  if ($('library').open) $('library').scrollIntoView({ block: 'nearest' })
}
function showLibrary(items) {
  savedSketches = items
  $('sketchCount').textContent = items.length
  const list = $('savedSketches')
  list.replaceChildren()
  if (!items.length) list.textContent = 'Здесь появятся маршруты, сохранённые в этом браузере.'
  for (const item of items) {
    const row = document.createElement('li'), open = document.createElement('button')
    const remove = document.createElement('button'), title = document.createElement('span')
    open.style.setProperty('--swatch', item.color)
    title.textContent = item.name
    open.append(title)
    open.title = item.stops.map((id) => byId.get(id).name).join(' → ')
    open.onclick = () => openSketch(item)
    remove.textContent = 'Удалить'
    remove.setAttribute('aria-label', 'Удалить маршрут «' + item.name + '»')
    remove.onclick = () => deleteSketch(item)
    row.append(open, remove)
    list.append(row)
  }
}

function saveSketch(copy) {
  if (!ruler.hops.length) return
  let name = sketchName.value.trim()
  if (!name) {
    $('rulerStatus').textContent = 'Введите название маршрута.'
    sketchName.focus()
    return
  }
  const id = copy || !ruler.id ? crypto.getRandomValues(new Uint32Array(4)).join('-') : ruler.id
  if (copy && savedSketches.some((s) => s.id === ruler.id && s.name === name))
    name = name.slice(0, 72) + ' (копия)'
  const item = { id, name, color: ruler.color, stops: ruler.stops.map((p) => p.id) }
  try {
    showLibrary(writeSketch(localStorage, id, item))
  } catch {
    $('rulerStatus').textContent = 'Не удалось сохранить. Проверьте доступ и свободное место в браузере.'
    return
  }
  sketchName.blur()
  sketchName.value = name
  ruler.id = id
  refreshSketch('Сохранено в этом браузере.')
}
$('saveSketch').onsubmit = (e) => {
  e.preventDefault()
  saveSketch(false)
}
$('copyLine').onclick = () => saveSketch(true)
sketchName.oninput = () => {
  $('rulerStatus').textContent = ''
  $('clearSketch').disabled = !ruler.stops.length && !sketchName.value
}
sketchName.onkeydown = (e) => {
  if (e.key === 'Escape') sketchName.blur()
}
