// Orthographic ray/sphere intersections with a seeded surface, limb and diffuse light.
const palettes = [
  [
    [9, 63, 128],
    [82, 173, 196],
    [182, 198, 147],
  ],
  [
    [108, 45, 21],
    [224, 134, 69],
    [255, 226, 167],
  ],
  [
    [18, 58, 65],
    [74, 148, 117],
    [173, 213, 181],
  ],
  [
    [58, 72, 93],
    [144, 176, 208],
    [238, 251, 255],
  ],
  [
    [75, 44, 31],
    [161, 99, 68],
    [235, 181, 125],
  ],
  [
    [20, 53, 110],
    [48, 136, 208],
    [198, 233, 251],
  ],
  [
    [58, 47, 83],
    [131, 115, 171],
    [230, 197, 185],
  ],
  [
    [55, 56, 62],
    [122, 126, 133],
    [217, 219, 218],
  ],
]
const styles = {
  Coruscant: 4,
  Alderaan: 5,
  Tatooine: 1,
  Naboo: 0,
  Mandalore: 3,
  Corellia: 0,
  Batuu: 2,
  Hoth: 3,
  Bespin: 1,
  Dagobah: 2,
  Mustafar: 4,
  Kashyyyk: 2,
  Endor: 2,
  Jakku: 1,
  Exegol: 6,
  Geonosis: 4,
  Kessel: 1,
  Dathomir: 4,
  Ilum: 3,
  Lothal: 0,
  'Mon Cala': 5,
  Malachor: 6,
  'Yavin 4': 2,
  'Ahch-To': 5,
}
let seed = 5207
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const noiseField = Float32Array.from({ length: 65536 }, () => random() - 0.5)
function sample(x, y) {
  const a = Math.floor(x),
    b = Math.floor(y),
    i = (a + 256 * b) & 65535
  let u = x - a,
    v = y - b
  u *= u * (3 - 2 * u)
  v *= v * (3 - 2 * v)
  return (
    (noiseField[i] * (1 - u) + noiseField[(i + 1) & 65535] * u) * (1 - v) +
    (noiseField[(i + 256) & 65535] * (1 - u) + noiseField[(i + 257) & 65535] * u) * v
  )
}
// Cache surface samples independently of camera orientation. Each point of a
// large sphere is shaded by a ray hit. Rotating the view reuses the terrain.
const octaves = Array.from({ length: 7 }, (_, i) => [2 ** i, 2 ** (-i * 0.64), 2 ** (-i * 0.52)])
const textures = new Map()
function albedo(style, offset, longitude, latitude, out, i) {
  const palette = palettes[style]
  const u = longitude * 4 + offset,
    v = latitude * 4,
    ny = Math.sin(latitude)
  let f = 0,
    cloud = 0
  for (let j = 0; j < octaves.length; j++) {
    const octave = octaves[j],
      k = octave[0]
    f += sample(u * k, v * k) * octave[1]
    cloud += sample((u + ny) * k + 32, v * k * 1.8) * octave[2]
  }
  let value = 0.95 + f * 1.7 + (style === 3 ? 0.48 : 0)
  if (style === 0 || style === 5) value = f < 0.04 ? 0.22 + f * 0.23 : 1.55 + f * 0.4
  value = clamp(value, 0, 1.999)
  const q = Math.floor(value),
    a = value - q,
    haze = clamp((cloud - 0.14) * 1.6, 0, 0.92)
  for (let ch = 0; ch < 3; ch++) {
    const base = palette[q][ch] * (1 - a) + palette[q + 1][ch] * a
    out[i + ch] = base + (255 - base) * haze
  }
}

function sphere(p, large) {
  const style = styles[p.name] ?? (p.cat === 2 ? 7 : p.id % 8),
    n = large ? 176 : 64,
    key = style + '-' + (p.id % 5) + '-' + n
  const angle = large ? cam.angle : 0,
    tilt = large ? cam.tilt - homeView.tilt : 0
  const offset = style * 37 + 17 * (p.id % 5)
  let texture = textures.get(key)
  if (!texture) {
    const ball = document.createElement('canvas')
    ball.width = ball.height = n
    const brush = ball.getContext('2d')
    texture = {
      ball,
      brush,
      im: brush.createImageData(n, n),
      surface: large ? new Uint8ClampedArray(256 * 128 * 4) : null,
    }
    textures.set(key, texture)
  }
  if (texture.angle === angle && texture.tilt === tilt) return texture.ball
  const c = Math.cos(angle),
    s = Math.sin(angle),
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  const { ball, brush, im, surface } = texture,
    d = im.data
  for (let j = 0, i = 0; j < n; j++)
    for (let h = 0; h < n; h++, i += 4) {
      const x = ((h + 0.5) * 2) / n - 1,
        y = ((j + 0.5) * 2) / n - 1,
        r = 1 - x * x - y * y
      if (r <= 0) continue
      const z = Math.sqrt(r),
        plane = ct * y + st * z
      const nx = c * x + s * plane,
        ny = c * plane - s * x,
        nz = ct * z - st * y
      const lon = Math.atan2(nx, nz),
        lat = Math.asin(clamp(ny, -1, 1))
      let albedoIndex = i
      if (surface) {
        const u = Math.floor((lon / tau + 0.5) * 256) & 255
        const v = clamp(Math.floor((lat / Math.PI + 0.5) * 128), 0, 127)
        albedoIndex = (u + 256 * v) * 4
        if (!surface[albedoIndex + 3]) {
          albedo(
            style,
            offset,
            ((u + 0.5) / 256 - 0.5) * tau,
            ((v + 0.5) / 128 - 0.5) * Math.PI,
            surface,
            albedoIndex,
          )
          surface[albedoIndex + 3] = 255
        }
      } else albedo(style, offset, lon, lat, d, i)
      const light = clamp(-x * 0.58 - y * 0.52 + z * 0.52, 0, 1),
        rim = (1 - z) ** 2
      const diffuse = 0.09 + 1.15 * light ** 0.8,
        reflection = light ** 6 * 43
      for (let ch = 0; ch < 3; ch++) {
        d[i + ch] = (surface || d)[albedoIndex + ch] * diffuse + rim * (55 + ch * 27) + reflection + ch * 4
      }
      d[i + 3] = 255
    }
  texture.angle = angle
  texture.tilt = tilt
  brush.putImageData(im, 0, 0)
  return ball
}
const stars = Array.from({ length: 8500 }, () => [
  random() * 6500 - 2200,
  random() * 6600 - 1950,
  (random() - 0.5) * 1400,
  random(),
  random() ** 6,
])
