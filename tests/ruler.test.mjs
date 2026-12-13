import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const { points, parsecs, network, rulerPassage, rulerKey, readSketches, writeSketch } = runInNewContext(
  ['model', 'routing', 'ruler'].map((name) => read('src/' + name + '.js')).join('\n') +
    '\n;({points,parsecs,network,rulerPassage,rulerKey,readSketches,writeSketch})',
  { source: JSON.parse(read('data/map.json')), lanes: JSON.parse(read('data/routes.json')) },
)
const planet = (name) => points.find((p) => p.name === name && p.cat === 1)
const start = planet('Coruscant'), end = planet('Tatooine')
const point = (x, y) => ({ x, y })
const line = (name, ...vertices) => ({ name, vertices })

test('Ruler follows the shortest connected path, even if a direct flight is much shorter', () => {
  const lines = [
    line('long', [0, 0], [0, 50], [10, 50], [10, 0]),
    line('short', [0, 0], [0, -20], [5, -20]),
    line('turn', [5, -20], [10, -20], [10, 0]),
  ]
  const a = point(0, 0), b = point(10, 0)
  const hop = rulerPassage(a, b, lines)
  assert.deepEqual(Array.from(hop.legs, (leg) => leg.name), ['short', 'turn'])
  assert.equal(hop.offLane, 0)
  assert.ok(hop.distance > parsecs(a, b) * 3)
  assert.equal(hop.distance, rulerPassage(b, a, lines).distance)
  assert.equal(rulerPassage(a, a, lines), null)
})

test('Two off-network stops on one segment use the intervening section only', () => {
  const lines = [line('lane', [0, 0], [100, 0])]
  const a = point(20, 1), b = point(60, 2)
  const hop = rulerPassage(a, b, lines)
  assert.deepEqual(Array.from(hop.legs, (leg) => leg.name), [null, 'lane', null])
  assert.ok(Math.abs(hop.distance - hop.offLane - parsecs(point(20, 0), point(60, 0))) < 1e-6)
  assert.ok(Math.abs(hop.offLane - parsecs(point(0, 0), point(0, 3))) < 1e-6)
  assert.ok(Math.abs(hop.distance - rulerPassage(b, a, lines).distance) < 1e-6)
  const sameEntry = rulerPassage(a, point(20, 5), lines)
  assert.equal(sameEntry.legs[0].vertices.length, 3)
  assert.equal(sameEntry.offLane, sameEntry.distance)
})

test('Ruler never makes disconnected lanes meet at an unmarked crossing', () => {
  const lines = [line('x', [0, 0], [20, 0]), line('y', [10, 10], [10, -10])]
  assert.equal(rulerPassage(point(0, 0), point(10, 10), lines), null)
  assert.equal(rulerPassage(start, points.find((p) => p.name === 'Taltos')), null)
  // Haruun Kal has no anchor and can use the nearest reachable lane.
  assert.ok(rulerPassage(start, planet('Haruun Kal')).offLane > 0)
})

test('Real hops retain intermediate vertices without modifying the planner network', () => {
  const before = network.map((n) => n.edges.size)
  const hop = rulerPassage(start, end)
  assert.equal(Math.round(hop.distance), 15513)
  assert.equal(hop.offLane, 0)
  assert.ok(hop.legs[0].vertices.length > 3)
  assert.deepEqual(Array.from(hop.legs, (leg) => leg.name), ['Corellian Run', 'Triellus Trade Route'])
  assert.ok(rulerPassage(end, planet('Exegol')).offLane > 0)
  assert.deepEqual(network.map((n) => n.edges.size), before)
})

const sketch = { id: 'one', name: 'Петля', color: '#34acf1', stops: [start.id, end.id, start.id] }
function memory() {
  const data = new Map()
  return { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) }
}
test('Several named routes persist independently, including colors, turns and return trips', () => {
  const storage = memory()
  writeSketch(storage, sketch.id, sketch)
  writeSketch(storage, 'two', { ...sketch, id: 'two', name: 'Второй' })
  writeSketch(storage, sketch.id, { ...sketch, name: 'Обратно', color: '#123456' })
  assert.deepEqual(Array.from(readSketches(storage), (s) => s.name), ['Обратно', 'Второй'])
  const [saved] = writeSketch(storage, 'two', null)
  assert.equal(readSketches(storage).length, 1)
  assert.equal(saved.color, '#123456')
  assert.deepEqual(Array.from(saved.stops), sketch.stops)
})

test('Skip obsolete or malformed entries and surface storage failures', () => {
  const storage = memory()
  storage.setItem(rulerKey, JSON.stringify([
    null, {}, { ...sketch, color: 'blue' }, { ...sketch, stops: [start.id, 'missing'] },
    { ...sketch, stops: [end.id, end.id] }, sketch,
  ]))
  assert.equal(readSketches(storage).length, 1)
  storage.setItem(rulerKey, 'invalid')
  assert.throws(() => writeSketch(storage, 'one', sketch))
  assert.equal(storage.getItem(rulerKey), 'invalid')
  assert.throws(() => writeSketch({ ...memory(), setItem() { throw Error('quota') } }, 'one', sketch), /quota/)
})
