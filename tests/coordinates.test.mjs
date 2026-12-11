import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { runInNewContext } from 'node:vm'

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const raw = read('data/map.json')
const source = JSON.parse(raw)
const lanes = JSON.parse(read('data/routes.json'))
const { points, paths, Camera, cellAt } = runInNewContext(
  read('src/model.js') + '\n;({points, paths, Camera, cellAt})',
  { source: structuredClone(source), lanes },
)
const planets = points.filter((p) => p.cat === 1)

test('Wookieepedia source snapshot, axes, marker count and duplicate', () => {
  assert.equal(
    createHash('sha256').update(raw).digest('hex'),
    '6b21254ec3d2d7d01721010687e2270e69acf9b315dc8868077dd27456d4fae2',
  )
  assert.deepEqual(source.mapBounds, [
    [0, 0],
    [1995, 2488],
  ])
  assert.equal(source.origin, 'bottom-left')
  assert.equal(source.coordinateOrder, 'xy')
  assert.equal(points.length, 1103)
  assert.equal(planets.length, 616)
  assert.equal(new Set(planets.map((p) => p.link)).size, 615)
  const atollon = planets.filter((p) => p.name === 'Atollon')
  assert.equal(atollon.length, 2)
  assert.notEqual(atollon[0].x, atollon[1].x)
})

test('All markers keep their original ID, full XY precision and exact wiki destination', () => {
  const byID = new Map(points.map((p) => [p.id, p]))
  assert.equal(byID.size, source.markers.length)
  for (const marker of source.markers) {
    const p = byID.get(marker.id)
    assert.equal(p.cat, +marker.categoryId)
    assert.equal(p.name, marker.popup.title.trim())
    assert.deepEqual([p.x, p.y], marker.position, p.name)
    const url = new URL(p.link)
    assert.equal(url.origin, 'https://starwars.fandom.com')
    assert.equal(
      decodeURIComponent(url.pathname),
      '/wiki/' + marker.popup.link.url.trim().replace(/\s+/g, '_'),
      p.name,
    )
    assert.doesNotMatch(p.link, /\/Legends/i)
    assert.ok(p.x >= 0 && p.x <= 1995 && p.y >= 0 && p.y <= 2488)
  }
})

test('Screen to world round trip for every marker in flat and tilted views', () => {
  const camera = new Camera()
  for (const [w, h, angle, tilt, zoom] of [
    [1440, 900, 0, 0, 1],
    [1280, 720, 0, 0.91, 1],
    [390, 844, 1.9, 1.15, 0.42],
    [820, 1180, -2.5, 0.57, 50],
  ]) {
    Object.assign(camera, { angle, tilt, zoom })
    camera.update(w, h)
    for (const { x, y, name } of points) {
      const [a, b] = camera.world(...camera.screen(x, y))
      assert.ok(Math.hypot(a - x, b - y) < 1e-8, name)
    }
  }
})

test('Grid cells match the printed axes of Galaxy Map Full', () => {
  for (const [name, cell] of Object.entries({
    Coruscant: 'L-9',
    Tatooine: 'R-16',
    Naboo: 'O-17',
    Hoth: 'K-18',
    Malachor: 'S-4',
    Mandalore: 'O-7',
  })) {
    const p = planets.find((q) => q.name === name)
    assert.equal(cellAt(p.x, p.y), cell, name)
  }
})

test('All named route annotations have corresponding geometry, with coordinates in bounds', () => {
  const named = points.filter((p) => p.cat === 7)
  assert.equal(named.length, 25)
  assert.deepEqual(new Set(Object.keys(lanes.routes)), new Set(named.map((p) => p.name)))
  assert.equal(paths.length, named.length + lanes.branches.length)
  for (const { vertices } of paths) {
    assert.ok(vertices.length >= 2)
    for (const [x, y] of vertices) assert.ok(x >= 0 && x <= 1995 && y >= 0 && y <= 2488)
  }
})
