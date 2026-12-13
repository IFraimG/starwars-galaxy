import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync(path, 'utf8')
const json = (path) => JSON.stringify(JSON.parse(read(path))).replaceAll('<', '\\u003c')
const image = (path) => 'data:image/webp;base64,' + readFileSync(path).toString('base64')
const assets = {
  STYLE: read('src/style.css'),
  CODE: ['model', 'routing', 'planets', 'render', 'app', 'planner'].map((name) => read('src/' + name + '.js')).join('\n'),
  SOURCE: json('data/map.json'),
  LANES: json('data/routes.json'),
  DISC: image('data/disc.webp'),
  REF: image('data/reference.webp'),
}
writeFileSync(
  'index.html',
  read('src/template.html').replace(/\/\*(\w+)\*\//g, (_, name) => assets[name]),
)
