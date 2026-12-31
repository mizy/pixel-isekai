import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const { createCanvas, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas')
const ink = '#182039',
  gold = '#ffd477',
  ice = '#b8dae4',
  steel = '#547496'
export function recipe(template, root, scout = false) {
  const coral = scout ? '#25bcaa' : '#eb5146'
  const dir = join(root, template + '-source')
  mkdirSync(dir, { recursive: true })
  const parts = []
  let ctx
  function layer(id, w, h, x, y, paint, meta) {
    ctx = createCanvas(w, h).getContext('2d')
    ctx.lineJoin = ctx.lineCap = 'round'
    paint()
    writeFileSync(join(dir, id + '.png'), ctx.canvas.toBuffer('image/png'))
    parts.push({
      id,
      path: template + '-source/' + id + '.png',
      pivot: [x, y],
      license: 'original / MZ demo',
      ...meta,
    })
  }
  function grad(h, ...colors) {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
    return g
  }
  function path(d, c, l = 0, line = ink) {
    const a = new Path2D(d)
    if (c) {
      ctx.fillStyle = c
      ctx.fill(a)
    }
    if (l) {
      ctx.lineWidth = l
      ctx.strokeStyle = line
      ctx.stroke(a)
    }
  }
  function oval(x, y, rx, ry, c, line = 0, stroke = ink) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    ctx.fillStyle = c
    ctx.fill()
    if (line) {
      ctx.lineWidth = line
      ctx.strokeStyle = stroke
      ctx.stroke()
    }
  }
  function mirror(fn) {
    for (const s of [1, -1]) {
      ctx.save()
      ctx.scale(s, 1)
      fn()
      ctx.restore()
    }
  }
  const clips = {}
  function clip(name, times, values, locks = [], events = []) {
    const tracks = {}
    for (const [k, seq] of Object.entries(values)) tracks[k] = times.map((t, i) => [t, seq[i]])
    clips[name] = { duration: times.at(-1), tracks, events, locks }
  }
  if (template === 'knight') {
    for (const id of ['back', 'fore', 'shoulder', 'elbow', 'thigh', 'shin', 'far', 'calf']) {
      const dark = ['far', 'calf', 'back', 'fore'].includes(id)
      layer(id, 36, 66, 18, 13, () => {
        path('M6 12 Q18 -3 30 12 L27 53 Q19 66 9 53Z', dark ? '#28334b' : '#374567', 3)
        path(
          'M5 10 Q17 -4 31 10 L32 28 L19 35 L4 28Z',
          grad(32, dark ? steel : '#eefbff', dark ? '#394567' : steel),
          3
        )
        path('M7 15 L18 21 L29 15 M10 43 H26', null, 3, dark ? steel : gold)
        oval(18, 51, 6, 6, dark ? steel : ice, 2)
      })
    }
    for (const id of ['foot', 'heel'])
      layer(id, 44, 29, 14, 17, () => {
        path('M5 4 H23 L27 13 Q41 14 41 24 H3Z', id === 'heel' ? '#374560' : steel, 4)
        path('M7 19 H36', null, 3, gold)
      })
    layer('coat', 90, 70, 46, 16, () => {
      path('M21 6 L69 6 L84 51 L58 45 L47 63 L32 47 L4 60 Z', grad(60, '#871e3c', coral), 4)
      path('M11 53 L33 42 L47 57 L58 39 L78 45', null, 3, gold)
    })
    layer('chest', 68, 78, 33, 62, () => {
      path('M6 15 Q30 -1 62 17 L55 60 L33 72 L12 61Z', grad(68, '#fffbea', ice, steel), 4)
      path('M13 34 L33 48 L58 31 L55 44 L34 59 L14 47Z', steel)
      path('M9 56 L55 52 L56 63 L11 67Z', ink)
      path('M27 14 L34 26 L44 16 L35 40Z', gold, 2)
    })
    layer('head', 116, 95, 65, 75, () => {
      path('M61 63 Q35 59 6 79 L21 63 L5 59 Q35 44 61 52Z', coral, 3)
      path(
        scout ? 'M48 27 L24 5 L50 10 L65 4 L71 23Z' : 'M48 22 Q28 10 8 33 Q21 1 42 5 Q62 6 67 26Z',
        coral,
        3
      )
      path(
        'M35 60 Q25 16 66 16 Q95 15 99 41 L94 68 L71 80 L43 71Z',
        grad(80, '#faffff', ice, steel),
        4
      )
      path('M61 45 L106 36 L100 58 L73 66Z', ink, 3)
      path('M78 49 L96 46 L85 53Z', '#73ffff')
      path('M41 38 L63 46 L60 72 L42 65Z', steel, 3)
      oval(51, 51, 7, 7, gold, 3)
      path('M36 71 Q61 80 93 69 L88 82 Q67 95 39 84Z', coral, 4)
    })
    for (const id of ['iron', 'sabre']) {
      const alt = id === 'sabre',
        grip = [24, 118],
        tip = alt ? [43, 15] : [24, 4]
      layer(
        id,
        50,
        148,
        ...grip,
        () => {
          path('M19 97 H29 V141 H19Z', '#893a36', 3)
          path(
            alt ? 'M17 103 Q14 39 43 15 Q27 45 32 103Z' : 'M14 99 L16 21 L24 4 L32 21 L34 99Z',
            alt ? '#78ebdf' : '#edf9ff',
            3
          )
          path(alt ? 'M24 99 Q21 53 36 29 L28 98Z' : 'M24 10 L29 22 L31 96 H24Z', steel)
          path('M4 91 L23 98 L44 90 L45 102 L24 108 L4 102Z', gold, 3)
          oval(24, 138, 6, 6, gold, 2)
        },
        { slot: 'weapon', sockets: { grip, tip } }
      )
    }
    for (const id of ['hand', 'fist'])
      layer(id, 28, 28, 14, 14, () => {
        oval(14, 14, 11, 11, steel, 3)
        path('M7 11 L18 7 M9 16 L21 12', null, 3, ice)
      })
    const planted = [
      ['foot', 0, 1200, 166, 250],
      ['heel', 0, 1200, 106, 250],
    ]
    clip(
      'idle',
      [0, 600, 1200],
      {
        'hip.y': [0, 4, 0],
        'hand.y': [0, 6, 0],
        'hand.r': [32, 39, 32],
        'tail.x': [0, -6, 0],
        'coat.ffd': [0, 0.45, 0],
      },
      planted
    )
    clip(
      'run',
      [0, 120, 240, 360, 480, 600, 720, 840, 960],
      {
        'hip.y': [3, -5, 2, 6, 3, -5, 2, 6, 3],
        'chest.r': Array(9).fill(16),
        'foot.x': [0, -25, -55, -74, -81, -62, -20, 5, 0],
        'foot.y': [0, -14, -8, -22, -31, -50, -36, -17, 0],
        'heel.x': [-21, -2, 40, 65, 60, 35, 5, -14, -21],
        'heel.y': [-31, -50, -36, -17, 0, -14, -8, -22, -44],
        'hand.x': [-37, -22, 0, 7, 9, 7, 0, -22, -37],
        'hand.r': [60, 55, 44, 39, 35, 39, 44, 55, 60],
        'fist.x': [72, 55, 32, 10, 0, 10, 32, 55, 72],
        'tail.x': [-15, -22, -16, -10, -15, -22, -16, -10, -15],
        'coat.ffd': [1, 0.7, 0.4, 0.6, 1, 0.7, 0.4, 0.6, 1],
      },
      [
        ['foot', 0, 40, 166, 250],
        ['heel', 480, 520, 166, 250],
      ]
    )
    for (const [name, angle, x, y, lean] of [
      ['slash', [-65, -87, 83, 126], [-39, -56, 5, 0], [-21, -36, -14, 1], 17],
      ['rise', [96, 131, 43, -12], [6, -4, 8, -21], [16, 26, -36, -45], -8],
      ['heavy', [-42, -87, 99, 133], [-26, -54, 7, 0], [-74, -78, 7, 28], 23],
    ]) {
      const hit = name === 'heavy' ? 480 : 320
      const wrap = seq => [0, ...seq, 0]
      clip(
        name,
        [0, hit / 2, hit - 120, hit, hit + 120, hit + 400],
        {
          'hip.y': [0, 7, 6, 9, 8, 0],
          'hip.x': [0, -4, -4, 7, 6, 0],
          'chest.r': [0, -12, -10, lean, lean * 0.8, 0],
          'hand.r': [32, ...angle, 32],
          'hand.x': wrap(x),
          'hand.y': wrap(y),
          'fist.x': [0, 8, 8, 17, 15, 0],
          'tail.x': [0, 8, 6, -15, -18, 0],
          'coat.ffd': [0, 0.2, 0.3, 0.45, 0.2, 0],
        },
        planted,
        [{ name: 'hit', tick: hit, expected: hit }]
      )
    }
  }
  if (template === 'mira') {
    const plum = '#342446',
      violet = '#705391',
      skin = '#ffdfcf',
      rose = '#bd5364',
      teal = '#26beb8'
    layer('hair', 900, 970, 450, 187, () => {
      path(
        'M70 895 Q161 775 104 538 Q-18 25 444 8 Q790 0 796 369 Q766 682 881 813 Q780 790 749 712 Q752 850 814 895 Q666 894 636 783 L319 921 Q173 924 158 782Z',
        grad(946, plum, violet, '#3b345f', '#7dcfca'),
        9,
        plum
      )
      ctx.translate(450, 0)
      mirror(() => {
        path(
          'M-310 285 Q-412 415 -289 650 Q-247 766 -355 878 Q-206 780 -243 642 Q-335 430 -310 285',
          '#9879ae'
        )
        path('M-365 473 Q-339 570 -378 762', null, 6, '#cc9dbd')
      })
    })
    layer('body', 920, 460, 460, 310, () => {
      path(
        'M341 8 Q355 157 280 156 Q59 183 12 448 H909 Q869 178 633 157 Q560 142 579 8Z',
        grad(215, '#c46772', skin),
        8,
        plum
      )
      path(
        'M12 454 Q19 235 235 166 L460 322 L682 166 Q882 226 909 454Z',
        grad(451, '#624683', '#293052', '#16182e'),
        10,
        plum
      )
      ctx.translate(460, 0)
      mirror(() => {
        path(
          'M-425 360 L-359 202 L-289 206 L-192 95 L-26 332 L-180 268 L-121 349 L-307 288Z',
          '#f5f1da',
          8,
          plum
        )
        path('M-300 201 L-192 113 L-57 302', null, 8, gold)
        path('M-114 156 Q-88 228 0 228', null, 18, plum)
      })
      path('M0 255 L49 318 L0 395 L-49 318Z', teal, 10, gold)
    })
    layer('head', 680, 662, 340, 491, () => {
      oval(67, 374, 54, 78, '#efa592', 8, plum)
      oval(613, 374, 54, 78, '#efa592', 8, plum)
      path(
        'M65 270 Q40 17 340 17 Q640 17 615 270 L594 418 Q570 538 370 612 Q340 623 310 612 Q107 539 86 418Z',
        grad(628, '#e79183', skin, '#ffebd9'),
        8,
        plum
      )
      for (const x of [162, 518]) {
        const g = ctx.createRadialGradient(x, 437, 0, x, 437, 80)
        g.addColorStop(0, '#ff878d99')
        g.addColorStop(1, '#ff878d00')
        oval(x, 437, 80, 75, g)
      }
    })
    layer('face', 530, 316, 265, 150, () => {
      ctx.translate(265, 0)
      mirror(() => {
        path('M-219 63 Q-164 22 -81 59 Q-165 41 -219 75Z', plum)
        for (let i = 0; i < 4; i++) path('M' + (-195 + i * 18) + ' 212 l-8 15', null, 4, '#ef9291')
      })
      path('M2 193 L-9 223 L8 227', null, 5, '#dc998b')
      oval(6, 205, 6, 8, '#fffbec')
    })
    layer('eyes', 500, 138, 250, 69, () => {
      ctx.translate(250, 0)
      mirror(() => {
        path('M-222 49 Q-136 0 -62 73 Q-103 136 -190 102Z', '#fffbef')
        oval(-142, 69, 45, 50, plum)
        oval(-142, 69, 38, 46, grad(114, '#191537', '#155778', '#46e2c6'))
        oval(-142, 58, 19, 31, ink)
        oval(-162, 46, 15, 13, 'white')
        oval(-121, 84, 7, 7, 'white')
        path(
          'M-58 78 Q-106 9 -199 53 L-219 75 L-241 26 L-212 38 L-226 15 L-188 29 Q-97 3 -58 78Z',
          plum
        )
        path('M-193 96 Q-183 109 -156 110', null, 5, plum)
      })
    })
    layer('closed', 500, 138, 250, 69, () => {
      ctx.translate(250, 0)
      mirror(() => {
        path('M-61 65 Q-141 101 -229 55 L-206 75 L-221 72 Q-152 114 -61 65Z', plum)
        path('M-203 74 L-222 64 M-184 80 L-199 68', null, 5, plum)
      })
    })
    layer('mouth', 186, 98, 93, -102, () => {
      path('M32 43 Q93 46 154 43 Q95 83 32 43Z', '#e38382')
      path('M32 43 Q93 49 154 43', null, 7, rose)
      oval(93, 70, 15, 4, 'white')
    })
    layer('fringe', 826, 786, 413, 577, () => {
      const g = grad(773, '#282240', '#735484', '#493861', '#65c6c3')
      path(
        'M135 760 Q-72 165 240 58 Q442 -43 623 68 Q870 197 697 763 Q701 565 650 363 Q531 277 486 159 Q460 274 291 376 Q334 297 312 233 Q282 321 164 386 Q123 573 135 760Z',
        g,
        9,
        plum
      )
      path(
        'M75 329 Q95 158 242 108 Q134 189 119 327 L104 274Z M208 216 Q274 101 417 80 L365 98 L383 105 Q282 128 208 216 M516 115 Q629 134 678 259 L630 215 L638 241Z',
        '#a789bb'
      )
      path(
        'M479 136 Q448 285 345 336 M154 395 Q215 351 258 246 M540 138 Q562 261 672 330',
        null,
        7,
        plum
      )
      path('M133 304 Q78 527 113 679 M670 357 Q755 486 696 710', null, 9, '#be9fc3')
    })
    layer('jewel', 185, 346, -201, 324, () => {
      path('M87 26 L103 83 L162 104 L105 119 L86 191 L67 119 L9 104 L67 84Z', gold, 6, plum)
      path('M87 63 L109 104 L87 154 L64 104Z', teal, 5, 'white')
      path('M126 119 L133 237', null, 5, gold)
      path('M133 211 Q188 304 133 318 Q82 302 133 211Z', teal, 6, gold)
    })
    clip('smile', [0, 320, 400, 480, 800, 1160, 1440, 1760, 2000], {
      'body.y': [0, -7, -9, -11, -17, -13, -8, -3, 0],
      'head.r': [0, -3, -4, -5, -6, 0, 5, 3, 0],
      'face.x': [0, -18, -23, -29, -34, 0, 36, 20, 0],
      'strand.x': [0, 0, 9, 17, 32, 10, -28, -32, 0],
      'eyes.ffd': [0, 0, 1, 0, 0, 0, 0, 0, 0],
      'lid.y': [0, 0, 0, 0, 13, 9, 3, 0, 0],
      'lip.y': [0, 0, -1, -3, -10, -8, -3, 0, 0],
      'mouth.ffd': [0, 0, 0.05, 0.2, 0.55, 0.7, 0.5, 0.1, 0],
      'hair.ffd': [0, 0.08, 0.16, 0.22, 0.3, 0.18, 0.22, 0.1, 0],
    })
  }
  if (template === 'drop') {
    layer('body', 190, 154, 95, 150, () => {
      path(
        'M6 115 Q9 83 37 64 Q66 44 92 6 Q94 3 99 7 Q121 47 151 61 Q181 79 184 115 Q187 147 96 148 Q3 147 6 115Z',
        grad(150, '#d8ffc6', '#57ead1', '#12a7bf', '#4552b3'),
        4,
        '#172c65'
      )
      path('M15 118 Q38 141 99 130 Q157 138 177 111 Q159 144 97 142 Q28 142 15 118', '#93ffde')
      oval(65, 61, 14, 9, '#ffffffd9')
      oval(82, 46, 6, 6, 'white')
      oval(150, 113, 13, 8, '#94f9dc99')
      oval(166, 101, 5, 5, '#b3ffdc')
    })
    layer('face', 106, 48, 53, 24, () => {
      for (const x of [24, 82]) {
        oval(x, 20, 6, 11, ink)
        oval(x - 1, 16, 2, 3, 'white')
        oval(x, 35, 10, 4, '#ffa08e')
      }
      path('M43 26 Q53 40 63 26', null, 4, ink)
    })
    clip(
      'bounce',
      [0, 160, 320, 440, 560, 640, 720, 840, 960, 1080, 1200],
      {
        'body.y': [0, 0, -41, -59, -34, 0, 0, 0, 0, 0, 0],
        'crown.y': [0, 32, -18, -2, -18, 37, 14, -5, 26, -4, 0],
        'face.y': [0, 15, -10, 0, -6, 24, 6, -2, 12, -3, 0],
        'crown.x': [0, 0, 5, 0, -4, 0, 0, 0, 35, -12, 0],
        'face.x': [0, 0, 3, 0, -2, 0, 0, 0, 17, -5, 0],
        'face.r': [0, 0, 4, 0, -5, 0, 0, 0, 12, -5, 0],
        'body.ffd': [0, 0.55, -0.29, -0.02, -0.25, 0.4, 0.26, -0.1, 0.63, -0.1, 0],
      },
      [],
      [
        { name: 'land', tick: 640 },
        { name: 'hit', tick: 960 },
      ]
    )
  }
  const input = { template, parts, clips }
  writeFileSync(join(root, template + '.json'), JSON.stringify(input, null, 2))
  return input
}
