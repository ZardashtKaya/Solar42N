// Self-contained so the same renderer can run in an AudioWorklet, offline or under Node.
class Solar {
  constructor(sr) {
    this.sr = sr
    this.cv = Object.create(null)
    this.last = Object.create(null)
    this.env = new Float64Array(8)
    this.phase = new Float64Array(26)
    this.delta = new Float64Array(26)
    this.envelopeRate = new Float64Array(8)
    this.envelopeGoal = new Float64Array(8)
    this.pan = new Float64Array(20)
    this.channels = new Float64Array(10)
    this.mod = [0, 0, 0, 0, 0, 0]
    this.step = -1
    this.lanes = [0, 1].map(() => ({ index: -1, step: -1, phase: 1, held: [], latch: [] }))
    this.pressureLevel = 0
    this.pressureTarget = 0
    this.lastKey = false
    this.keyStep = -1
    this.keys = []
    this.lastNote = [48, 48]
    this.pitch = [48, 48]
    this.vco = [{}, {}]
    this.fx = [this.channel(0), this.channel(1)]
    this.filter = [{}, {}]
    this.filter.forEach((f) => {
      f.low = f.band = 0
    })
    this.time = 0
    this.hit = 0
    this.random = 3472247
    this.level = 0
    this.gain = 0
    this.peaks = [0, 0]
  }
  channel(side) {
    const sz = this.sr
    return {
      buf: new Float32Array(sz * 3),
      pos: 0,
      phase: 0,
      head: 0,
      lp: 0,
      hp: 0,
      held: 0,
      rnd: 0,
      env: 0,
      last: 0,
      angle: 0,
      reverse: 0,
      reverseStart: 0,
      reverseArmed: true,
      subSign: 1,
      subLast: 0,
      subLevel: 0,
      phaseStages: new Float64Array(6),
      lines: [0.0371, 0.0517, 0.0593, 0.0717, 0.0893, 0.0977, 0.1073, 0.1231].map((t) => ({
        pos: 0,
        buf: new Float32Array(Math.round(sz * t * (side ? 1.023 : 1))),
        z: 0,
      })),
    }
  }
  noise() {
    let a = this.random
    a ^= a << 13
    a ^= a >>> 17
    a ^= a << 5
    this.random = a
    return a / 2147483648
  }
  receive(msg) {
    if (msg.tap) this.hit = msg.tap
    const prev = this.p
    if (msg.p) this.p = msg.p
    const p = this.p
    if (msg.keys) {
      this.keys = msg.keys
      this.pads = msg.pads
      this.pressure = msg.pressure
    }
    if (!prev || msg.reset) this.step = -1
    for (let i = 0; i < 2; i++) {
      const lane = this.lanes[i]
      const held = this.keys.filter((k) => !p.split || +(k >= 6) === i)
      if (
        !prev ||
        msg.reset ||
        prev.mode !== p.mode ||
        prev.modeB !== p.modeB ||
        prev.split !== p.split ||
        prev.scale !== p.scale ||
        (!lane.held.length && held.length)
      ) {
        lane.step = lane.index = -1
        lane.phase = 1
        lane.latch = []
      }
      for (const k of held) if (!lane.latch.includes(k)) lane.latch.push(k)
      lane.held = held
    }
  }
  input(k, normal = 0) {
    const source = this.p.wires[k]
    return source ? this.cv[source] || 0 : normal
  }
  rising(k, v) {
    const hi = v > 0.22,
      edge = hi && !this.last[k]
    this.last[k] = hi
    return edge
  }
  osc(i, hz, dt) {
    let phase = this.mod[i] + hz * dt
    phase -= Math.floor(phase)
    this.mod[i] = phase
    return phase
  }
  control(n) {
    const p = this.p,
      c = this.cv,
      dt = n / this.sr
    this.time += dt
    c.stickX = p.stickX + p.joyX * 2 - 1
    c.stickY = p.stickY + p.joyY * 2 - 1
    for (let i = 0; i < 2; i++) {
      const k = i ? 'B' : 'A',
        d = i ? 'd6' : 'd3'
      const phase = this.osc(i, 0.024 * 300 ** p['rate' + k] * [6, 1, 10][p['speed' + k]], dt)
      const tri = 1 - Math.abs(phase * 2 - 1)
      c['lfo' + k] = tri * p['wave' + k] + (phase < 0.5 ? 0 : 1) * (1 - p['wave' + k])
      c[d + 'lfo'] = +(this.osc(i + 2, (0.25 * 480 ** p[d + 'rate']) / (p[d + 'slow'] ? 10 : 1), dt) < 0.5)
      if (this.rising(d, this.input(d + 'clock'))) c[d + 'sh'] = this.input(d + 'sample', this.noise())
    }
    c.pulse = +(this.osc(4, 0.24 * 50 ** p.pulser, dt) < 0.5)
    const clk = this.input('clock', c.pulse)
    if (this.rising('steps', clk) || this.step < 0) this.step = (this.step + 1) % [4, 5, 3][p.stages]
    c.seq = p['step' + this.step]
    c.seqgate = +(clk > 0.22 && p['gate' + this.step])
    this.keyboard(dt)
    for (let i = 0; i < 10; i++) {
      const pan = p['pan' + i] * Math.PI * 0.5,
        amp = p['vol' + i] ** 1.5
      this.pan[i * 2] = Math.cos(pan) * amp
      this.pan[i * 2 + 1] = Math.sin(pan) * amp
    }
    for (let i = 0; i < 6; i++) {
      const d = 'd' + (i + 1),
        g = p[d + 'hold'] || this.pads[i] || this.input(d + 'gate') > 0.22
      this.setEnv(i, g ? 1 : 0, g ? p[d + 'att'] : p[d + 'rls'])
      c[d + 'env'] = this.env[i]
      if (i === 2 || i === 5) {
        const mod = (c[d + 'lfo'] - 0.5) * 2 + this.input(d + 'in')
        const pitch = 24 + p[d + 'pitch'] * 48 + (p[d + 'low'] ? 0 : 24) - p[d + 'divider'] * 22
        this.delta[20 + (i === 5 ? 1 : 0)] = this.inc(pitch + (p[d + 'fm'] ? mod * 24 * p[d + 'mod'] : 0))
      } else {
        const offset = [0, 5, 0, 10, 15][i],
          v = 1 - p[d + 'volt']
        const mod = this.input(d + 'in', p[d + 'eye'] - 0.5) * p[d + 'cv']
        for (let j = 0; j < 5; j++) {
          const k = d + j
          const pitch = 12 + j * 7 + 60 * p[k + 'tune'] - v * 15 + (p[k + 'mod'] ? mod * 20 : 0)
          this.delta[offset + j] = p[k + 'mute']
            ? 0
            : this.inc(pitch + 0.046 * Math.sin(this.time * (0.18 + 0.043 * (offset + j)) + offset + j))
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const k = i ? 'B' : 'A',
        v = this.vco[i],
        j = i + 6
      let g = p[k + 'hold'] || this.input(k + 'gate', c[i ? 'right' : 'left']) > 0.22
      if (p[k + 'loop']) g = v.stage !== 'release' ? this.env[j] < 0.99 : this.env[j] < 0.01
      const trig = g && !v.g
      v.g = g
      if (!g) v.stage = 'release'
      else if (trig) v.stage = 'attack'
      else if (this.env[j] > 0.99) v.stage = 'decay'
      if (v.stage === 'attack') this.setEnv(j, 1, p[k + 'att'])
      else if (v.stage === 'decay') this.setEnv(j, p[k + 'sus'], p[k + 'dec'])
      else this.setEnv(j, 0, p[k + 'rls'])
      c[k + 'env'] = this.env[j]
      const target = this.input(k + 'vo', (this.lastNote[i] - 24) / 60) * 60 + 24
      this.pitch[i] += (target - this.pitch[i]) * (p.glide ? 1 - Math.exp(-dt / (0.001 + p.glide ** 3 * 1.4)) : 1)
      const fm = this.input(k + 'cv') * p[k + 'amt']
      const note = this.pitch[i] + (p[k + 'tune'] - 0.5) * 12 + [36, 0, -12][p[k + 'oct']] + c.vib
      v.dx = this.inc(note + (p[k + 'exp'] ? fm * 24 : 0)) * (p[k + 'exp'] ? 1 : Math.max(0.01, 1 + fm * 2))
      v.cross = i && !p.wires.Bcv ? p.Bamt : 0
      v.w = Math.round(p[k + 'wave'] * 5)
      v.pw = Math.max(0.02, Math.min(0.98, p[k + 'pw'] + this.input(k + 'pulse') * p[k + 'pwm']))
      v.sub = p[k + 'sub']
      v.vca = p.wires[k + 'vca'] ? Math.max(0, this.input(k + 'vca')) : -1
      if (!i && this.rising('sync', this.input('Async'))) this.phase[22] = 0
      const l = i ? 'R' : 'L',
        side = p.link ? 'L' : l
      const f = this.filter[i]
      const cv = this.input('filter' + side, this.input('filterL'))
      const cut = p['freq' + side] + p['mod' + side] * cv * 0.55
      const hz = Math.max(27, Math.min(this.sr * 0.39, 36 * 420 ** cut)) * (i ? 1.008 : 1)
      f.g = Math.tan((Math.PI * hz) / this.sr)
      f.d = 1.84 - 1.78 * p['res' + side] ** 0.65
      f.a = 1 / (1 + f.g * (f.g + f.d))
      f.bp = p['bp' + side]
      this.fxParams(this.fx[i], l, dt)
    }
    c.follow = Math.min(1, this.level * 3)
    c.trigger = +(c.follow > 0.3)
    c.pre = this.level
  }
  keyboard(dt) {
    const p = this.p,
      c = this.cv
    const ext = p.wires.keyclock
    const reset = this.rising('reset', this.input('reset'))
    const edge = this.rising('keyclock', this.input('keyclock'))
    const base = 36 + 12 * p.octave + p.root
    for (let i = 0; i < (p.split ? 2 : 1); i++) {
      const lane = this.lanes[i]
      const mode = i && p.split === 2 ? p.modeB : p.mode
      const arp = mode === 'Arpeggiator',
        seq = mode === 'Sequencer'
      const active = arp && p.arpHold ? lane.latch : lane.held
      const count = active.length,
        size = seq ? p.length : count * (1 + p.variation)
      lane.phase += ((dt * p.tempo) / 60) * p.division
      if (reset) {
        lane.index = -1
        lane.phase = 1
      }
      if (ext ? edge : lane.phase >= 1) {
        lane.phase = 0
        if (size) {
          const j = ++lane.index % size
          lane.step =
            p.direction === 'Random'
              ? Math.floor((this.noise() + 1) * 0.5 * size)
              : p.direction === 'Reverse'
                ? size - 1 - j
                : p.direction === 'Pendulum' && size > 1
                  ? size - 1 - Math.abs((lane.index % (2 * size - 2)) - (size - 1))
                  : j
        }
      }
      const open = ext ? this.input('keyclock') > 0.22 : lane.phase < 0.67
      let key = active[count - 1] ?? -1,
        g = false
      if (arp) key = active[lane.step % count] ?? -1
      if (seq) {
        if (lane.step >= 0) {
          const step = lane.step % p.length
          this.lastNote[i] = base + (key < 0 ? 0 : p.notes[key]) + p.pattern[step]
          g = open && p.gates[step] && (!p.keyRun || count > 0)
        }
      } else if (key >= 0) {
        this.lastNote[i] = base + p.notes[key] + (arp ? Math.floor(lane.step / count) * p.interval : 0)
        g = !arp || open
      }
      c[i ? 'right' : 'left'] = +g
      if (seq || i === 0) this.keyStep = lane.step
    }
    if (!p.split) {
      this.lastNote[1] = this.lastNote[0]
      c.right = c.left
    }
    if (this.pads[6]) c.left = 1
    if (this.pads[7]) c.right = 1
    c.vo = (this.lastNote[0] - 24) / 60
    const touched = this.keys.length > 0
    if (touched && !this.lastKey) {
      this.pressureTarget = p.pressureMode === 'Random' ? (this.noise() + 1) * 0.5 : 1
      this.noteStart = this.time
    }
    this.lastKey = touched
    if (p.pressureMode === 'Pressure') this.pressureTarget = touched ? this.pressure : 0
    if (p.pressureMode === 'ASR') this.pressureTarget = +touched
    if (p.pressureMode === 'AD' && this.pressureLevel > 0.99) this.pressureTarget = 0
    if (p.pressureMode === 'Loop') {
      if (this.pressureLevel > 0.99) this.pressureTarget = 0
      if (this.pressureLevel < 0.01) this.pressureTarget = 1
    }
    const amount = this.pressureTarget - this.pressureLevel
    this.pressureLevel +=
      amount * (1 - Math.exp(-dt / (0.001 + (amount > 0 ? p.pressureRise : p.pressureFall) ** 3 * 2)))
    c.pressure = p.split ? (this.lastNote[1] - 24) / 60 : this.pressureLevel
    const fade = Math.min(1, (this.time - (this.noteStart || 0)) / (0.0001 + p.vibDelay * 3))
    c.vib = Math.sin(this.time * 6.283 * p.vibRate) * p.vibrato * fade * (p.vibTouch ? this.pressureLevel : 1)
  }
  inc(midi) {
    return Math.min(0.43, (440 / this.sr) * 2 ** ((midi - 69) / 12))
  }
  setEnv(i, goal, time) {
    this.envelopeGoal[i] = goal
    this.envelopeRate[i] = 1 - Math.exp(-1 / (this.sr * (0.002 + time ** 3 * (goal === 1 ? 1.9 : 3.4))))
  }
  // Polynomial correction around each discontinuity.
  blep(t, d) {
    if (t < d) {
      t /= d
      return 2 * t - t * t - 1
    }
    if (t > 1 - d) {
      t = (t - 1) / d
      return t * t + 2 * t + 1
    }
    return 0
  }
  pulse(t, d, w) {
    return (t < w ? 1 : -1) + this.blep(t, d) - this.blep((t + 1 - w) % 1, d)
  }
  melodic(i, fm) {
    const v = this.vco[i],
      k = 22 + i,
      phase = this.phase
    const d = Math.min(
      0.45,
      v.dx * (v.cross ? (this.p.Bexp ? 2 ** (fm * v.cross * 2) : Math.max(0.02, 1 + fm * v.cross * 2)) : 1),
    )
    let t = phase[k] + d
    if (t >= 1) t -= 1
    phase[k] = t
    let s = 0
    if (v.w === 0) s = Math.sin(t * 6.2831853)
    if (v.w === 1) s = 1 - 4 * Math.abs(t - 0.5)
    if (v.w === 2 || v.w === 4) s = (2 * t - 1 - this.blep(t, d)) * (v.w === 4 ? 2 * v.pw - 1 : 1)
    if (v.w === 3) s = this.pulse(t, d, v.pw)
    if (v.w === 5) s = Math.sin(t * 6.2831853) * (1 - v.pw) + (1 - 4 * Math.abs(t - 0.5)) * v.pw
    if (v.sub) {
      const sub = (phase[k + 2] = (phase[k + 2] + d * 0.5) % 1)
      s = s * 0.74 + this.pulse(sub, d * 0.5, 0.5) * 0.36
    }
    return s
  }
  drone(start, fm) {
    let sum = 0
    for (let j = start; j < start + 5; j++) {
      if (!this.delta[j]) continue
      const d = Math.min(0.46, this.delta[j] * (1 + sum * fm))
      let t = this.phase[j] + d
      if (t >= 1) t -= 1
      this.phase[j] = t
      sum += 2 * t - 1 - this.blep(t, d)
    }
    return sum * 0.275
  }
  srapa(j, n, am, mod, noise, pitch) {
    let t = this.phase[j] + this.delta[j]
    if (t >= 1) t -= 1
    this.phase[j] = t
    return (
      this.pulse(t, this.delta[j], 0.5) * 0.44 * (am ? 1 - mod * (1 - n) : 1) * Math.min(1, pitch * 20) +
      this.noise() * noise * 0.6
    )
  }
  saturate(s) {
    return s / (1 + Math.abs(s))
  }
  filterSample(x, i) {
    const f = this.filter[i]
    const b = f.a * (f.band + f.g * (x - f.low))
    const l = f.low + f.g * b
    f.band = 2 * b - f.band
    f.low = 2 * l - f.low
    const dry = (f.bp ? b : l) * (0.75 + f.d * 0.15)
    return dry + this.p.dist * (this.saturate(dry * (1.8 + 25 * this.p.gain)) * 0.75 - dry)
  }
  fxParams(f, l, dt) {
    const p = this.p
    if (f.bank !== p['cart' + l] || f.program !== p['fx' + l]) {
      f.reverse = 0
      f.reverseArmed = true
      f.lp = f.hp = f.env = 0
      f.modPhase = 0
    }
    f.bank = p['cart' + l]
    f.program = p['fx' + l]
    f.x = Math.max(0, Math.min(1, p.X + this.input('fxX')))
    f.y = Math.max(0, Math.min(1, p.Y + this.input('fxY')))
    f.z = Math.max(0, Math.min(1, p.Z + this.input('fxZ')))
    const { bank: b, program: m, x, y, z } = f
    f.rate = b === 'String Ringer' ? 22 * 48 ** x : b === 'Generator' ? 36 * 14 ** y : 0.07 * 120 ** y
    f.phase = (f.phase + dt * f.rate) % 1
    f.lfo = Math.sin(f.phase * 6.2831853)
    if (f.phase < dt * f.rate) f.rnd = this.noise()
    f.depth = b === 'Infinity' ? 0.78 + 0.2 * z : 0.55 + 0.42 * z
    f.delay = this.sr * (0.036 + 1.15 * y ** 2) * (l === 'R' ? 1.067 : 1)
    f.pitch = 2 ** (2 * z - 1)
    f.cut = 0.003 + 0.8 * x * x
    f.cut2 = 0.003 + 0.8 * y * y
    f.srDiv = 1 + Math.round((1 - x) ** 2 * 150)
    f.tick = (f.tick || 0) + dt
    f.ring = (6.2831853 * f.rate) / this.sr
    f.phaser = (1 - f.cut2 * 0.8) / (1 + f.cut2 * 0.8)
    if (b === 'Vibe' && !m) {
      const coef = Math.tan((Math.PI * (350 + 2600 * x * (1 + f.lfo))) / this.sr)
      f.phaser = (1 - coef) / (1 + coef)
    }
    f.delayMod = Math.sin(f.tick * 1.37 + (l === 'R' ? 1 : 0))
    f.bypass = p['bypass' + l]
  }
  // Eight mutually coupled delay lines with different lengths on each side.
  reverb(f, x) {
    const lines = f.lines
    let sum = 0
    for (let i = 0; i < 8; i++) {
      const l = lines[i]
      l.z += 0.52 * (l.buf[l.pos] - l.z)
      sum += l.z
    }
    for (let i = 0; i < 8; i++) {
      const l = lines[i]
      l.buf[l.pos] = x * 0.44 + f.depth * (l.z - 0.25 * sum)
      if (++l.pos >= l.buf.length) l.pos = 0
    }
    return (
      (lines[0].z - lines[1].z + lines[2].z + lines[3].z - lines[4].z + lines[5].z - lines[6].z - lines[7].z) *
      0.58
    )
  }
  read(f, n) {
    const l = f.buf.length,
      t = f.pos - n + (f.pos < n ? l : 0),
      i = t | 0
    return f.buf[i] + (t - i) * (f.buf[i + 1 === l ? 0 : i + 1] - f.buf[i])
  }
  shift(f, ratio, delay) {
    const size = 0.087 * this.sr
    f.head = (f.head + 1 + (1 - ratio) / size) % 1
    const w = 1 - Math.abs(2 * f.head - 1)
    return w * this.read(f, delay + f.head * size) + (1 - w) * this.read(f, delay + ((f.head + 0.5) % 1) * size)
  }
  effect(f, s) {
    if (f.bypass) return s
    const { bank: b, program: m, x, y, z, lfo } = f
    let wet = s,
      feed = 0
    if (b === 'Cathedral' || b === 'Time' || b === 'Infinity' || b === 'Magic') {
      if (b === 'Cathedral' && m === 0) {
        const high = this.shift(f, 2, 70)
        const low = this.read(f, 100 + this.sr * 0.066 * (1 - f.head))
        feed = this.reverb(f, s + high * x * 0.36 + low * y * 0.3)
        wet = feed + high * x * 0.55 + low * y * 0.35
        feed *= 0.28
      } else if (b === 'Infinity' && !m) {
        wet = this.reverb(f, this.read(f, (0.01 + 0.35 * x + 0.007 * f.delayMod * y) * this.sr))
      } else {
        const mod = b === 'Time' && m ? z * (0.002 + 0.004 * lfo) * this.sr : 0
        const echo =
          b === 'Magic' || b === 'Infinity'
            ? this.shift(f, b === 'Magic' && m === 1 ? -f.pitch : f.pitch, f.delay)
            : b === 'Cathedral' && m === 1
              ? this.shift(f, 2, f.delay)
              : this.read(f, f.delay + mod)
        f.lp += 0.38 * (echo - f.lp)
        feed = (b === 'Infinity' && m === 1 ? this.saturate(f.lp * 2.3) : f.lp) * x * 0.92
        wet =
          b === 'Cathedral' || (b === 'Time' && !m)
            ? echo * 0.7 + this.reverb(f, s * 0.78 + echo * 0.56) * (0.32 + 0.82 * z)
            : b === 'Magic' && m === 2
              ? echo * Math.sin(f.pos * 0.14)
              : b === 'Time' && m === 1
                ? 0.55 * echo + 0.55 * s
                : echo
      }
    } else if (b === 'Vibrotrem' || b === 'Vibe') {
      const d = (b === 'Vibe' ? 0.002 : 0.012) * this.sr * (1 + lfo * 0.78 * (b === 'Vibe' && m === 2 ? z : x))
      const a = this.read(f, d)
      if (b === 'Vibe' && !m) {
        let v = s
        for (let k = 0; k < 6; k++) {
          const h = f.phaseStages[k] - f.phaser * v
          f.phaseStages[k] = v + f.phaser * h
          v = h
        }
        wet = 0.65 * (s + v)
      } else if (b === 'Vibe') {
        feed = a * (m === 2 ? x * 0.9 : 0.48)
        wet = s * 0.62 + a * 0.62
      } else wet = m === 0 ? s * (1 - x * 0.5 * (1 + lfo)) : m === 1 ? a : 0.6 * (a + s)
      if (m !== 2 || b === 'Vibrotrem') wet += z * this.reverb(f, wet)
    } else if (b === 'Pitch Shifter') {
      const a = this.shift(f, m === 2 ? 2 ** (x * 2 - 1) : 0.5, 40)
      const h = f.head
      f.head = f.head2 || 0
      const d = this.shift(f, m === 2 ? 2 ** (y * 2 - 1) : 2, 40)
      f.head2 = f.head
      f.head = h
      wet = m === 2 ? a * (1 - z) + d * z : (m === 0 ? this.saturate(a * 2) : a) * x + d * y + s * z
    } else if (b === 'Filter') {
      f.env += (Math.abs(s) - f.env) * 0.003
      f.hp += f.cut * (s - f.hp)
      f.lp += (m ? f.cut2 : Math.min(0.93, 0.015 + f.env * x * 9 + y * 0.2)) * (s - f.hp * z - f.lp)
      wet = m === 0 ? f.lp + this.reverb(f, f.lp) * z : m === 1 ? f.lp - f.hp * (1 - z) : s - (f.lp - f.hp) * z
    } else if (b === 'Digital') {
      if (f.pos % f.srDiv === 0) f.held = Math.round(s * (1 + 6 * z) * 64) / 64
      f.lp += f.cut2 * (f.held - f.lp)
      wet = m === 0 ? f.lp : m === 1 ? f.held * (1 + z * lfo) : this.saturate(f.held * (1 + y * 8 * Math.abs(s)))
    } else if (b === 'Orche') {
      const len = Math.round(this.sr * (0.05 + x * (m === 1 ? 0.34 : 1.18)))
      if (Math.abs(s) < z * 0.15) f.reverseArmed = true
      if (f.reverse === 0 && (m === 2 || (f.reverseArmed && Math.abs(s) > z * 0.34))) {
        f.reverseStart = f.pos
        f.reverse = len
        f.reverseArmed = false
      }
      wet = 0
      if (f.reverse > 0) {
        const n = len - f.reverse
        const offset = m === 2 ? Math.round(n * (1 + z * f.lfo * 0.14)) : n
        const index = (f.reverseStart - offset - 1 + f.buf.length) % f.buf.length
        wet = f.buf[index] * Math.max(0, Math.min(1, n / 128, f.reverse / 128))
        f.reverse--
        feed = wet * y * 0.9
      }
    } else if (b === 'String Ringer') {
      f.angle = (f.angle + f.ring * (m === 2 ? 1 + 0.5 * f.rnd : 1 + y * f.lfo)) % 6.2831853
      wet = s * (Math.sin(f.angle + z * Math.sin(f.angle * 3)) + (m === 0 ? 0.45 * z : 0))
      if (m === 1) wet += z * this.reverb(f, wet)
    } else if (b === 'Generator') {
      const hz = m === 0 ? 28 * 22 ** x : 30 * 20 ** y
      f.modPhase = (f.modPhase + (12 * 12 ** y) / this.sr) % 1
      const mod = m === 0 ? Math.sin(f.modPhase * 6.283) * z * 2 : (2 * z - 1) * f.lfo
      f.angle = (f.angle + 1 + (hz * (1 + mod)) / this.sr) % 1
      const ramp = f.angle * 2 - 1
      f.lp += f.cut * (ramp - f.lp)
      wet = 0.14 * (m === 0 ? Math.sin(f.angle * 6.283) : m === 1 ? ramp : f.lp * (1 - z) + (ramp - f.lp) * z)
    } else if (b === 'Syntex-1') {
      if (s > 0.015 && f.subLast <= 0.015) f.subSign *= -1
      f.subLast = s
      f.subLevel += (Math.abs(s) - f.subLevel) * 0.005
      const src = m === 0 ? this.read(f, (0.012 + 0.002 * Math.sin(f.tick * (1 + x * 48))) * this.sr) : s
      f.lp += (0.01 + f.cut * 0.5) * (src + f.subSign * f.subLevel * z - f.lp)
      wet = this.saturate(f.lp * (1 + 6 * y)) * (m === 1 ? 0.6 + 0.4 * Math.sin(f.tick * (1 + x * 48)) : 1)
    }
    f.buf[f.pos] = Math.min(2, Math.max(-2, s + feed))
    if (++f.pos === f.buf.length) f.pos = 0
    return wet
  }
  render(L, R, external, preamp) {
    if (!this.p) return
    const p = this.p,
      c = this.cv,
      amp = this.env,
      ch = this.channels
    const fm1 = Math.max(0, 0.5 - p.d1volt) * 0.37,
      fm2 = Math.max(0, 0.5 - p.d2volt) * 0.37
    const fm4 = Math.max(0, 0.5 - p.d4volt) * 0.37,
      fm5 = Math.max(0, 0.5 - p.d5volt) * 0.37
    const target = (p.monitor ? p.phones : p.master) ** 1.5 * 1.38
    const fall = 1 / (1 + this.sr * (0.008 + p.fall ** 3)),
      rise = 1 / (1 + this.sr * (0.001 + p.rise ** 3))
    const tapDecay = Math.exp(-1 / (this.sr * 0.036))
    for (let j = 0; j < L.length; j++) {
      if (!(j % 32)) this.control(32)
      for (let i = 0; i < 8; i++) amp[i] += (this.envelopeGoal[i] - amp[i]) * this.envelopeRate[i]
      ch[0] = amp[0] > 1e-6 ? this.drone(0, fm1) * amp[0] : 0
      ch[1] = amp[1] > 1e-6 ? this.drone(5, fm2) * amp[1] : 0
      ch[7] = amp[3] > 1e-6 ? this.drone(10, fm4) * amp[3] : 0
      ch[8] = amp[4] > 1e-6 ? this.drone(15, fm5) * amp[4] : 0
      ch[2] = this.srapa(20, c.d3lfo, p.d3am, p.d3mod, p.d3noise, p.d3pitch) * amp[2]
      ch[9] = this.srapa(21, c.d6lfo, p.d6am, p.d6mod, p.d6noise, p.d6pitch) * amp[5]
      const a = this.melodic(0, 0),
        b = this.melodic(1, a)
      ch[4] = a * 0.5 * (this.vco[0].vca < 0 ? amp[6] : this.vco[0].vca)
      ch[5] = b * 0.5 * (this.vco[1].vca < 0 ? amp[7] : this.vco[1].vca)
      c.Aout = ch[4]
      c.Bout = ch[5]
      c.Bosc = b
      ch[3] = external ? external[j] : 0
      const tap = this.hit * (0.58 * this.noise() + 0.42 * Math.sin(this.time * 1380))
      this.hit *= tapDecay
      ch[6] = this.saturate((tap + (preamp ? preamp[j] : 0)) * p.pre * 5)
      const diff = Math.abs(ch[6]) - this.level
      this.level += diff * (diff > 0 ? rise : fall)
      let l = 0,
        r = 0
      for (let i = 0; i < 10; i++) {
        l += ch[i] * this.pan[i * 2]
        r += ch[i] * this.pan[i * 2 + 1]
      }
      l = this.filterSample(l, 0)
      r = this.filterSample(r, 1)
      this.gain += (target - this.gain) * 0.003
      l = (l + (this.effect(this.fx[0], l) - l) * p.blend) * this.gain
      r = (r + (this.effect(this.fx[1], r) - r) * p.blend) * this.gain
      // Remove DC from asymmetric waves and soft limit the output.
      this.fx[0].last += 0.0012 * (l - this.fx[0].last)
      this.fx[1].last += 0.0012 * (r - this.fx[1].last)
      L[j] = Math.tanh(l - this.fx[0].last)
      R[j] = Math.tanh(r - this.fx[1].last)
      this.peaks[0] = Math.max(this.peaks[0], Math.abs(L[j]))
      this.peaks[1] = Math.max(this.peaks[1], Math.abs(R[j]))
    }
  }
}
class AudioBridge {
  constructor(port, sr) {
    this.port = port
    this.engine = new Solar(sr)
    this.frames = 0
    this.recording = false
    port.onmessage = ({ data }) => {
      if (data.record !== undefined) {
        this.recording = data.record
        if (!data.record) port.postMessage({ done: true })
      } else this.engine.receive(data)
    }
  }
  process(inputs, L, R) {
    const e = this.engine
    e.render(L, R, inputs[0]?.[0], inputs[1]?.[0])
    if (this.recording) this.port.postMessage({ wave: [L, R] })
    this.frames += L.length
    if (this.frames > e.sr / 30) {
      this.port.postMessage({ cv: e.cv, peaks: e.peaks, step: e.step, note: e.lastNote[0], index: e.keyStep })
      e.peaks[0] = e.peaks[1] = this.frames = 0
    }
  }
}
