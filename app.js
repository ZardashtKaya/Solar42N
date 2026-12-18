const scales = {
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  Ionian: [0, 2, 4, 5, 7, 9, 11],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Phrygian: [0, 1, 3, 5, 7, 8, 10],
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Aeolian: [0, 2, 3, 5, 7, 8, 10],
  Locrian: [0, 1, 3, 5, 6, 8, 10],
  'Major blues': [0, 2, 3, 4, 7, 9],
  'Minor blues': [0, 3, 5, 6, 7, 10],
  'Major pentatonic': [0, 2, 4, 7, 9],
  'Minor pentatonic': [0, 3, 5, 7, 10],
  Folk: [0, 1, 3, 5, 7, 8, 11],
  Japanese: [0, 1, 5, 7, 8],
  Gamelan: [0, 1.5, 3.4, 7, 8.2],
  Gypsy: [0, 2, 3, 6, 7, 8, 11],
  Arabian: [0, 1, 4, 5, 7, 8, 11],
  Flamenco: [0, 1, 4, 5, 7, 10],
  'Whole tone': [0, 2, 4, 6, 8, 10],
}
const programs = {
  Cathedral: ['Shimmer', 'Octave delay', 'Space reverb'],
  Magic: ['Pitch delay', 'Reverse pitch', 'Bell delay'],
  Time: ['Delay reverb', 'Delay chorus', 'Delay vibrato'],
  Vibrotrem: ['Tremolo', 'Vibrato', 'Chorus'],
  Filter: ['Auto wah', 'HP / LP', 'Notch'],
  Vibe: ['Phaser', 'Flanger', 'Resonant flange'],
  'Pitch Shifter': ['SynthTaver', 'Octaver', 'Harmonizer'],
  Infinity: ['Resonance reverb', 'O.D.D.', 'Resonance delay'],
  'String Ringer': ['Synthetic ring', 'Ring mod', 'S&H ring mod'],
  'Syntex-1': ['Vibe synth', 'Pulse synth', 'Acid synth'],
  Orche: ['One-shot long', 'One-shot short', 'Free-run loop'],
  Digital: ['Filter DAC', 'LFO DAC', 'Envelope crusher'],
  Generator: ['FM tone', 'Ramp', 'Voice'],
}
const roots = 'C C♯ D E♭ E F F♯ G A♭ A B♭ B'.split(' ')
const note = (m) => roots[((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 1)
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
function layout(scale) {
  const s = scales[scale]
  return Array.from({ length: 12 }, (_, i) => s[i % s.length] + 12 * Math.floor(i / s.length))
}
Object.assign(defaults, {
  wires: {},
  cartL: 'Cathedral',
  cartR: 'Cathedral',
  bypassL: 0,
  bypassR: 0,
  tempo: 72,
  division: 2,
  mode: 'Keyboard',
  octave: 1,
  root: 0,
  scale: 'Minor pentatonic',
  split: 0,
  modeB: 'Keyboard',
  variation: 0,
  interval: 12,
  keyRun: 0,
  pressureMode: 'Pressure',
  pressureRise: 0.12,
  pressureFall: 0.31,
  vibDelay: 0,
  vibTouch: 0,
  glide: 0.16,
  vibrato: 0.05,
  vibRate: 4.7,
  arpHold: 0,
  direction: 'Forward',
  length: 8,
  pattern: [0, 7, 12, 15, 10, 12, 7, 3, 0, 5, 7, 14, 12, 10, 7, 5],
  gates: Array(16).fill(1),
  d3fm: 1,
  d3am: 1,
  d6am: 1,
  d6noise: 0.26,
  d6pitch: 0.27,
  d6rate: 0.43,
  d6mod: 0.52,
  d3pitch: 0.32,
  d3mod: 0.12,
  Awave: 0.2,
  Bwave: 0,
  Btune: 0.504,
})
const chordSets = [
  [
    [36, 43.04, 48, 55.06, 63],
    [32, 39, 48.03, 55, 60],
    [29, 36.03, 48, 51, 60.07],
    [31, 38, 46.06, 53, 58],
  ],
  [
    [38, 45, 52, 57.04, 65],
    [34, 41, 50, 53.09, 60],
    [31, 38, 45, 53, 58],
    [33, 40.05, 48, 55, 62],
  ],
  [
    [24, 36.04, 43, 50, 55.12],
    [25, 32.1, 39, 49, 56],
    [31, 38, 43, 50.08, 58],
    [29, 36, 44, 51, 60],
  ],
]
function factory(name, set = 0, over = {}) {
  const patch = { ...defaults, ...over }
  patch.notes = layout(patch.scale)
  chordSets[set].forEach((ch, i) =>
    ch.forEach((m, j) => (patch['d' + [1, 2, 4, 5][i] + j + 'tune'] = (m - 12 - j * 7) / 60)),
  )
  return { name, patch }
}
const presets = [
  factory('First Light', 0, { dist: 0 }),
  factory('Glass Cathedral', 1, {
    root: 2,
    scale: 'Dorian',
    cartL: 'Cathedral',
    fxL: 0,
    fxR: 1,
    X: 0.5,
    Y: 0.17,
    Z: 0.82,
    blend: 0.61,
    Bwave: 0.2,
    Aatt: 0.37,
    Batt: 0.46,
    Arls: 0.62,
    Brls: 0.67,
    wires: { filterL: 'lfoA' },
    freqL: 0.52,
    freqR: 0.51,
  }),
  factory('Deep Orbit', 2, {
    scale: 'Phrygian',
    Aoct: 2,
    Bwave: 0.4,
    freqL: 0.43,
    freqR: 0.41,
    dist: 0.57,
    gain: 0.43,
    resR: 0.52,
    cartL: 'Infinity',
    cartR: 'Infinity',
    fxL: 0,
    fxR: 0,
    Z: 0.89,
    blend: 0.54,
    wires: { filterL: 'stickX', filterR: 'stickY' },
  }),
  factory('Pulse Garden', 1, {
    root: 2,
    mode: 'Arpeggiator',
    direction: 'Pendulum',
    tempo: 106,
    scale: 'Minor pentatonic',
    Aatt: 0.04,
    Batt: 0.1,
    Arls: 0.22,
    Brls: 0.19,
    Awave: 0.6,
    Apw: 0.22,
    cartL: 'Time',
    cartR: 'Time',
    fxL: 1,
    fxR: 0,
    X: 0.49,
    Y: 0.39,
    Z: 0.56,
    wires: { Apulse: 'lfoA', filterL: 'seq' },
  }),
  factory('Solar Wind', 0, {
    scale: 'Japanese',
    d3noise: 0.67,
    d3mod: 0.44,
    d6noise: 0.73,
    d6am: 1,
    d6fm: 1,
    d6slow: 0,
    d6rate: 0.09,
    fxL: 0,
    fxR: 2,
    freqL: 0.46,
    freqR: 0.42,
    resL: 0.47,
    resR: 0.42,
    wires: { filterL: 'lfoA', filterR: 'lfoB', fxY: 'stickY', d3in: 'stickX' },
  }),
  factory('Binary Stars', 2, {
    split: 1,
    scale: 'Chromatic',
    Awave: 0.4,
    Bwave: 0.6,
    Boct: 2,
    Bpw: 0.4,
    Aatt: 0.06,
    Batt: 0.09,
    cartL: 'Vibe',
    cartR: 'Time',
    fxL: 0,
    fxR: 2,
    Z: 0.38,
    blend: 0.32,
  }),
  factory('Five Moons', 0, {
    pulser: 0.61,
    wires: { Avo: 'seq', Agate: 'seqgate', filterL: 'lfoB' },
    Aatt: 0.09,
    Arls: 0.27,
    scale: 'Aeolian',
    fxL: 1,
    fxR: 2,
    Y: 0.46,
    blend: 0.48,
  }),
  factory('Empty Patch', 0, {
    blend: 0,
    dist: 0,
    scale: 'Chromatic',
    Aatt: 0.05,
    Batt: 0.05,
    Arls: 0.22,
    Brls: 0.22,
    vibrato: 0,
    Asub: 0,
    glide: 0,
  }),
]
const library = presets.length
try {
  presets.push(...JSON.parse(localStorage.getItem('solar-patches') || '[]'))
} catch {}
let p,
  selected = 0,
  dirty = false,
  pending = null,
  toastTimer,
  tipTimer
// In the Mac app WebKit hosts only the controls. No AudioContext or worklet
// is created. The bridge carries state and gates, never PCM.
const studio = window.webkit?.messageHandlers?.studio
if (studio) {
  const button = document.createElement('button')
  button.id = 'audioOutput'
  button.title = 'Audio output'
  button.setAttribute('aria-haspopup', 'menu')
  button.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/></svg><span>Output</span><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
  button.onclick = () => {
    const { left, bottom } = button.getBoundingClientRect()
    studio.postMessage({ outputs: [left, bottom + 4] })
  }
  $('#meter').after(button)
}
let ctx,
  processor,
  port = studio,
  started = false,
  boot,
  recording = false,
  chunks = [],
  recordTime
const audioFiles = [null, null],
  downs = new Map(),
  drags = new Map()
const dialog = $('dialog'),
  sheet = $('#sheet'),
  tip = $('#tip')
function toast(t) {
  clearTimeout(toastTimer)
  $('#toast').textContent = t
  $('#toast').style.display = t ? 'block' : 'none'
  if (t) toastTimer = setTimeout(() => toast(''), 2400)
}
function gates() {
  const events = [...downs.values()]
  return {
    keys: [...new Set(events.filter((o) => o.id.startsWith('key')).map((o) => Number(o.id.slice(3))))],
    pads: ['pad1', 'pad2', 'pad3', 'pad4', 'pad5', 'pad6', 'tri0', 'tri1'].map((id) =>
      events.some((o) => o.id === id),
    ),
    pressure: events.at(-1)?.pressure || 0,
  }
}
async function prepare() {
  ctx = new AudioContext({ latencyHint: 'interactive' })
  const worklet = `${Solar.toString()}
  ${AudioBridge.toString()}
  registerProcessor('solar',class extends AudioWorkletProcessor{
    constructor(){super();this.bridge=new AudioBridge(this.port,sampleRate)}
    process(input,output){this.bridge.process(input,output[0][0],output[0][1]);return true}
  })`
  const url = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(worklet)
  try {
    await ctx.audioWorklet.addModule(url)
    processor = new AudioWorkletNode(ctx, 'solar', {
      numberOfInputs: 2,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    })
    port = processor.port
  } catch (err) {
    console.warn('Using buffered audio', err)
    const channel = new MessageChannel(),
      bridge = new AudioBridge(channel.port1, ctx.sampleRate)
    processor = ctx.createScriptProcessor(1024, 2, 2)
    const merger = ctx.createChannelMerger(2)
    merger.connect(processor)
    processor.merger = merger
    processor.onaudioprocess = ({ inputBuffer: i, outputBuffer: o }) =>
      bridge.process([[i.getChannelData(0)], [i.getChannelData(1)]], o.getChannelData(0), o.getChannelData(1))
    port = channel.port2
  }
  port.onmessage = ({ data }) => {
    if (data.wave) chunks.push(data.wave)
    else if (data.done) exportWave()
    else if (started) meters(data)
  }
  port.postMessage({ p, ...gates() })
  processor.connect(ctx.destination)
}
async function power(on = true) {
  started = on
  $('#power').setAttribute('aria-pressed', on)
  if (!on) {
    if (recording) record()
    releaseAll()
    if (studio) studio.postMessage({ power: false })
    else await ctx?.suspend()
    meters()
    return
  }
  try {
    if (studio) {
      studio.postMessage({ power: true, p, ...gates() })
      return
    }
    boot ??= prepare()
    const resume = ctx.resume()
    await Promise.all([boot, resume])
    if (!started) await ctx.suspend()
  } catch (err) {
    console.error(err)
    toast('Audio unavailable · Try opening in Chrome or Safari')
    started = false
    boot = null
    $('#power').setAttribute('aria-pressed', false)
  }
}
function post(reset = false) {
  port?.postMessage({ p, reset, ...gates() })
}
function modified() {
  if (!dirty) {
    dirty = true
    $('#current').textContent = presets[selected].name + ' *'
  }
  post()
}
function loadPatch(i) {
  releaseAll()
  selected = (i + presets.length) % presets.length
  const data = presets[selected]
  p = structuredClone({ ...defaults, ...data.patch })
  dirty = false
  $('#num').textContent = String(selected + 1).padStart(2, '0')
  $('#current').textContent = data.name
  pending = null
  Object.keys(controls).forEach(draw)
  cables()
  display()
  post(true)
}
function display(m) {
  const readout =
    m != null
      ? note(m) + '  ' + p.tempo
      : { Keyboard: p.split ? 'TWN' : 'KEY', Sequencer: 'SEQ', Arpeggiator: 'ARP' }[p.mode] + '  ' + p.tempo
  const name = p.cartL === p.cartR ? p.cartL.toUpperCase().slice(0, 10) : 'DUAL'
  if ($('#readout').textContent !== readout) $('#readout').textContent = readout
  if ($('#cartname').textContent !== name) $('#cartname').textContent = name
}
function paint(mark, active) {
  if (mark) mark.style.display = active ? '' : 'none'
}
function draw(id) {
  const c = controls[id],
    v = p[id],
    m = c.mark
  if (c.type === 'knob') {
    m.setAttribute('transform', 'rotate(' + (v - 0.5) * 270 + ' 0 ' + (c.tiny ? -5 : -3) + ')')
    c.el.setAttribute('aria-valuenow', Math.round(v * 100))
    c.el.setAttribute('aria-valuetext', value(id))
  } else if (c.type === 'button') {
    if (m.matches('.lever')) {
      const pos = c.n === 3 ? v - 1 : v ? 1 : -1
      m.setAttribute('transform', pos === 0 ? 'scale(1 .28)' : pos > 0 ? 'rotate(180)' : '')
    } else paint(m, v)
    if (c.n === 2) c.el.setAttribute('aria-pressed', !!v)
    if (id.endsWith('mute')) $('#bank-' + id.slice(0, 3)).setAttribute('fill', v ? '#544d43' : '#fc4028')
  } else if (c.type === 'joy') {
    m.setAttribute('transform', `translate(${p.stickX * 27} ${-p.stickY * 27})`)
  } else if (c.type === 'plate') {
    const on =
      [...downs.values()].some((o) => o.id === id) || (id.startsWith('pad') && p['d' + id.slice(3) + 'hold'])
    paint(m, on)
    if (id.startsWith('pad')) c.el.style.filter = on ? 'drop-shadow(0 0 5px #ff723e)' : ''
  } else if (c.type === 'jack') paint(m, pending === id)
  else if (c.type === 'eye') m.setAttribute('opacity', (1 - v) * 0.61)
}
const leds = [...panel.querySelectorAll('[data-light]')],
  meter = $('#meter').getContext('2d')
function meters({ cv = {}, step = -1, peaks = [0, 0], note: m, index = -1 } = {}) {
  for (const el of leds) {
    const k = el.id.slice(4)
    const on = k.startsWith('step') ? +k.slice(4) === step : k === 'fx' ? started : Math.abs(cv[k] || 0) > 0.1
    if (el.on === on) continue
    el.on = on
    const col = el.dataset.light
    el.setAttribute('color', on ? col : col === '#ff3420' ? '#7c2119' : '#575241')
    el.style.filter = on ? 'drop-shadow(0 0 4px ' + col + ')' : ''
  }
  meter.clearRect(0, 0, 214, 42)
  for (let i = 0; i < 2; i++) {
    meter.fillStyle = '#a5a5a3'
    meter.font = 'bold 16px sans-serif'
    meter.fillText(i ? 'R' : 'L', 0, 16 + i * 21)
    const count = (1 + Math.log10(Math.max(1e-3, peaks[i])) / 2.6) * 22
    for (let j = 0; j < 22; j++) {
      meter.fillStyle = j < count ? (j > 19 ? '#fd5643' : j > 15 ? '#ffc35e' : '#a1d785') : '#515255'
      meter.fillRect(21 + j * 8.8, 3 + i * 21, 6, 13)
    }
  }
  if (recording) $('#record span').textContent = new Date(Date.now() - recordTime).toISOString().slice(14, 19)
  display(cv.left || cv.right ? m : null)
  if (dialog.open && hasMode('Sequencer')) {
    const active = sheet.querySelector('.playing')
    const next = sheet.querySelector('[data-gate="' + index + '"]')
    if (active !== next) {
      active?.classList.remove('playing')
      next?.classList.add('playing')
    }
  }
}
function value(id) {
  const v = p[id],
    c = controls[id]
  if (/^d\d\dtune/.test(id)) {
    const m = 12 + Number(id[2]) * 7 + 60 * v - 15 * (1 - p[id.slice(0, 2) + 'volt'])
    return note(m) + ' · ' + (440 * 2 ** ((m - 69) / 12)).toFixed(2) + ' Hz'
  }
  if (/^[AB]wave/.test(id))
    return ['Sine', 'Triangle', 'Saw', 'Pulse', 'Saw morph', 'Sine morph'][Math.round(v * 5)]
  if (/^[AB]tune/.test(id)) return ((v - 0.5) * 1200).toFixed(1) + ' cents'
  if (/^freq/.test(id)) return Math.round(36 * 420 ** v) + ' Hz'
  if (/^step/.test(id)) return (v * 5).toFixed(3) + ' V'
  if (/^pan/.test(id))
    return Math.abs(v - 0.5) < 0.005 ? 'Center' : Math.round(Math.abs(v - 0.5) * 200) + (v < 0.5 ? ' L' : ' R')
  if (/^fx[LR]/.test(id)) return programs[p['cart' + id[2]]][v]
  if (id === 'stages') return [4, 5, 3][v] + ' steps'
  if (/^speed/.test(id)) return '×' + [6, 1, 10][v]
  if (/oct$/.test(id)) return ['+3', 'Normal', 'Low'][v]
  if (id === 'pulser') return (0.24 * 50 ** v).toFixed(2) + ' Hz'
  if (c.type === 'knob' || c.type === 'eye') return Math.round(v * 100) + '%'
  if (c.type === 'button') return v ? 'On' : 'Off'
  if (id.startsWith('key')) return note(36 + p.octave * 12 + p.root + p.notes[+id.slice(3)])
  return ''
}
function tooltip(e, id) {
  const c = controls[id],
    v = value(id)
  tip.textContent = c.name + (v ? '  ·  ' + v : '')
  tip.style.display = 'block'
  tip.style.left = clamp(e.clientX + 14, 4, innerWidth - tip.offsetWidth - 6) + 'px'
  tip.style.top = (e.clientY < 55 ? e.clientY + 24 : e.clientY - tip.offsetHeight - 14) + 'px'
}
function hideTip() {
  clearTimeout(tipTimer)
  tip.style.display = 'none'
}
function cables() {
  const lines = []
  for (const [to, from] of Object.entries(p.wires)) {
    const a = controls[from],
      b = controls[to]
    const d = Math.hypot(a.x - b.x, a.y - b.y),
      h = Math.min(222, d * 0.32 + 35, 1070 - Math.max(a.y, b.y))
    const rgb = ['#ce4734', '#3279bb', '#d99420', '#3b886e'][lines.length % 4]
    const wire = `M${a.x} ${a.y}C${a.x} ${a.y + h} ${b.x} ${b.y + h} ${b.x} ${b.y}`
    lines.push(`<g data-wire="${to}" fill="none" stroke-linecap="round">
    ${path(wire, '#16141285', 11)}${path(wire, rgb, 8)}${path(wire, '#ffffff36', 2)}
    ${[a, b].map((o) => dot(o.x, o.y, 11, rgb, '#191716', 2) + dot(o.x - 2, o.y - 3, 5, '#ffffff42')).join('')}</g>`)
  }
  $('#wires').innerHTML = lines.join('')
  $('#wires').style.pointerEvents = 'none'
  $('#wires').style.filter = 'drop-shadow(3px 6px 3px #0005)'
}
function patch(id) {
  if (pending) {
    const a = controls[pending],
      b = controls[id],
      prev = pending
    pending = null
    draw(prev)
    if (id === prev) {
      toast('Patch cancelled')
      return
    }
    if (a.out === b.out) {
      toast('Choose one output and one input')
      return
    }
    const dest = a.out ? id : prev,
      src = a.out ? prev : id
    p.wires[dest] = src
    toast(controls[src].name + ' → ' + controls[dest].name)
  } else if (p.wires[id]) {
    delete p.wires[id]
    toast('Cable removed')
  } else {
    pending = id
    draw(id)
    toast('Select an ' + (controls[id].out ? 'input' : 'output') + ' to connect')
    return
  }
  cables()
  modified()
}
function adjust(id, v) {
  const c = controls[id]
  p[id] = c.steps ? Math.round(clamp(v) * (c.steps - 1)) / (c.steps - 1) : clamp(v)
  draw(id)
  modified()
}
function toggle(id) {
  const c = controls[id]
  p[id] = (p[id] + 1) % c.n
  draw(id)
  if (id.endsWith('hold')) {
    if (id.startsWith('d')) draw('pad' + id[1])
    if (p[id]) power()
  }
  modified()
}
function press(token, id, pressure = 0.65) {
  if (downs.has(token)) return
  if (!started || (!studio && ctx?.state !== 'running')) power()
  downs.set(token, { id, pressure })
  draw(id)
  port?.postMessage(gates())
  if (id === 'sun') {
    if (studio) studio.postMessage({ tap: 1 })
    else boot.then(() => port.postMessage({ tap: 1 }))
  }
}
function release(token) {
  const o = downs.get(token)
  if (o) {
    downs.delete(token)
    draw(o.id)
    port?.postMessage(gates())
  }
}
function releaseAll() {
  for (const k of downs.keys()) release(k)
}
function panic() {
  releaseAll()
  for (const k of Object.keys(controls)) if (/(hold|loop)$/.test(k) && p[k]) toggle(k)
  p.arpHold = 0
  if (p.mode === 'Sequencer') p.mode = 'Keyboard'
  if (p.modeB === 'Sequencer') p.modeB = 'Keyboard'
  if (pending) {
    const k = pending
    pending = null
    draw(k)
  }
  post()
  power(false)
  toast('Audio stopped')
}
function position(e) {
  const point = new DOMPoint(e.clientX, e.clientY)
  return point.matrixTransform(panel.getScreenCTM().inverse())
}
function move(e) {
  const d = drags.get(e.pointerId)
  if (!d) return
  const { id } = d,
    c = controls[id],
    pos = position(e)
  if (c.type === 'plate') {
    const next = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-type=plate]')?.dataset.id
    if (next && next !== d.id) {
      release(e.pointerId)
      press(e.pointerId, next)
      d.id = next
    }
    if (id.startsWith('key') && downs.has(e.pointerId)) {
      downs.get(e.pointerId).pressure = clamp(0.5 + (c.y - pos.y) / 175)
      port?.postMessage(gates())
    }
  } else if (c.type === 'joy') {
    const dx = pos.x - c.x,
      dy = c.y - pos.y,
      len = Math.max(45, Math.hypot(dx, dy))
    p.stickX = dx / len
    p.stickY = dy / len
    draw(id)
    modified()
  } else if (c.type === 'knob' || c.type === 'eye') {
    d.v = clamp(d.v + (d.y - e.clientY + (e.clientX - d.x) * 0.45) / (e.shiftKey ? 2000 : 146))
    adjust(id, d.v)
    tooltip(e, id)
  } else if (id === 'encoder') {
    const ticks = Math.trunc((d.y - e.clientY) / 6)
    if (!ticks) return
    d.moved = true
    encoder(ticks)
  } else if (c.type === 'jack') {
    d.next = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-type=jack]')?.dataset.id
    $('#preview')?.remove()
    const dest = controls[d.next] || pos
    $('#wires').insertAdjacentHTML(
      'beforeend',
      '<g id="preview">' +
        path(
          'M' +
            c.x +
            ' ' +
            c.y +
            'Q' +
            (c.x + dest.x) / 2 +
            ' ' +
            (Math.max(c.y, dest.y) + 65) +
            ' ' +
            dest.x +
            ' ' +
            dest.y,
          '#d34a2a',
          7,
        ) +
        '</g>',
    )
    if (d.next) tooltip(e, d.next)
    else hideTip()
  }
  d.x = e.clientX
  d.y = e.clientY
}
function encoder(ticks) {
  const held = gates().keys.at(-1)
  if (held != null) {
    p.notes[held] = clamp(p.notes[held] + ticks * 0.05, -24, 48)
    toast('Plate ' + (held + 1) + ' · ' + p.notes[held].toFixed(2) + ' semitones')
  } else p.tempo = clamp(p.tempo + ticks, 10, 300)
  modified()
  display()
}
function action(id, e) {
  if (id === 'cart') return cartridges()
  if (id === 'supply') return power(!started)
  if (id === 'external' || id === 'input') return loadAudio(id === 'external' ? 0 : 1)
  if (id === 'monitor') {
    p.monitor = 1 - p.monitor
    toast(p.monitor ? 'Headphone level active' : 'Master volume active')
    modified()
  }
  if (id === 'display' || id === 'encoder') keyboardSettings()
  if (['up', 'down'].includes(id)) {
    p.octave = clamp(p.octave + (id === 'up' ? 1 : -1), -2, 4)
    toast('Octave · ' + note(36 + p.octave * 12 + p.root))
    modified()
  }
}
panel.addEventListener('pointerdown', (e) => {
  const target = e.target.closest('[data-id]')
  if (!target || e.button !== 0) return
  e.preventDefault()
  hideTip()
  const id = target.dataset.id,
    c = controls[id]
  if (c.type === 'plate' && id.startsWith('pad') && e.shiftKey) return toggle('d' + id[3] + 'hold')
  target.setPointerCapture(e.pointerId)
  drags.set(e.pointerId, { id, y: e.clientY, x: e.clientX, v: p[id] })
  if (c.type === 'plate') press(e.pointerId, id)
  if (c.type === 'knob' || c.type === 'eye') tooltip(e, id)
  if (c.type === 'joy') move(e)
  if (c.type === 'button') {
    toggle(id)
    tooltip(e, id)
  }
})
panel.addEventListener('pointermove', move)
function finish(e, cancel = false) {
  const d = drags.get(e.pointerId)
  if (!d) return
  drags.delete(e.pointerId)
  release(e.pointerId)
  hideTip()
  $('#preview')?.remove()
  if (cancel) return
  const c = controls[d.id]
  if (c.type === 'jack') {
    if (d.next && d.next !== d.id) {
      if (pending) {
        const k = pending
        pending = null
        draw(k)
      }
      pending = d.id
      patch(d.next)
    } else patch(d.id)
  }
  if (c.type === 'action' && !d.moved) action(d.id, e)
}
panel.addEventListener('pointerup', (e) => finish(e))
panel.addEventListener('pointercancel', (e) => finish(e, true))
panel.addEventListener('lostpointercapture', (e) => finish(e, true))
panel.addEventListener('pointerover', (e) => {
  if (drags.size || e.pointerType === 'touch') return
  const el = e.target.closest('[data-id]')
  if (el) tipTimer = setTimeout(() => tooltip(e, el.dataset.id), 450)
})
panel.addEventListener('pointerout', () => {
  if (!drags.size) hideTip()
})
panel.addEventListener('dblclick', (e) => {
  const id = e.target.closest('[data-id]')?.dataset.id,
    c = controls[id]
  if (!c) return
  if (c.type === 'knob' || c.type === 'eye') adjust(id, presets[selected].patch[id])
  if (c.type === 'joy') {
    p.stickX = p.stickY = 0
    draw(id)
    modified()
  }
})
panel.addEventListener(
  'wheel',
  (e) => {
    const id = e.target.closest('[data-id]')?.dataset.id,
      c = controls[id]
    if (e.ctrlKey || !c || (c.type !== 'knob' && id !== 'encoder')) return
    e.preventDefault()
    const delta = -Math.sign(e.deltaY)
    if (id === 'encoder') encoder(delta)
    else adjust(id, p[id] + delta * (c.steps ? 1 / (c.steps - 1) : e.shiftKey ? 0.001 : 0.015))
    clearTimeout(tipTimer)
    tooltip(e, id)
    tipTimer = setTimeout(hideTip, 1100)
  },
  { passive: false },
)
function mapped(e) {
  if (e.shiftKey && /^Digit[1-6]$/.test(e.code)) return 'pad' + e.code.at(-1)
  const k = keys.indexOf(e.key.toUpperCase())
  if (k >= 0) return 'key' + k
  if (/^[1-6]$/.test(e.key)) return 'pad' + e.key
  if (e.code === 'KeyZ' || e.code === 'KeyX') return e.code === 'KeyZ' ? 'tri0' : 'tri1'
  if (e.code === 'Space') return 'sun'
}
window.addEventListener('keydown', (e) => {
  if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return
  const id = e.target.dataset.id,
    c = controls[id]
  if (e.code === 'Escape') {
    if (pending) {
      const k = pending
      pending = null
      draw(k)
      toast('Patch cancelled')
    } else panic()
    return
  }
  if (c?.type === 'knob' && e.key.startsWith('Arrow')) {
    e.preventDefault()
    const delta = ['ArrowDown', 'ArrowLeft'].includes(e.key) ? -1 : 1
    return adjust(id, p[id] + delta * (c.steps ? 1 / (c.steps - 1) : e.shiftKey ? 0.001 : 0.01))
  }
  if (e.code === 'Enter' && c && !e.repeat) {
    if (c.type === 'button') toggle(id)
    if (c.type === 'plate') press(e.code, id)
    if (c.type === 'jack') patch(id)
    if (c.type === 'action') action(id)
    return
  }
  if (e.key === '[' || e.key === ']') return action(e.key === '[' ? 'down' : 'up')
  const k = mapped(e)
  if (k) {
    e.preventDefault()
    if (e.repeat) return
    if (e.shiftKey && k.startsWith('pad')) toggle('d' + k[3] + 'hold')
    else press(e.code, k)
  }
})
window.addEventListener('keyup', (e) => release(e.code))
window.addEventListener('blur', () => {
  releaseAll()
  drags.clear()
  hideTip()
  $('#preview')?.remove()
})
$('#power').onclick = () => {
  power(!started)
  if (started) toast('Hold 1–6 for drones · Play A through \\ for notes')
}
$('#prev').onclick = () => loadPatch(selected - 1)
$('#next').onclick = () => loadPatch(selected + 1)
$('#keys').onclick = (e) => e.currentTarget.setAttribute('aria-pressed', panel.classList.toggle('showkeys'))
$('#zoom').onclick = (e) => {
  const zoom = document.body.classList.toggle('zoom')
  e.currentTarget.setAttribute('aria-pressed', zoom)
  const main = $('main')
  main.scrollTo(
    (main.scrollWidth - main.clientWidth) / 2,
    zoom ? (main.scrollHeight - main.clientHeight) * 0.8 : 0,
  )
}
$('#full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
document.addEventListener('fullscreenchange', () =>
  $('#full').setAttribute('aria-pressed', !!document.fullscreenElement),
)
$('#record').onclick = record
async function record() {
  if (!recording) {
    if (!started) await power()
    if (!started) return
    chunks = []
    recordTime = Date.now()
  }
  recording = !recording
  if (studio) studio.postMessage({ record: recording, name: presets[selected].name })
  else port.postMessage({ record: recording })
  $('#record').setAttribute('aria-pressed', recording)
  $('#record span').textContent = recording ? '00:00' : 'Rec'
}
function exportWave() {
  const n = chunks.reduce((a, b) => a + b[0].length, 0),
    buf = new ArrayBuffer(44 + 4 * n),
    view = new DataView(buf)
  function ascii(i, s) {
    for (let j = 0; j < s.length; j++) view.setUint8(i + j, s.charCodeAt(j))
  }
  ascii(0, 'RIFF')
  ascii(8, 'WAVEfmt ')
  ascii(36, 'data')
  for (const [idx, v] of [
    [4, 36 + 4 * n],
    [16, 16],
    [24, ctx.sampleRate],
    [28, 4 * ctx.sampleRate],
    [40, 4 * n],
  ])
    view.setUint32(idx, v, true)
  for (const [idx, v] of [
    [20, 1],
    [22, 2],
    [32, 4],
    [34, 16],
  ])
    view.setUint16(idx, v, true)
  let pos = 44
  for (const pair of chunks)
    for (let i = 0; i < pair[0].length; i++)
      for (let c = 0; c < 2; c++) {
        view.setInt16(pos, clamp(pair[c][i], -1, 1) * 32767, true)
        pos += 2
      }
  chunks = []
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
  a.download = 'Solar 42N - ' + presets[selected].name + '.wav'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function loadAudio(i) {
  if (studio) {
    if (!started) power()
    studio.postMessage({ loop: i, remove: !!audioFiles[i] })
    return
  }
  if (audioFiles[i]) {
    audioFiles[i].stop()
    audioFiles[i] = null
    toast('Audio loop removed')
    return
  }
  const picker = $('#source')
  picker.value = ''
  picker.onchange = async () => {
    if (!picker.files[0]) return
    await power()
    try {
      const source = ctx.createBufferSource()
      source.buffer = await ctx.decodeAudioData(await picker.files[0].arrayBuffer())
      source.loop = true
      source.connect(processor.merger || processor, 0, i)
      source.start()
      audioFiles[i] = source
      toast('Looping audio · Click the same input to remove')
    } catch {
      toast('Unable to decode audio file')
    }
  }
  picker.click()
}
loadPatch(0)
meters()

function show(title, body) {
  releaseAll()
  hideTip()
  sheet.innerHTML = '<h2>' + title + '</h2>' + body
  if (!dialog.open) dialog.showModal()
}
$('.close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
$('#patch').onclick = () => {
  show('Presets', '')
  presets.forEach(({ name }, i) => {
    const el = document.createElement('button')
    el.className = 'row' + (i === selected ? ' active' : '')
    el.textContent = String(i + 1).padStart(2, '0') + '　' + name
    const tag = document.createElement('em')
    tag.textContent = i < library ? 'Factory' : 'Saved'
    el.append(tag)
    sheet.append(el)
    el.onclick = () => {
      loadPatch(i)
      dialog.close()
    }
  })
}
$('#save').onclick = () => {
  show(
    'Save preset',
    '<form><label>Preset name <input maxlength="30" required autocomplete="off"></label><p>Saves the panel, keyboard and cables locally. Audio files stay separate.</p><button class="action">Save a copy</button></form>',
  )
  const input = sheet.querySelector('input')
  input.value = presets[selected].name + ' copy'
  input.select()
  sheet.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    if (!input.value.trim()) return
    const data = { name: input.value.trim(), patch: structuredClone(p) }
    try {
      localStorage.setItem('solar-patches', JSON.stringify([...presets.slice(library), data]))
    } catch {
      toast('Browser storage unavailable')
      return
    }
    selected = presets.push(data) - 1
    dirty = false
    $('#num').textContent = String(selected + 1).padStart(2, '0')
    $('#current').textContent = data.name
    dialog.close()
    toast('Preset saved')
  }
}
function options(k, name, items) {
  const array = Array.isArray(items) ? items.map((o) => [o, o]) : Object.entries(items)
  return (
    '<label>' +
    name +
    '<select data-field="' +
    k +
    '">' +
    array
      .map(
        ([val, label]) =>
          '<option value="' +
          val +
          '" ' +
          (String(p[k]) === String(val) ? 'selected' : '') +
          '>' +
          label +
          '</option>',
      )
      .join('') +
    '</select></label>'
  )
}
function range(k, name, min, max, step = 1) {
  return `<label>${name}<output>${p[k]}</output><input data-field="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${p[k]}"></label>`
}
function fields(refresh) {
  for (const el of sheet.querySelectorAll('[data-field]'))
    el.oninput = () => {
      const k = el.dataset.field
      p[k] = typeof p[k] === 'number' ? +el.value : el.value
      if (el.type === 'range') el.previousElementSibling.value = p[k]
      if (k === 'scale') p.notes = layout(p.scale)
      if ((k === 'mode' || k === 'modeB') && hasMode('Sequencer')) power()
      if (controls[k]) draw(k)
      display()
      modified()
      if (el.tagName === 'SELECT') refresh()
    }
}
function cartridges() {
  let html = ''
  for (const side of ['L', 'R']) {
    const k = 'cart' + side,
      list = programs[p[k]]
    html +=
      '<strong>' + (side === 'L' ? 'Left' : 'Right') + '</strong>' + options(k, 'Cartridge', Object.keys(programs))
    html += options('fx' + side, 'Program', Object.fromEntries(list.map((t, i) => [i, i + 1 + ' · ' + t])))
    html += options('bypass' + side, 'Output', { 0: 'Processed', 1: 'Bypass' })
  }
  show(
    'Dual effector',
    html + '<p>X, Y and Z shape both programs. Blend sets the wet level.</p><button class="action">Done</button>',
  )
  fields(cartridges)
  sheet.querySelector('button').onclick = () => dialog.close()
}
function hasMode(mode) {
  return p.mode === mode || (p.split === 2 && p.modeB === mode)
}
function keyboardSettings() {
  const modes = ['Keyboard', 'Arpeggiator', 'Sequencer']
  let html = options('split', 'Layout', { 0: 'Single', 1: 'Twin · 6 + 6', 2: 'Split · 6 + 6' })
  html += options('mode', p.split === 2 ? 'Left mode' : 'Mode', modes)
  if (p.split === 2) html += options('modeB', 'Right mode', modes)
  html += options('scale', 'Scale', Object.keys(scales))
  html += options('root', 'Root', Object.fromEntries(roots.map((n, i) => [i, n])))
  html += range('tempo', 'Tempo', 10, 300)
  if (hasMode('Arpeggiator') || hasMode('Sequencer')) {
    html +=
      options('division', 'Clock multiplier', [0.25, 0.5, 1, 2, 3, 4, 6, 8]) +
      options('direction', 'Direction', ['Forward', 'Reverse', 'Pendulum', 'Random'])
    if (hasMode('Arpeggiator')) {
      html += options('arpHold', 'Arpeggio hold', { 0: 'Off', 1: 'On' })
      html += options('variation', 'Variations', [0, 1, 2, 3])
      if (p.variation) html += range('interval', 'Interval', 1, 12)
    }
    if (hasMode('Sequencer')) {
      html += options('keyRun', 'Run', { 0: 'Free', 1: 'While held' })
      html += options(
        'length',
        'Steps',
        Array.from({ length: 15 }, (_, i) => i + 2),
      )
      html +=
        '<p>Toggle a step and set its pitch in semitones. Play a plate to transpose the sequence.</p><div class="grid">'
      html +=
        rep(
          p.length,
          (i) =>
            `<div><button data-gate="${i}" aria-pressed="${!!p.gates[i]}">${i + 1}</button><input aria-label="Step ${i + 1}" type="number" min="-24" max="36" value="${p.pattern[i]}" data-step="${i}"></div>`,
        ) + '</div>'
    }
  }
  html +=
    range('glide', 'Portamento', 0, 1, 0.01) +
    range('vibrato', 'Vibrato depth', 0, 1, 0.01) +
    range('vibRate', 'Vibrato rate', 0.1, 12, 0.1)
  html += '<details><summary>Pressure and vibrato</summary>'
  if (!p.split)
    html +=
      options('pressureMode', 'Pressure CV', ['Pressure', 'ASR', 'AD', 'Loop', 'Random']) +
      range('pressureRise', 'Rise', 0, 1, 0.01) +
      range('pressureFall', 'Fall', 0, 1, 0.01)
  html +=
    range('vibDelay', 'Vibrato delay', 0, 1, 0.01) +
    options('vibTouch', 'Touch vibrato', { 0: 'Off', 1: 'On' }) +
    '</details>'
  const expanded = !!sheet.querySelector('details[open]')
  show('Touch keyboard', html + '<button class="action">Done</button>')
  if (expanded) sheet.querySelector('details').open = true
  fields(keyboardSettings)
  for (const el of sheet.querySelectorAll('[data-step]'))
    el.onchange = () => {
      p.pattern[el.dataset.step] = clamp(Number(el.value), -24, 36)
      el.value = p.pattern[el.dataset.step]
      modified()
    }
  for (const el of sheet.querySelectorAll('[data-gate]'))
    el.onclick = () => {
      const i = el.dataset.gate
      p.gates[i] = 1 - p.gates[i]
      el.setAttribute('aria-pressed', !!p.gates[i])
      modified()
    }
  sheet.querySelector('.action').onclick = () => dialog.close()
}
$('#help').onclick = () =>
  show(
    'Playing Solar 42N',
    `
  <p><strong>Start with First Light.</strong> Hold 1 for a drone and play A, D, G and H over it. Shift + 1 latches the drone. Repeat to release it. Esc stops audio.</p>
  <p><strong>Play the plates.</strong> The twelve keys from A through &#92; play notes. Use [ and ] for octaves, Z and X for manual gates and Space for a simulated contact mic tap. The keyboard icon shows key positions.</p>
  <p><strong>Tune a voice.</strong> Drag a knob vertically or scroll. Hold Shift for finer changes. Double-click to restore its preset value. Drag the silver sensor to change the light on oscillators with MOD enabled.</p>
  <p><strong>Patch a signal.</strong> Click the LFO A jack, then CV L above the mixer. Turn MOD L to sweep the filter. Click the input to unplug. You can also drag between jacks.</p>
  <p><strong>Change modes.</strong> Click the blue display for scales, arpeggios or the 16-step sequence. Hold a note and scroll on the red encoder to tune that plate. The separate five-step sequencer runs while powered.</p>
  <p><strong>Shape the space.</strong> Click the cartridge above the mixer for stereo effects. Click EXT. AUDIO or the preamp socket to loop a local file. Click again to remove it. Rec starts recording and a second click saves a WAV.</p>
  <p>Independent digital recreation of the <a href="https://www.eltamusic.com/products/solar-42n" target="_blank" rel="noopener">ELTA Music Solar 42N</a>. Sound, sensors and cartridges are modeled in software.</p>`,
  )

// Blank panel areas serve as a grab surface when zoomed in.
let panStart
panel.addEventListener('pointerdown', (e) => {
  if (!document.body.classList.contains('zoom') || e.pointerType === 'touch' || e.target.closest('[data-id]'))
    return
  panel.setPointerCapture(e.pointerId)
  $('#case').classList.add('dragging')
  panStart = { x: e.clientX + $('main').scrollLeft, y: e.clientY + $('main').scrollTop }
})
panel.addEventListener('pointermove', (e) => {
  if (panStart) $('main').scrollTo(panStart.x - e.clientX, panStart.y - e.clientY)
})
panel.addEventListener('lostpointercapture', () => {
  panStart = null
  $('#case').classList.remove('dragging')
})
