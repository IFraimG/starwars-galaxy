import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync(path, 'utf8')
const serialize = (data) => JSON.stringify(data).replaceAll('<', '\\u003c')
const json = (path) => serialize(JSON.parse(read(path)))
const image = (path) => 'data:image/webp;base64,' + readFileSync(path).toString('base64')
const inhabitants = JSON.parse(read('data/inhabitants.json'))
const portraits = {}
for (const { databank } of Object.values(inhabitants).flat()) {
  if (databank && !portraits[databank]) {
    const bytes = readFileSync('data/portraits/' + databank + '.jpg')
    portraits[databank] = 'data:image/jpeg;base64,' + bytes.toString('base64')
  }
}
const assets = {
  STYLE: read('src/style.css'),
  CODE: ['model', 'routing', 'ruler', 'planets', 'render', 'app', 'notes', 'planner', 'ruler-ui'].map((name) => read('src/' + name + '.js')).join('\n'),
  INHABITANTS: serialize(inhabitants),
  PORTRAITS: serialize(portraits),
  SOURCE: json('data/map.json'),
  LANES: json('data/routes.json'),
  DISC: image('data/disc.webp'),
  REF: image('data/reference.webp'),
}
writeFileSync(
  'index.html',
  read('src/template.html').replace(/\/\*(\w+)\*\//g, (_, name) => assets[name]),
)
