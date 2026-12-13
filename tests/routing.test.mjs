import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const { points, grid, parsecs, flightOptions, buildNetwork } = runInNewContext(
  read('src/model.js') + read('src/routing.js') +
    '\n;({points,grid,parsecs,flightOptions,buildNetwork})',
  { source: JSON.parse(read('data/map.json')), lanes: JSON.parse(read('data/routes.json')) },
)
const planet = (name) => points.find((p) => p.name === name && p.cat === 1)
const start = planet('Coruscant'), end = planet('Tatooine')
const origin = { x: 0, y: 0 }

test('A full grid cell measures about 1533 pc on either axis', () => {
  for (const point of [{ x: grid.dx, y: 0 }, { x: 0, y: grid.dy }])
    assert.equal(Math.round(parsecs(origin, point)), 1533)
  assert.equal(parsecs(start, start), 0)
  assert.equal(parsecs(start, end), parsecs(end, start))
})

test('Different connected corridors precede the shorter off-network flight', () => {
  const routes = flightOptions(start, end)
  assert.equal(routes.length, 3)
  const [first, second, straight] = routes
  assert.deepEqual(Array.from(first.legs, (leg) => leg.name), ['Corellian Run', 'Triellus Trade Route'])
  assert.equal(first.offLane, 0)
  assert.equal(Math.round(first.distance), 15513)
  assert.ok(second.distance > first.distance)
  assert.notEqual(second.legs[0].name, first.legs[0].name)
  assert.ok(straight.distance < first.distance)
  assert.equal(straight.offLane, parsecs(start, end))
  const reverse = flightOptions(end, start)
  for (const [i, route] of routes.entries())
    assert.ok(Math.abs(reverse[i].distance - route.distance) < 1e-6)
})

test('No jumps at unmarked crossings or zero-length edges at repeated anchors', () => {
  const nodes = buildNetwork([
    { name: 'X', vertices: [[0, 0], [0, 0], [400, 0]] },
    { name: 'Y', vertices: [[200, 200], [200, -200]] },
  ])
  assert.equal(nodes.length, 4)
  assert.ok(nodes.every((node) => node.edges.size === 1))
  const [route] = flightOptions(origin, { x: 200, y: 200 }, nodes)
  assert.equal(route.offLane, route.distance)
})

test('A remote start has a measured access leg. Short trips avoid redundant detours', () => {
  const [remote] = flightOptions(planet('Exegol'), end)
  assert.equal(remote.legs[0].name, null)
  assert.ok(remote.offLane > 0 && remote.offLane < remote.distance)
  const nearby = flightOptions(end, planet('Geonosis'))
  assert.equal(nearby.length, 1)
  assert.equal(nearby[0].distance, nearby[0].offLane)
  const adjacent = flightOptions(planet('Hoth'), planet('Bespin'))
  assert.equal(adjacent.length, 1)
  assert.equal(adjacent[0].offLane, 0)
  assert.equal(flightOptions(start, start)[0].distance, 0)
})

test('All planet markers have ordered, continuous trips with unweighted distances', () => {
  for (const p of points.filter((p) => p.cat === 1 && p !== start)) {
    const routes = flightOptions(start, p)
    assert.ok(routes.length > 0 && routes.length <= 3)
    let score = 0
    for (const route of routes) {
      assert.ok(route.score >= score)
      score = route.score
      let prev = start, total = 0, outside = 0
      for (const { vertices, name, length } of route.legs) {
        assert.equal(parsecs(prev, vertices[0]), 0)
        let measured = 0
        for (const vertex of vertices) {
          measured += parsecs(prev, vertex)
          prev = vertex
        }
        assert.ok(Math.abs(length - measured) < 1e-6)
        total += measured
        if (name === null) outside += measured
      }
      assert.equal(parsecs(prev, p), 0)
      assert.ok(Math.abs(route.distance - total) < 1e-6)
      assert.ok(Math.abs(route.offLane - outside) < 1e-6)
      assert.ok(total >= parsecs(start, p) - 1e-6)
    }
  }
})
