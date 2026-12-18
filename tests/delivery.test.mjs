import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext, Script } from 'node:vm'
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const source = JSON.parse(read('data/map.json')),
  lanes = JSON.parse(read('data/routes.json'))
const { points, paths, Camera, cellAt, grid } = runInNewContext(
  read('src/model.js') + '\n;({points,paths,Camera,cellAt,grid})',
  { source, lanes },
)
test('Embedded offline application is current and scripts parse', () => {
  const html = read('index.html')
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.equal(scripts.length, 2)
  for (const [, js] of scripts) new Script(js)
  for (const data of [source, lanes])
    assert.ok(html.includes(JSON.stringify(data).replaceAll('<', '\\u003c')))
  for (const file of ['app.js', 'notes.js', 'planner.js', 'ruler-ui.js', 'style.css', 'model.js', 'routing.js', 'ruler.js', 'render.js', 'planets.js'])
    assert.ok(html.includes(read('src/' + file)))
})
test('Anchors connect to the actual markers and segments stay local', () => {
  const ids = new Map(points.map((p) => [p.id, p]))
  for (const [vertex, id] of Object.entries(lanes.anchors)) {
    const [x, y] = vertex.split(',').map(Number),
      p = ids.get(id)
    assert.ok(p)
    assert.ok(Math.hypot((p.x * 1432) / 1995 - x, ((2488 - p.y) * 1791) / 2488 - y) < 7, vertex)
  }
  for (const { vertices, name } of paths)
    for (let i = 1; i < vertices.length; i++) {
      const [x, y] = vertices[i - 1],
        [u, v] = vertices[i]
      assert.ok(Math.hypot(x - u, y - v) < 260, name)
    }
})
test('Zoom preserves the cursor anchor at different inclinations', () => {
  for (const tilt of [0, 0.91, 1.3]) {
    const cam = new Camera()
    Object.assign(cam, { angle: 0.6, tilt })
    cam.update(1300, 720)
    const pos = cam.world(654, 241)
    cam.zoom = 5
    cam.update(1300, 720)
    cam.anchor(pos, 654, 241)
    const [x, y] = cam.screen(...pos)
    assert.ok(Math.hypot(x - 654, y - 241) < 1e-8)
  }
})
test('Every grid label is centered in the corresponding reference cell', () => {
  const cam = new Camera()
  for (const tilt of [0, 0.91]) {
    cam.tilt = tilt
    cam.update(1440, 820)
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 21; j++) {
        const xy = cam.screen(grid.left + (i + 0.5) * grid.dx, 2488 - grid.top - (j + 0.5) * grid.dy)
        assert.equal(cellAt(...cam.world(...xy)), String.fromCharCode(70 + i) + '-' + (j + 1))
      }
  }
})
test('Reference image and projected marker positions coincide across the entire map', () => {
  const cam = new Camera()
  for (const [angle, tilt, zoom] of [
    [0, 0, 1],
    [0, 0.96, 1],
    [1.7, 0.75, 12],
    [-0.9, 1.3, 0.5],
  ]) {
    Object.assign(cam, { angle, tilt, zoom })
    cam.update(1440, 820)
    const m = cam.planeMatrix(0, 2488)
    for (const p of points) {
      const u = p.x,
        v = 2488 - p.y,
        w = m[3] * u + m[7] * v + m[15]
      const [x, y] = cam.screen(p.x, p.y)
      assert.ok(
        Math.hypot((m[0] * u + m[4] * v + m[12]) / w - x, (m[1] * u + m[5] * v + m[13]) / w - y) < 1e-7,
      )
    }
  }
})
