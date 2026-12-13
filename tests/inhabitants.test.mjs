import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const read = (file) => readFileSync(new URL('../' + file, import.meta.url))
const { markers } = JSON.parse(read('data/map.json'))
const inhabitants = JSON.parse(read('data/inhabitants.json'))
const worlds = markers.filter((m) => ['1', '2'].includes(m.categoryId))
const entries = Object.values(inhabitants).flat()

test('Inhabitants refer to mapped planets or moons and have distinct names within a world', () => {
  const names = new Set(worlds.map((m) => m.popup.title.trim()))
  for (const [world, rows] of Object.entries(inhabitants)) {
    assert.ok(names.has(world), world)
    assert.ok(rows.length, world)
    assert.equal(new Set(rows.map((row) => row.name)).size, rows.length, world)
  }
  for (const { name, description, databank, wiki, subject } of entries) {
    assert.ok(name.trim() && description.trim(), name)
    assert.notEqual(!!databank, !!wiki, name)
    if (subject) assert.ok(databank && subject.trim(), name)
    if (databank) assert.match(databank, /^[a-z0-9_-]+$/)
    if (wiki) assert.doesNotMatch(wiki, /[/?#<>]/)
  }
})

test('Known species, shared worlds, duplicate Atollon and absent records', () => {
  assert.ok(inhabitants.Tatooine.some((e) => e.databank === 'jawa'))
  assert.ok(inhabitants.Tatooine.some((e) => e.databank === 'tusken-raiders'))
  assert.ok(inhabitants.Kashyyyk.some((e) => e.databank === 'wookiee'))
  assert.ok(inhabitants.Endor.some((e) => e.databank === 'ewok'))
  assert.ok(inhabitants.Naboo.some((e) => e.databank === 'gungan'))
  const duplicates = worlds.filter((m) => m.popup.title.trim() === 'Atollon')
  assert.equal(duplicates.length, 2)
  for (const m of duplicates)
    assert.ok(inhabitants[m.popup.title.trim()].some((e) => e.databank === 'krykna'))
  assert.equal(inhabitants.Obumubo, undefined)
})

test('Offline build embeds the complete catalog and exactly the referenced JPEGs', () => {
  const script = read('index.html').toString().match(/<script>([\s\S]*?)<\/script>/)[1]
  const embedded = runInNewContext(script + '\n;({inhabitants, portraits})', { Image: class {} })
  assert.equal(JSON.stringify(embedded.inhabitants), JSON.stringify(inhabitants))
  const ids = [...new Set(entries.map((e) => e.databank).filter(Boolean))].sort()
  assert.deepEqual(Object.keys(embedded.portraits).sort(), ids)
  const files = readdirSync(new URL('../data/portraits/', import.meta.url)).filter((f) => !f.startsWith('.'))
  assert.deepEqual(files.sort(), ids.map((id) => id + '.jpg').sort())
  for (const id of ids) {
    const data = read('data/portraits/' + id + '.jpg')
    assert.equal(data.readUInt16BE(0), 0xffd8, id)
    assert.equal(data.readUInt16BE(data.length - 2), 0xffd9, id)
    assert.equal(embedded.portraits[id], 'data:image/jpeg;base64,' + data.toString('base64'), id)
  }
})
