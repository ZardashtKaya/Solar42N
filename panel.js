// Panel coordinates follow the 42N's 495 × 320 mm faceplate.
const $ = (s) => document.querySelector(s)
const panel = $('#panel'),
  controls = {},
  defaults = {}
const keys = "ASDFGHJKL;'\\"
const ink = '#181816',
  paper = '#f4f1e8',
  red = '#c42925'
const colors = {
  blue: '#137fb6',
  green: '#08794f',
  orange: '#cf522d',
  red: '#b82832',
  pan: '#bfd2d5',
  vol: '#38404a',
  cream: '#f2e4a2',
  black: '#242526',
}
const rect = (x, y, w, h, c = 'none', r = 0, s = 'none', sw = 1.5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" stroke="${s}" stroke-width="${sw}" fill="${c}"/>`
const dot = (x, y, r, c, s = 'none', w = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`
const path = (d, c = ink, w = 1.6, fill = 'none') =>
  `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="${fill}"/>`
const label = (x, y, t, size = 13, c = ink, extra = '') =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="bold" fill="${c}" ${extra}>${t}</text>`
const group = (x, y, s, extra = '') => `<g transform="translate(${x} ${y})" ${extra}>${s}</g>`
const use = (id, x = 0, y = 0, scale = 1) =>
  `<use href="#${id}" transform="translate(${x} ${y}) scale(${scale})"/>`
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
const gradient = (id, colors, radial = false) => {
  const kind = radial ? 'radialGradient' : 'linearGradient'
  return `<${kind} id="${id}" ${radial ? 'cx="35%" cy="20%" r="82%"' : 'x2="38%" y2="96%"'}>${colors
    .split(' ')
    .map(
      (c, i, a) =>
        `<stop offset="${i / (a.length - 1)}" stop-color="#${c.slice(0, 6)}" stop-opacity="${c.length > 6 ? parseInt(c.slice(6), 16) / 255 : 1}"/>`,
    )
    .join('')}</${kind}>`
}
let svg = `<defs>
${gradient('metal', '504f4c fdfbf6 aaaaac 3c3c3d d2d1cb 615d58 fffef6 4c4b46')}
${gradient('rim', 'f7f7f5 878581 383838 0a0b0c 646563')}
${gradient('rubber', '57595c 282a2e 141619 08090a 08090a', true)}
${gradient('shade', 'ffffff37 ffffff0e 00000008 00000047', true)}
${gradient('shadow', '000000eb 000000b0 00000073 00000030 00000000', true).replace('35%', '50%').replace('20%', '50%').replace('82%', '50%')}
${gradient('lens', 'ffffff e4edf1 cbd5dd a4b0bd 76838e', true)}
${gradient('gold', 'b39a57 fceda4 9c7a3d e8cf81')}
${gradient('pad', '4b4b49 252526 1c1c1d 101010')}
${gradient('key', '4a4a4b 373638 272627', true)}
${gradient('sun', 'ffefb9 e1bd73 b58e4c fce7a2')}
<g id="screw">${dot(1, 2, 11, '#0003') + dot(0, 0, 10, 'url(#rim)') + dot(0, 0, 9, 'url(#rubber)') + path('M-4 0H4M0 -4V4', '#000', 2.5)}</g>
<g id="socket">
${dot(2, 3, 16, '#0002')}
${path('M-15 0l7.5 -13h15l7.5 13-7.5 13h-15z', '#474744', 1, 'url(#metal)')}
${dot(0, 0, 12, 'url(#rim)', '#393934') + dot(0, 0, 10, 'url(#metal)') + dot(0, 0, 8, '#101012', '#555') + dot(0, 2, 6, '#020203')}
</g>
<g id="led">${dot(0.5, 1, 6.5, '#0002') + dot(0, 0, 5.8, 'url(#rim)') + dot(0, 0, 4.7, 'currentColor') + dot(-1.4, -1.8, 1.6, '#ffffff73')}</g>
<g id="button">${dot(1, 3, 13, '#0003') + dot(0, 0, 12, ink) + dot(0, -2, 11, 'url(#rubber)', '#000')}</g>
<g id="knobBase">
<ellipse cx="6" cy="10" rx="30" ry="28" fill="url(#shadow)"/>
${dot(0, 1, 20, '#080809') + dot(0, -2, 19.7, 'url(#rubber)')}
${rep(32, (i) => `<path transform="rotate(${11.25 * i})" d="M0 -18v-2" stroke="#000" stroke-width="1.8"/>`)}
${dot(0, -3, 18, 'url(#rim)') + dot(0, -3, 17.3, 'currentColor') + dot(0, -3, 17.3, 'url(#shade)')}
</g>
<g id="tiny">
${dot(2, 4, 14, '#0003') + dot(0, 1, 13, 'url(#rim)') + dot(0, -1, 12, 'url(#rubber)') + dot(0, -5, 10, 'url(#rubber)') + dot(-3, -8, 2, '#fff4')}
</g>
<g id="switch">
${dot(0, 2, 9, '#0003') + dot(0, 0, 8, 'url(#metal)', ink) + dot(0, 0, 5.5, '#121212')}
</g>
<g id="lever">
${rect(-3, -12, 6, 14, 'url(#metal)', 2, '#444', 0.7) + dot(0, -12, 4.5, 'url(#metal)', '#373634')}
</g>
<g id="plate">
${rect(-34, -88, 68, 176, '#050606', 4) + rect(-33, -87, 66, 174, 'url(#rim)', 4) + rect(-32, -86, 64, 172, '#e4e6db', 3) + rect(-27, -80, 54, 160, '#141517', 1)}
${rep(19, (i) => rect(-26, -77 + i * 8.4, 52, 2.6, i % 2 ? 'url(#gold)' : '#e4e4d9', 0.6))}
</g>
</defs>`
const txt = (...args) => (svg += label(...args))
const box = (x, y, w, h) => (svg += rect(x, y, w, h, 'none', 6, ink, 1.7))
const line = (...args) => (svg += path(...args))
function strip(x, y, w, t, h = 17) {
  svg += rect(x, y, w, h, ink, 4) + label(x + w / 2, y + h - 3.4, t, t.length > 10 ? 11.7 : 12.5, paper)
}
function side(x, y, h, t) {
  svg += group(x, y, rect(0, 0, 15, h, ink, 2) + label(-h / 2, 12, t, 12, paper, 'transform="rotate(-90)"'))
}
function widget(id, type, x, y, name, body, r, init, props = {}) {
  controls[id] = { type, x, y, name, r, ...props }
  if (init !== undefined) defaults[id] = init
  const target =
    typeof r === 'number' ? dot(0, 0, r, 'transparent') : rect(-r[0] / 2, -r[1] / 2, ...r, 'transparent', 4)
  const role = type === 'knob' ? 'slider' : 'button'
  svg += group(
    x,
    y,
    body + target.replace(' ', ' class="target" '),
    `data-id="${id}" data-type="${type}" tabindex="0" role="${role}" aria-label="${name}"`,
  )
}
function knob(id, x, y, name, color, v = 0.5, r = 20, ticks = 0, steps = 0) {
  const tiny = color === 'tiny',
    k = r / (tiny ? 13 : 20)
  let body = ''
  if (ticks)
    body += rep(
      ticks,
      (i) =>
        `<path transform="rotate(${-135 + (270 * i) / (ticks - 1)})" d="M0 -${r + 2}v-${i % 2 ? 3 : 6}" stroke="${ink}" stroke-width="2"/>`,
    )
  const tick = tiny
    ? dot(0, -12, 2.3, '#eee')
    : rect(-1.6, -20, 3.2, 13, ['pan', 'cream'].includes(color) ? ink : '#f7f6ed', 0.7)
  body += `<g transform="scale(${k})" color="${colors[color]}">${use(tiny ? 'tiny' : 'knobBase')}<g class="needle">${tick}</g></g>`
  widget(id, 'knob', x, y, name, body, r + 5, v, { steps, tiny })
}
function button(id, x, y, name, v = 0, style = 'push', n = 2) {
  const toggle = style === 'switch'
  widget(
    id,
    'button',
    x,
    y,
    name,
    toggle
      ? use('switch') + `<g class="lever">${use('lever')}</g>`
      : use('button') + dot(0, -2, 5.5, '#ff6147').replace(' ', ' class="lit" '),
    toggle ? [24, 34] : 14,
    v,
    { n },
  )
}
function jack(id, x, y, name, out = false, s = 0.94) {
  widget(
    id,
    'jack',
    x,
    y,
    name,
    use('socket', 0, 0, s) + dot(0, 0, 16, 'none', out ? '#b72120' : '#202020', 3).replace(' ', ' class="ring" '),
    17,
    undefined,
    { out },
  )
}
function light(id, x, y, c = '#ff3420', scale = 1) {
  svg += `<g id="led-${id}" data-light="${c}" color="#59281e">${use('led', x, y, scale)}</g>`
}
function hint(x, y, t) {
  svg += group(x, y, rect(-15, -15, 30, 30, '#171717', 5, '#ebe6d8') + label(0, 6, t, 17, 'white'), 'class="hint"')
}
function panelTop() {
  txt(61, 35, 'EXT.', 13)
  txt(61, 49, 'AUDIO', 13)
  widget('external', 'action', 60, 36, 'Load external audio file', '', [66, 46])
  txt(119, 36, 'R')
  txt(195, 36, 'L')
  txt(157, 54, 'WET OUT')
  line('M106 41q0 6 8 6h10m65 0h11q7 0 7-6')
  txt(1617, 37, 'POWER    12V DC   ⊖⊙⊕', 13)
  line('M1542 40q0 6 6 6h137q6 0 6-6')
  widget('supply', 'action', 1618, 36, 'Power', '', [155, 50])
  // Custom lettering for the front-panel silkscreen.
  svg += `<g fill="none" stroke="${ink}" stroke-width="11" stroke-linejoin="round">
  <path d="M94 104H57Q44 104 44 116Q44 125 54 128L80 136Q91 139 91 150Q91 162 78 162H38
  M135 104Q109 104 109 130V136Q109 162 135 162H141Q167 162 167 136V130Q167 104 141 104Z
  M187 99V158Q187 162 191 162H237L262 105Q265 99 268 105L295 165M245 144H284
  M312 167V109Q312 104 317 104H345Q362 104 362 121Q362 138 345 138H333L362 165"/>
  <path stroke="${red}" d="M443 167V105Q443 99 437 105L402 144Q398 150 405 150H458M469 104H498Q512 104 512 117Q512 126 504 131L472 156Q466 162 473 162H515"/>
  <path stroke-width="6" d="M528 131V103Q528 99 532 103L549 127Q553 131 553 127V98"/></g>`
  txt(1424, 127, 'AMBIENT', 40, ink, 'letter-spacing="8" textLength="246" lengthAdjust="spacingAndGlyphs"')
  txt(1424, 163, 'MACHINE', 40, ink, 'letter-spacing="6" textLength="246" lengthAdjust="spacingAndGlyphs"')
  svg += dot(1319, 90, 2.6, ink)
  line('M1446 90h23', ink, 3)
}
function classic(x, d) {
  const p = 'd' + d,
    name = 'Drone ' + d + ' · '
  box(x, 183, 276, 214)
  side(x, 183, 118, 'MOD   TUNE   MUTE')
  side(x, 304, 92, 'GATE   HOLD')
  line(`M${x} 301h135q6 0 6 6v77q0 6 6 6h27q5 0 5-6v-77q0-6 6-6h42q6 0 6-6V183M${x + 45} 301v96`)
  for (let i = 0; i < 5; i++) {
    const a = x + 28 + i * 44,
      b = p + i
    if (i) svg += `<path d="M${a - 22} 185v114" stroke="#363332" stroke-dasharray="1.5 3"/>`
    txt(a, 194, i + 1, 11)
    svg += rep(24, (j) => rect(a - 4, 221 + j * 2.25, 8, 1.2, ink))
    button(b + 'mute', a, 209, name + 'Mute ' + (i + 1))
    knob(b + 'tune', a, 246, name + 'Oscillator ' + (i + 1), 'tiny', 0.5, 14)
    button(b + 'mod', a, 287, name + 'Modulate ' + (i + 1))
    txt(x + 228 + i * 10, 237, i + 1, 10)
  }
  svg += rect(x + 221, 190, 54, 38, ink, 2)
  for (let i = 0; i < 5; i++)
    svg += rect(x + 224 + i * 10, 196, 8, 25, '#fc301b', 0.6).replace(' ', ' id="bank-' + p + i + '" ')
  knob(p + 'volt', x + 247, 268, name + 'Voltage', 'blue', 1, 19, 11)
  txt(x + 247, 302, 'VOLT', 12)
  const cx = x + 224
  widget(
    p + 'eye',
    'eye',
    cx,
    353,
    name + 'Photo sensor · drag to shade',
    dot(1, 2, 41, '#0003') +
      dot(0, 0, 40, 'url(#rim)') +
      dot(0, 0, 38, 'url(#lens)', ink, 2) +
      rep(3, (i) =>
        rep(6 + i * 4, (j) => {
          const a = (2 * Math.PI * j) / (6 + i * 4) + i
          return dot(
            (12 + i * 10) * Math.cos(a),
            (12 + i * 10) * Math.sin(a),
            5 + i,
            '#ffffff18',
            '#526b841f',
            1.2,
          )
        }),
      ) +
      dot(0, 0, 37, '#202a42').replace(' ', ' class="shade" '),
    40,
    0.7,
  )
  strip(x + 254, 380, 22, d)
  envelope(x, p, name, 322, 374)
  knob(p + 'cv', x + 160, 324, name + 'Modulation amount', 'tiny', 0.52, 14)
  txt(x + 161, 352, 'CV▼', 12)
  jack(p + 'in', x + 160, 374, name + 'Modulation in')
}
function envelope(x, p, name, y, v) {
  button(p + 'hold', x + 28, y, name + 'Hold')
  light(p + 'env', x + 28, y + 22, '#ffb523')
  jack(p + 'gate', x + 28, v, name + 'Gate in')
  knob(p + 'att', x + 72, y + 1, name + 'Attack', 'tiny', 0.32, 14)
  knob(p + 'rls', x + 116, y + 1, name + 'Release', 'tiny', 0.53, 14)
  txt(x + 72, y + 30, 'ATT', 12)
  txt(x + 116, y + 30, 'RLS', 12)
  jack(p + 'env', x + 116, v, name + 'Envelope out', true)
  txt(x + 94, v + 19, 'env ◢', 11, red)
  txt(x + 28, v + 21, '▲', 9)
  if (y === 322) txt(x + 70, v + 6, '⊙', 21)
}
function noise(x, d) {
  const p = 'd' + d,
    name = 'Drone ' + d + ' · '
  box(x, 401, 276, 222)
  strip(x + 194, 401, 82, 'DRONE ' + d)
  txt(x + 24, 417, 'LFO', 12)
  txt(x + 64, 423, '1 : 10', 10)
  for (const [i, t] of ['rate', 'mod', 'divider', 'PITCH'].entries()) {
    const a = x + 28 + 72 * i
    knob(p + t.toLowerCase(), a, 462, name + t, 'blue', [0.28, 0.22, 0.15, 0.45][i], 19, 11)
    txt(a, 495, t)
    if (i < 3) {
      button(
        p + ['slow', 'fm', 'am'][i],
        a + 36,
        436,
        name + ['Rate ÷ 10', 'Frequency modulation', 'Amplitude modulation'][i],
        i === 0 ? 1 : 0,
      )
      line('M' + a + ' 433q10-12 23-5l-5-5', red, 1.2)
    }
  }
  txt(x + 151, 424, 'fm')
  txt(x + 224, 424, 'am')
  button(p + 'low', x + 210, 490, name + 'Low range', 1)
  txt(x + 211, 511, 'hi / low', 12)
  jack(p + 'lfo', x + 64, 502, name + 'Pulse out', true)
  txt(x + 81, 520, '◢', 10, red)
  jack(p + 'in', x + 137, 502, name + 'Modulation in')
  txt(x + 147, 527, '▲ cv', 11)
  line(`M${x} 524h39q6 0 6 6v92M${x + 141} 623v-40q0-6 6-6h129`)
  side(x, 524, 98, 'GATE   HOLD')
  envelope(x, p, name, 540, 592)
  txt(x + 72, 609, '⚶', 32)
  knob(p + 'noise', x + 181, 544, name + 'White noise', 'blue', 0.1, 19, 9)
  txt(x + 181, 574, 'NOISE', 12)
  strip(x + 236, 560, 40, 'S&H'.replace('&', '&amp;'))
  svg += rep(7, (i) => dot(x + 247 + 15 * Math.cos(i * 6), 535 + 17 * Math.sin(i * 3), 2 + i * 0.45, ink))
  light(p + 'sh', x + 244, 539)
  jack(p + 'sample', x + 160, 593, name + 'Sample in')
  jack(p + 'clock', x + 204, 593, name + 'Sample clock in')
  jack(p + 'sh', x + 248, 593, name + 'Sample and hold out', true)
  txt(x + 188, 619, '▲   ▲clock', 12)
  txt(x + 262, 618, '◢', 11, red)
}
function vco(x, p) {
  const name = 'VCO ' + p + ' · ',
    e = p === 'A' ? 295 : 631
  box(x, 401, 275, 222)
  strip(x + 217, 401, 58, 'VCO ' + p)
  txt(x + 141, 414, 'MORPHING', 11)
  txt(x + 141, 426, 'WAVEFORM', 11)
  txt(x + 52, 429, 'cv amt')
  txt(x + 112, 448, 'oct+3')
  txt(x + 166, 448, '−1 ⊓')
  txt(x + 111, 487, 'low')
  txt(x + 166, 487, 'sub')
  button(p + 'oct', x + 110, 464, name + 'Octave', 1, 'switch', 3)
  button(p + 'sub', x + 164, 464, name + 'Sub oscillator', p === 'A' ? 1 : 0, 'switch')
  button(p + 'exp', x + 20, 499, name + 'Exponential FM', 0, 'switch')
  txt(x + 18, 481, 'lin', 10)
  txt(x + 18, 526, 'exp', 10)
  for (const [i, k] of ['amt', 'tune', 'pwm', 'pw'].entries()) {
    const a = x + 50 + 175 * (i % 2),
      y = i < 2 ? 462 : 541
    knob(
      p + k,
      a,
      y,
      name + ['FM amount', 'Tuning', 'Pulse width modulation', 'Shape'][i],
      'green',
      [0, p === 'A' ? 0.5 : 0.502, 0.15, 0.5][i],
      21,
    )
    if (i) txt(a, y + 35, k)
    svg += `<path d="M${a - 19} ${y + 20}a28 28 0 1 1 38 0" stroke="${ink}" fill="none"/>`
    svg += dot(a - 19, y + 20, 2, ink) + dot(a + 19, y + 20, 2, ink)
  }
  knob(p + 'wave', x + 137, 540, name + 'Waveform', 'green', p === 'A' ? 0.2 : 0, 30, 0, 6)
  const waves = [
    'M-7 0q3-9 7 0t7 0',
    'M-7 3l4-6 6 6 4-6',
    'M-7-4l7 8v-8l7 8',
    'M-7 4v-8h7v8h7v-8',
    'M-7-4l14 8v-8l-14 8Z',
    'M-7 0q3-9 7 0t7 0M-7 3l4-6 6 6 4-6',
  ]
  waves.forEach((s, i) => {
    const a = ((-135 + 54 * i) * Math.PI) / 180
    svg += group(x + 137 + Math.sin(a) * 40, 540 - Math.cos(a) * 40, path(s, ink, 1.5))
  })
  line(`M${x + 165} 579q-52 10-75-17l9 3`, red, 1.2)
  for (const [i, k] of ['vo', 'cv', 'pulse', p === 'A' ? 'sync' : 'osc'].entries()) {
    jack(
      p + k,
      x + 29 + i * 73,
      593,
      name + ['Pitch in', 'FM in', 'Pulse width in', p === 'A' ? 'Hard sync in' : 'Oscillator out'][i],
      k === 'osc',
    )
    txt(x + 29 + i * 73, 619, ['1v / oct', 'cv', 'pwm', k][i], 13, k === 'osc' ? red : ink)
  }
  for (const [i, k] of ['hold', 'loop'].entries())
    button(p + k, e + 331 + i * 56, 528, name + ['Hold', 'Loop envelope'][i])
  txt(e + 302, 521, 'hold', 12)
  txt(e + 359, 524, '⋀⋀', 13)
  txt(e + 454, 519, 'envelope ' + p, 13)
  light(p + 'env', e + 444, 528, '#ffb31c')
  for (const [i, k] of ['att', 'dec', 'sus', 'rls'].entries()) {
    const a = e + 304 + i * 55
    knob(
      p + k,
      a,
      559,
      name + ['Attack', 'Decay', 'Sustain', 'Release'][i],
      'green',
      [0.23, 0.4, 0.72, 0.46][i],
      19,
    )
    txt(a, 590, 'ADSR'[i])
    line(`M${a - 18} 575a24 24 0 1 1 36 0`, ink, 1)
  }
  const ports = ['gate', 'env', 'vca', 'out']
  if (p === 'B') ports.unshift(ports.pop())
  ports.forEach((k, i) => {
    const a = e + 326 + 54 * i,
      out = ['env', 'out'].includes(k)
    jack(
      p + k,
      a,
      604,
      name + { out: 'Audio out', env: 'Envelope out', vca: 'VCA in', gate: 'Gate in' }[k],
      out,
      0.85,
    )
    txt(
      a - 13,
      608,
      { out: 'out', env: 'env', vca: 'vca', gate: 'gate' }[k],
      9.5,
      out ? red : ink,
      'style="text-anchor:end"',
    )
  })
}
function center() {
  box(573, 129, 555, 248)
  strip(795, 129, 107, 'DUAL EFFECTOR')
  box(796, 148, 108, 99)
  txt(850, 163, 'cartridge slot')
  widget(
    'cart',
    'action',
    850,
    187,
    'Change effects cartridge',
    rect(-43, -17, 86, 36, '#151514', 2) +
      rect(-40, -12, 80, 21, '#484435', 2) +
      rect(-38, -10, 76, 18, 'url(#gold)', 2) +
      '<text id="cartname" y="3" text-anchor="middle" font-size="11" font-weight="bold"></text>',
    [90, 37],
  )
  for (let i = 0; i < 3; i++) {
    const x = 599 + 83 * i,
      k = 'XYZ'[i]
    txt(x, 177, '▸ cv ' + k.toLowerCase())
    jack('fx' + k, x, 198, 'Effect ' + k + ' in')
    knob(k, x, 253, 'Effect ' + k, 'orange', [0.32, 0.41, 0.71][i], 20, 11)
    txt(x, 288, k)
  }
  for (const c of ['L', 'R']) {
    const a = c === 'L' ? 820 : 880
    button('fx' + c, a, 230, 'Program ' + c, 2, 'switch', 3)
    for (let i = 0; i < 3; i++) txt(a + (c === 'L' ? -15 : 15), 222 + 11 * i, i + 1, 10)
    knob('mod' + c, a, 272, 'Filter modulation ' + c, 'orange', 0.42, 15)
    txt(a, 301, 'MOD ' + c, 12)
    const b = c === 'L' ? 626 : 989
    button('bp' + c, b + 42, 322, 'Band-pass ' + c)
    txt(b + 42, 310, 'BP  ⌒     ⌐  LP', 11)
    knob('freq' + c, c === 'L' ? b : b + 84, 341, 'Filter cutoff ' + c, 'orange', c === 'L' ? 0.65 : 0.666, 20, 11)
    knob('res' + c, c === 'L' ? b + 84 : b, 341, 'Resonance ' + c, 'orange', 0.26, 20, 11)
    txt(b, 373, c === 'L' ? 'FREQ' : 'RES', 12)
    txt(b + 84, 373, c === 'L' ? 'RES' : 'FREQ', 12)
    const j = c === 'L' ? 750 : 950
    jack('filter' + c, j, 340, 'Filter CV ' + c)
    txt(j, 373, 'CV ' + c, 12)
  }
  svg += dot(850, 229, 10, ink)
  light('fx', 850, 229, '#7ee2a0')
  txt(933, 197, 'BLEND')
  txt(1017, 195, 'MASTER')
  txt(1017, 208, 'VOLUME')
  knob('blend', 933, 253, 'Effect blend', 'orange', 0.47, 20, 11)
  knob('master', 1017, 253, 'Master volume', 'cream', 0.67, 31, 11)
  line('M1090 175v-7a11 11 0 0 1 22 0v7M1094 167v11m14-11v11', ink, 4)
  widget('monitor', 'action', 1101, 197, 'Headphone monitor', use('socket'), 17, 0)
  knob('phones', 1101, 253, 'Headphone level', 'orange', 0.52, 20, 11)
  side(573, 297, 80, 'FILTER L')
  side(1113, 297, 80, 'FILTER R')
  svg +=
    '<path d="M572 298h154q10 0 10 10v12m228 0v-12q0-10 10-10h154M850 249v73" stroke="#444" stroke-dasharray="2 3" fill="none"/>'
  knob('dist', 790, 341, 'Distortion blend', 'orange', 0.18, 20, 9)
  txt(790, 373, 'DIST', 12)
  knob('gain', 908, 341, 'Drive gain', 'orange', 0.24, 20, 9)
  txt(908, 373, 'GAIN', 12)
  button('link', 850, 341, 'Link filters', 0)
  txt(850, 370, 'link')
  box(573, 379, 555, 126)
  const names = [
    'Drone 1',
    'Drone 2',
    'Drone 3',
    'Ext. audio',
    'VCO A',
    'VCO B',
    'Preamp',
    'Drone 4',
    'Drone 5',
    'Drone 6',
  ]
  names.forEach((n, i) => {
    const a = 599 + 55.7 * i
    if (i) svg += `<path d="M${a - 28} 380v123" stroke="#555" stroke-dasharray="1.5 3"/>`
    txt(a - 12, 389, 'PAN', 10)
    txt(a - 22, 428, 'L', 9)
    txt(a + 22, 428, 'R', 9)
    knob('pan' + i, a, 412, n + ' · Pan', 'pan', [0.27, 0.44, 0.15, 0.5, 0.35, 0.65, 0.5, 0.62, 0.8, 0.9][i], 19)
    svg += rect(a - 27.8, 434, 55.9, 13, ink)
    txt(a, 444, n.toUpperCase(), i === 3 ? 9 : 10.8, paper)
    txt(a, 457, 'VOL', 10)
    knob(
      'vol' + i,
      a,
      480,
      n + ' · Volume',
      'vol',
      [0.7, 0.66, 0.42, 0.56, 0.68, 0.56, 0.48, 0.65, 0.63, 0.41][i],
      19,
    )
    line(`M${a - 17} 496a23 23 0 1 1 34 0`, ink, 1)
  })
  box(573, 505, 241, 118)
  box(886, 505, 242, 118)
  strip(816, 505, 68, 'VOICE', 16)
  strip(816, 518, 68, 'MIXER')
  svg += rep(8, (i) => rect(817 + i * 8.8, 541, 5, 6, ink) + rect(817 + i * 8.8, 610, 5, 6, ink))
  txt(850, 578, 'ELTA', 26)
  txt(850, 600, 'MUSIC', 18)
  vco(295, 'A')
  vco(1131, 'B')
}
function bottom() {
  for (const [c, x] of [
    ['A', 16],
    ['B', 1492],
  ]) {
    box(x, 626, 193, 103)
    strip(x, 712, 193, 'LFO ' + c)
    knob('wave' + c, x + 31, 662, 'LFO ' + c + ' · Wave', 'red', 0.85, 22, 9)
    txt(x + 31, 701, '∿ wave ⊓', 12)
    jack('lfo' + c, x + 81, 661, 'LFO ' + c + ' out', true)
    light('lfo' + c, x + 81, 693, '#0dcaff')
    button('speed' + c, x + 120, 669, 'LFO ' + c + ' · Speed', 1, 'switch', 3)
    txt(x + 120, 651, '×6', 10)
    txt(x + 102, 672, '×1', 10)
    txt(x + 120, 694, '×10', 10)
    knob('rate' + c, x + 163, 662, 'LFO ' + c + ' · Rate', 'red', c === 'A' ? 0.27 : 0.37, 22, 9)
    txt(x + 163, 702, 'rate')
  }
  box(211, 626, 213, 103)
  strip(211, 712, 213, 'JOYSTICK')
  for (const [i, c] of ['X', 'Y'].entries()) {
    knob('joy' + c, 252 + i * 137, 662, 'Joystick offset ' + c, 'red', 0.5, 22, 9)
    jack('stick' + c, 320, 644 + i * 35, 'Joystick ' + c + ' out', true)
    light('stick' + c, 289 + i * 62, 661)
    txt(252 + i * 137, 701, c)
  }
  line('M265 695q28-4 40-42l-7 7m72 35q-22 1-35-11l8 1', red, 1.3)
  box(427, 626, 668, 103)
  strip(427, 712, 168, '5 STEP SEQ.   VOLTAGE')
  knob('pulser', 461, 661, 'Pulser tempo', 'red', 0.45, 22, 9)
  txt(461, 703, 'pulser')
  jack('pulse', 524, 644, 'Pulser out', true)
  jack('clock', 524, 680, 'External clock in')
  txt(524, 704, 'clock', 12)
  button('stages', 570, 661, 'Sequence length', 1, 'switch', 3)
  txt(570, 699, 'stages', 12)
  txt(570, 645, '4', 11)
  txt(586, 665, '5', 11)
  txt(570, 684, '3', 11)
  for (let i = 0; i < 5; i++) {
    const a = 621 + 84 * i
    knob('step' + i, a, 662, 'Step ' + (i + 1) + ' · Voltage', 'red', [0.2, 0.25, 0.31667, 0.2, 0.4][i], 22, 9)
    txt(a, 701, 'step ' + (i + 1))
    button('gate' + i, a + 41, 671, 'Step ' + (i + 1) + ' · Gate', 1, 'switch')
    txt(a + 41, 696, 'gate', 10)
    light('step' + i, a + 41, 645)
  }
  svg += rep(56, (i) => rect(599 + i * 8.8, 714, 4, 13, ink))
  jack('seq', 1054, 645, 'Sequence CV out', true)
  txt(1031, 637, 'cv', 12, red)
  jack('seqgate', 1054, 680, 'Sequence gate out', true)
  txt(1028, 700, 'gate', 12, red)
  box(1098, 626, 123, 103)
  strip(1098, 712, 123, 'PREAMP')
  widget('input', 'action', 1117, 662, 'Load preamp audio file', use('socket'), 17)
  txt(1117, 694, 'ext.', 12)
  txt(1117, 707, 'source', 12)
  knob('pre', 1166, 662, 'Preamp gain', 'red', 0.34, 22, 9)
  txt(1166, 701, 'gain')
  light('pre', 1209, 662, '#11ceff')
  svg += rect(1203, 685, 9, 14, ink, 4)
  line('M1200 692q0 10 8 10t8-10m-8 10v5', ink, 2)
  box(1224, 626, 265, 103)
  strip(1224, 712, 265, 'ENVELOPE FOLLOWER')
  knob('rise', 1250, 662, 'Follower attack', 'red', 0.22, 21, 9)
  txt(1250, 703, 'attack')
  knob('fall', 1334, 662, 'Follower release', 'red', 0.4, 21, 9)
  txt(1334, 703, 'release')
  light('follow', 1380, 662)
  light('trigger', 1433, 662, '#9afb58')
  jack('follow', 1406, 662, 'Follower CV out', true)
  jack('trigger', 1459, 662, 'Follower gate out', true)
  txt(1407, 703, 'env', 13, red)
  txt(1460, 703, 'gate', 13, red)
  svg += rep(13, (i) => rect(1278 + i * 2.25, 696 - 8 * Math.sin(i / 4), 1.4, 16 * Math.sin(i / 4), ink))
}
function keyboard() {
  txt(433, 760, 'MICROTONAL  DRONE  SYNTHESIZER', 13.5)
  txt(1308, 762, 'COΛAP', 19)
  txt(1364, 762, '42N', 19, red)
  svg += rect(283, 781, 1134, 276, '#121315', 2, '#373637', 2)
  for (let i = 0; i < 5; i++) for (let y of [768, 1072]) svg += use('screw', 297 + i * 277, y, 0.92)
  for (let i = 0; i < 12; i++) {
    const x = 329 + 83.5 * i + (i >= 6 ? 123 : 0),
      y = 929 + [0, -26, -51, -26, 0, 25][i < 6 ? i : 11 - i]
    widget(
      'key' + i,
      'plate',
      x,
      y,
      'Plate ' + (i + 1) + ' · ' + keys[i],
      use('plate') + rect(-32, -86, 64, 172, '#ffb44e66', 3, '#ffcd7b', 4).replace(' ', ' class="lit" '),
      [69, 180],
    )
    hint(x, y + 52, keys[i])
  }
  for (const [i, k] of ['keyclock', 'vo', 'left', 'right', 'pressure', 'reset'].entries()) {
    const x = [634, 677, 720, 980, 1023, 1066][i],
      y = [806, 817, 828, 828, 817, 806][i]
    jack(
      k,
      x,
      y,
      ['Keyboard clock in', 'Keyboard pitch out', 'Left gate out', 'Right gate out', 'Pressure out', 'Reset in'][
        i
      ],
      i > 0 && i < 5,
    )
    txt(x + (i < 3 ? 22 : -22), y + 4, ['◷', 'ϟ', '⊓', '⊓', '⇵', '↶'][i], 12, paper)
  }
  for (let i = 0; i < 2; i++) {
    const x = i ? 925 : 775
    widget(
      i ? 'up' : 'down',
      'action',
      x,
      842,
      'Octave ' + (i ? 'up' : 'down'),
      dot(1, 2, 18, '#111') + dot(0, 0, 16, 'url(#lens)', '#555', 2),
      19,
    )
    txt(x, 821, i ? '△' : '▽', 14, paper)
    const a = i ? 1204 : 496
    widget(
      'tri' + i,
      'plate',
      a,
      1011,
      'Manual gate ' + (i ? 'right' : 'left'),
      path('M-31 24L0-31 31 24Z', paper, 6).replace(' ', ' stroke-linejoin="round" ') +
        path('M-31 24L0-31 31 24Z', '#ffb459', 6, '#f7b24a99').replace(' ', ' class="lit" '),
      [76, 70],
    )
  }
  widget(
    'encoder',
    'action',
    850,
    841,
    'Keyboard settings · Scroll to change tempo',
    dot(0, 0, 31, 'url(#metal)') +
      dot(0, 0, 27, 'url(#rubber)') +
      group(0, -3, use('knobBase', 0, 0, 0.92), 'color="#c0372e"'),
    32,
  )
  widget(
    'display',
    'action',
    850,
    902,
    'Keyboard settings',
    rect(-44, -16, 88, 32, '#05070b', 2, '#484848') +
      rect(-41, -13, 82, 26, '#123762', 1) +
      '<text id="readout" x="0" y="5" fill="#8ae3ff" font-family="monospace" font-size="14" font-weight="bold" text-anchor="middle">KEY  72</text>',
    [89, 33],
  )
  const rays = rep(
    24,
    (i) =>
      `<path d="M-9 -40 Q-3 -46 ${i % 2 ? 0 : 5} -${i % 2 ? 52 : 61} Q6 -47 10 -40Z" fill="#edeae1" transform="rotate(${i * 15})"/>`,
  )
  widget(
    'sun',
    'plate',
    850,
    985,
    'Tap contact microphone',
    rays +
      dot(0, 0, 45, '#141516', paper, 5) +
      dot(0, 0, 36, 'none', 'url(#sun)', 3) +
      dot(0, 0, 26, 'none', paper, 2) +
      dot(0, 0, 15, 'none', 'url(#sun)', 3) +
      dot(0, 0, 6, paper) +
      dot(0, 0, 42, '#ffbf6e66').replace(' ', ' class="lit" '),
    57,
  )
  for (let i = 0; i < 4; i++) {
    svg += `<g transform="translate(128 918) rotate(${90 * i})">${path('M-8 -68L0 -84 8 -68Z', ink, 1, ink) + use('screw', 45, 56, 0.72)}</g>`
  }
  widget(
    'stick',
    'joy',
    128,
    918,
    'Joystick · Double-click to center',
    dot(0, 0, 45, 'url(#rim)') +
      dot(0, 0, 43, '#0a0a0b') +
      dot(0, 0, 39, 'url(#rubber)') +
      '<g class="handle">' +
      dot(2, 6, 36, '#0008') +
      dot(0, 0, 35, 'url(#rubber)', '#050505', 2) +
      rep(12, (i) => dot(0, 0, 12 + i * 1.7, 'none', '#0003', 1)) +
      '</g>',
    68,
  )
  defaults.stickX = defaults.stickY = 0
  txt(1568, 765, 'DRONE  VOICES', 15)
  for (let i = 0; i < 6; i++) {
    const x = i < 3 ? 1535 : 1604,
      y = 826 + (i % 3) * 92
    txt(x, y - 35, i + 1, 15)
    widget(
      'pad' + (i + 1),
      'plate',
      x,
      y,
      'Drone ' + (i + 1) + ' · Shift-click to hold',
      rect(-30, -30, 60, 61, '#101010', 3) +
        rect(-27, -28, 55, 56, 'url(#pad)', 4, '#333') +
        rect(-25, -27, 46, 47, 'url(#key)', 5, '#555', 0.7) +
        rect(-5, -27, 8, 9, '#bcb8ab', 1) +
        rect(-5, -27, 8, 9, '#ff6738', 1).replace(' ', ' class="lit" '),
      [61, 65],
    )
    hint(x, y + 3, i + 1)
  }
}
panelTop()
;[16, 295, 1132, 1411].forEach((x, i) => classic(x, [1, 2, 4, 5][i]))
noise(16, 3)
noise(1411, 6)
center()
bottom()
keyboard()
panel.innerHTML = svg + '<g id="wires"></g>'
for (const [id, c] of Object.entries(controls)) {
  c.el = $('[data-id="' + id + '"]')
  c.mark = c.el.querySelector('.lit,.lever,.ring,.needle,.shade,.handle')
}
