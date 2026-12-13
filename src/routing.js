// The Essential Atlas scale applies to a whole labelled cell, even when
// zooming shows subdivisions. The two axes of the scanned map differ slightly.
const parsecsPerCell = 5000 / 3.26156
function parsecs(a, b) {
  return Math.hypot((a.x - b.x) / grid.dx, (a.y - b.y) / grid.dy) * parsecsPerCell
}

// Only shared vertices (including anchors snapped by model.js) are junctions.
// A visual crossing alone does not establish a connection.
function buildNetwork(lines) {
  const nodes = new Map()
  for (const { name, vertices } of lines) {
    let prev
    for (const [x, y] of vertices) {
      const key = x + ',' + y
      if (!nodes.has(key)) nodes.set(key, { x, y, edges: new Map() })
      const node = nodes.get(key)
      if (prev && prev !== node && !prev.edges.has(node)) {
        const edge = { name, length: parsecs(prev, node) }
        prev.edges.set(node, edge)
        node.edges.set(prev, edge)
      }
      prev = node
    }
  }
  return [...nodes.values()]
}
const network = buildNetwork(paths)
const offLaneWeight = 4

function accessNodes(point, nodes) {
  const nearby = nodes.map((node) => ({ node, length: parsecs(point, node) }))
  nearby.sort((a, b) => a.length - b.length)
  return nearby.slice(0, 8).filter((a) => a.length <= nearby[0].length + parsecsPerCell / 2)
}

// Multi-source Dijkstra. Extra weights only guide the search for a different
// corridor. Reported distances and final ranking always use original lengths.
function findPassage(starts, ends, avoid = new Set()) {
  const best = new Map()
  const queue = []
  function offer(node, cost, prev) {
    if (best.has(node) && best.get(node).cost <= cost) return
    const item = { node, cost, prev }
    best.set(node, item)
    queue.push(item)
  }
  for (const { node, length } of starts) offer(node, length * offLaneWeight, null)
  const exits = new Map(ends.map(({ node, length }) => [node, length * offLaneWeight]))
  let finish, limit = Infinity
  while (queue.length) {
    queue.sort((a, b) => b.cost - a.cost)
    const item = queue.pop()
    const { node, cost } = item
    if (cost >= limit) break
    if (best.get(node) !== item) continue
    if (item.prev && exits.has(node) && cost + exits.get(node) < limit) {
      finish = item
      limit = cost + exits.get(node)
    }
    for (const [next, edge] of node.edges) {
      offer(next, cost + edge.length * (avoid.has(edge) ? 3 : 1), item)
    }
  }
  if (!finish) return null
  const chain = []
  for (let item = finish; item; item = item.prev) chain.push(item.node)
  return chain.reverse()
}

function itinerary(from, to, chain) {
  const legs = [], edges = new Set()
  let distance = 0, offLane = 0
  function add(a, b, name) {
    const length = parsecs(a, b)
    if (!length) return
    distance += length
    if (name === null) offLane += length
    if (legs.at(-1)?.name !== name) legs.push({ name, vertices: [a], length: 0 })
    legs.at(-1).vertices.push(b)
    legs.at(-1).length += length
  }
  if (!chain) add(from, to, null)
  else {
    add(from, chain[0], null)
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1], b = chain[i], edge = a.edges.get(b)
      edges.add(edge)
      add(a, b, edge.name)
    }
    add(chain.at(-1), to, null)
  }
  return { legs, edges, distance, offLane, score: distance + (offLaneWeight - 1) * offLane }
}

function flightOptions(from, to, nodes = network) {
  const direct = itinerary(from, to, null)
  if (!direct.distance) return [direct]
  const starts = accessNodes(from, nodes), ends = accessNodes(to, nodes)
  const chain = findPassage(starts, ends)
  if (!chain) return [direct]
  const first = itinerary(from, to, chain)
  // Don't send neighbours across the galaxy just to reach a lane.
  if (first.distance > 3 * direct.distance) return [direct]
  const routes = [first]
  const other = findPassage(starts, ends, first.edges)
  if (other) {
    const second = itinerary(from, to, other)
    let common = 0
    for (const edge of second.edges) if (first.edges.has(edge)) common += edge.length
    // Suppress near-identical routes and long detours for neighbouring worlds.
    const distinct = second.distance - second.offLane - common
    if (distinct > 0.15 * second.distance && second.distance <= Math.min(2 * first.distance, 3 * direct.distance))
      routes.push(second)
  }
  if (first.distance > direct.distance + 1e-6) routes.push(direct)
  return routes.sort((a, b) => a.score - b.score || a.distance - b.distance)
}
