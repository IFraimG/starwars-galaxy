// Use a private graph per hop. Splitting a segment for an off-lane world
// must not add a junction at a crossing or change the flight planner's graph.
function rulerAccess(point, nodes) {
  const anchor = nodes.find((n) => n.x === point.x && n.y === point.y)
  if (anchor) return anchor

  let nearest, distance = Infinity
  for (const a of nodes) {
    for (const [b, edge] of a.edges) {
      if (a.x > b.x || (a.x === b.x && a.y > b.y)) continue
      // Project in grid units, since the map has different X and Y scales.
      const dx = (b.x - a.x) / grid.dx, dy = (b.y - a.y) / grid.dy
      const u = (point.x - a.x) / grid.dx, v = (point.y - a.y) / grid.dy
      const t = clamp((u * dx + v * dy) / (dx * dx + dy * dy), 0, 1)
      const d = (u - t * dx) ** 2 + (v - t * dy) ** 2
      if (d < distance) {
        nearest = { a, b, edge, t }
        distance = d
      }
    }
  }
  if (!nearest) return null
  const { a, b, edge, t } = nearest
  if (t <= 1e-10) return a
  if (t >= 1 - 1e-10) return b
  const entry = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), edges: new Map() }
  a.edges.delete(b)
  b.edges.delete(a)
  for (const node of [a, b]) {
    const part = { name: edge.name, length: parsecs(node, entry) }
    node.edges.set(entry, part)
    entry.edges.set(node, part)
  }
  nodes.push(entry)
  return entry
}

// A few isolated branches are closer to some worlds than the main network.
// Use the shortest combined access to a connected component, keeping exact
// anchors mandatory. Never bridge two disconnected anchors in open space.
function rulerEndpoints(from, to, nodes) {
  const anchors = [from, to].map((p) => nodes.find((n) => n.x === p.x && n.y === p.y))
  const remaining = new Set(nodes)
  let pair, distance = Infinity
  for (const root of remaining) {
    const component = new Set([root])
    for (const node of component) {
      remaining.delete(node)
      for (const next of node.edges.keys()) component.add(next)
    }
    if (anchors.some((anchor) => anchor && !component.has(anchor))) continue
    const group = [...component]
    const a = rulerAccess(from, group), b = rulerAccess(to, group)
    if (!a || !b) continue
    const access = parsecs(from, a) + parsecs(to, b)
    if (access < distance) {
      distance = access
      pair = [a, b]
    }
  }
  return pair
}

function rulerPassage(from, to, lines = paths) {
  if (!parsecs(from, to)) return null
  const pair = rulerEndpoints(from, to, buildNetwork(lines))
  if (!pair) return null
  const [a, b] = pair
  // Fixed entry and exit, with no penalties or substitution of a direct trip.
  const chain = a === b ? [a] : findPassage([{ node: a, length: 0 }], [{ node: b, length: 0 }])
  if (!chain) return null
  const { legs, distance, offLane } = itinerary(from, to, chain)
  // Keep the geometry only, so a long sketch doesn't retain a graph per hop.
  for (const leg of legs) leg.vertices = leg.vertices.map(({ x, y }) => ({ x, y }))
  return { legs, distance, offLane }
}

const rulerKey = 'starwars-galaxy.ruler.v1'
function validSketch(item) {
  return typeof item?.id === 'string' && item.id.length > 0 &&
    typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 80 &&
    typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color) &&
    Array.isArray(item.stops) && item.stops.length >= 2 && item.stops.every((id, i) => {
      const p = byId.get(id)
      return (p?.cat === 1 || p?.cat === 2) && id !== item.stops[i - 1]
    })
}

// Only store the user's choices. Rebuild geometry against the current map on open.
function readSketches(storage) {
  const items = JSON.parse(storage.getItem(rulerKey) ?? '[]')
  if (!Array.isArray(items)) throw new Error('Неверный формат маршрутов')
  return items.filter(validSketch)
}
function writeSketch(storage, id, sketch) {
  // Re-read before each change so other routes saved in another tab survive.
  const items = readSketches(storage).filter((item) => item.id !== id)
  if (sketch) {
    if (!validSketch(sketch) || sketch.id !== id) throw new Error('Неверные данные маршрута')
    items.unshift(sketch)
  }
  storage.setItem(rulerKey, JSON.stringify(items))
  return items
}

// Lay out arrows in screen pixels so tilt and zoom affect their direction
// and spacing along the line, without making the arrowheads grow or shrink.
function rulerArrows(projected, width, height) {
  const segments = [], arrows = []
  let total = 0
  for (let i = 1; i < projected.length; i++) {
    const [x, y] = projected[i - 1]
    const dx = projected[i][0] - x, dy = projected[i][1] - y, length = Math.hypot(dx, dy)
    if (!length) continue
    segments.push({ x, y, dx, dy, length })
    total += length
  }
  if (!total) return arrows
  const step = total / Math.max(1, Math.round(total / 82))
  // Offset from the midpoint to separate the two directions of a return trip.
  let next = step * (total < 55 ? 0.5 : 0.64)
  for (const { x, y, dx, dy, length } of segments) {
    while (next < length) {
      const ax = x + dx * next / length, ay = y + dy * next / length
      if (ax >= -10 && ax <= width + 10 && ay >= -10 && ay <= height + 10)
        arrows.push([ax, ay, Math.atan2(dy, dx)])
      next += step
    }
    next -= length
  }
  return arrows
}
