const [W, H] = source.mapBounds[1]
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const tau = Math.PI * 2
const categories = {
  1: 'Планеты',
  2: 'Спутники',
  3: 'Другие объекты',
  4: 'Звёздные системы',
  5: 'Туманности',
  6: 'Станции',
  7: 'Метки гиперпутей',
  8: 'Поля астероидов',
  9: 'Территории',
  11: 'Астероиды',
  12: 'Регионы',
}
const kinds = {
  1: 'Планета',
  2: 'Спутник',
  3: 'Небесное тело',
  4: 'Звёздная система',
  5: 'Туманность',
  6: 'Космическая станция',
  7: 'Гиперпуть',
  8: 'Поле астероидов',
  9: 'Территория',
  11: 'Астероид',
  12: 'Регион',
}
const aliases = {
  Coruscant: 'корусант',
  Alderaan: 'альдераан',
  Tatooine: 'татуин',
  Naboo: 'набу',
  Mandalore: 'мандалор',
  Corellia: 'кореллия',
  Batuu: 'батуу',
  Hoth: 'хот',
  Bespin: 'беспин',
  Dagobah: 'дагоба',
  Mustafar: 'мустафар',
  Kashyyyk: 'каши́ик кашиик',
  Malachor: 'малакор',
  Endor: 'эндор',
  'Yavin 4': 'явин 4',
  Jakku: 'джакку',
  Geonosis: 'джеонозис геонозис',
  Exegol: 'экзегол',
  Kessel: 'кессель',
  Dathomir: 'датомир',
  Ilum: 'илум',
  Lothal: 'лотал',
  Scarif: 'скариф',
  Ryloth: 'рилот',
  Dantooine: 'дантуин',
  'Mon Cala': 'мон кала',
  'Ahch-To': 'ак-то',
  Crait: 'крейт',
  Jedha: 'джеда',
  Felucia: 'фелуция',
  Utapau: 'утапау',
  Sullust: 'салласт суллуст',
  Takodana: 'такодана',
  'Nal Hutta': 'нал хатта',
  Bracca: 'бракка',
  Onderon: 'ондерон',
  Hapes: 'хейпс',
  Cantonica: 'кантоника',
  Kuat: 'куат',
  Serenno: 'серенно',
  'Ord Mantell': 'орд мантелл',
  Mygeeto: 'майгито',
  'Ajan Kloss': 'аджан клосс',
  Christophsis: 'кристофсис',
  Nevarro: 'неварро',
  Tython: 'тайтон',
}
const featured = Object.keys(aliases)
const grid = {
  left: (31.3 * W) / 1432,
  top: (-19.7 * H) / 1791,
  dx: (85.35 * W) / 1432,
  dy: (85.32 * H) / 1791,
}
const letter = (i) => String.fromCharCode(70 + i)
function cellAt(x, y) {
  const i = Math.floor((x - grid.left) / grid.dx),
    j = Math.floor((H - y - grid.top) / grid.dy)
  return letter(i) + '-' + (j + 1)
}
function article(slug) {
  return (
    'https://starwars.fandom.com/wiki/' +
    slug.trim().replace(/\s+/g, '_').split('/').map(encodeURIComponent).join('/')
  )
}
const points = source.markers
  .map(({ id, categoryId, popup, position: [x, y] }) => {
    const name = popup.title.trim(),
      rank = featured.indexOf(name),
      cat = +categoryId
    const description = popup.description
      .replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, '$1')
      .replace(/'{2,}|\[|\]/g, '')
      .replace(/&ndash;/g, '–')
      .replace(/&amp;/g, '&')
    return {
      id,
      x,
      y,
      cat,
      name,
      description,
      cell: cellAt(x, y),
      link: article(popup.link.url),
      search: [name, aliases[name] || '', popup.link.url].join(' ').toLowerCase(),
      priority: rank < 0 ? (cat === 1 ? 200 : cat === 2 ? 1500 : cat === 7 ? 2500 : 4000) + Number(id) : rank,
    }
  })
  .sort((a, b) => a.priority - b.priority)
const colors = ['#ffc66d', '#61dffc', '#ff8a78', '#bb9bff', '#65e8b3']
// Retain the trace in reference-image units. Align junctions to the original
// marker coordinates so the routes remain connected at high magnification.
const byId = new Map(points.map((p) => [p.id, p]))
const paths = [...Object.entries(lanes.routes), ...lanes.branches.map((line) => ['', line])].map(
  ([name, line], index) => {
    const [w, h] = lanes.viewBox
    return {
      name,
      color: colors[index],
      vertices: line.map(([x, y]) => {
        const p = byId.get(lanes.anchors[x + ',' + y])
        return p ? [p.x, p.y] : [(x * W) / w, H - (y * H) / h]
      }),
    }
  },
)
// The map lies on z=0 in its original units. The camera looks along the
// rotated normal. Zoom is optical, so even the far corners stay in front.
const homeView = { x: 988, y: 1130, angle: 0, tilt: 0.96, zoom: 1 }
class Camera {
  constructor() {
    Object.assign(this, homeView)
  }
  update(width, height) {
    this.width = width
    this.height = height
    this.base = Math.min(Math.max(width / 2080, height / 1790), height / 1330)
    this.s = this.base * this.zoom
    this.cx = width / 2
    this.cy = height / 2 + (width < 781 ? 27 : 4)
    this.c = Math.cos(this.angle)
    this.t = Math.sin(this.angle)
    this.k = Math.cos(this.tilt)
    this.l = Math.sin(this.tilt)
    // Keep the horizon beyond the viewport, including during pinch-zoom.
    this.distance = Math.max(4070, (1.15 * this.cy * this.l) / (this.k * this.s))
  }
  screen(x, y, z = 0) {
    const u = x - this.x,
      v = this.y - y
    const side = this.c * u - this.t * v,
      forward = this.t * u + this.c * v
    const depth = forward * this.l + z * this.k
    const scale = this.s / (1 - depth / this.distance)
    return [this.cx + scale * side, this.cy + scale * (forward * this.k - z * this.l)]
  }
  world(x, y) {
    const scale = this.s + ((y - this.cy) * this.l) / (this.k * this.distance)
    const u = (x - this.cx) / scale,
      v = (y - this.cy) / (scale * this.k)
    return [this.x + u * this.c + v * this.t, this.y + u * this.t - v * this.c]
  }
  // This is the same projection in CSS column-major order, with local Y down.
  planeMatrix(left, top) {
    const { c, t, k, l, s, cx, cy, distance } = this
    const u = left - this.x,
      v = this.y - top
    const a = (-t * l) / distance,
      b = (-c * l) / distance,
      d = 1 + u * a + v * b
    return [
      s * c + cx * a,
      s * t * k + cy * a,
      0,
      a,
      -s * t + cx * b,
      s * c * k + cy * b,
      0,
      b,
      0,
      0,
      1,
      0,
      s * (c * u - t * v) + cx * d,
      s * k * (t * u + c * v) + cy * d,
      0,
      d,
    ]
  }
  anchor(pos, x, y) {
    const [a, b] = this.world(x, y)
    this.x = clamp(this.x + pos[0] - a, -110, W + 110)
    this.y = clamp(this.y + pos[1] - b, -110, H + 110)
  }
}
