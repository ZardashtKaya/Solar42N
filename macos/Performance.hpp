#pragma once
#include "Parameters.hpp"

namespace solar {
struct Lane {
    int index = -1, step = -1, held[12]{}, latch[12]{}, count = 0, latched = 0;
    double phase = 1;
    void setKeys(const Input &s, int side, bool restart) {
        int old = count;
        count = 0;
        for (int j = 0; j < s.count; j++) {
            int key = s.keys[j];
            if (!s.patch.keyboard.split || int(key >= 6) == side)
                held[count++] = key;
        }
        if (restart || (!old && count)) {
            step = index = -1;
            phase = 1;
            latched = 0;
        }
        for (int j = 0; j < count; j++) {
            if (std::find(latch, latch + latched, held[j]) == latch + latched && latched < 12)
                latch[latched++] = held[j];
        }
    }
    bool advance(const Keyboard &p, int side, float &note, float dt, bool reset, bool ext, bool clock,
                 bool edge, float noise) {
        int mode = p.mode[p.split == 2 ? side : 0];
        bool hold = mode == 1 && p.arpHold;
        const int *active = hold ? latch : held;
        int n = hold ? latched : count;
        int size = mode == 2 ? p.length : n * (1 + p.variation);
        phase += dt * p.tempo * p.division / 60;
        if (reset) {
            index = -1;
            phase = 1;
        }
        if (ext ? edge : phase >= 1) {
            phase = ext ? 0 : phase - floor(phase);
            if (size) {
                index = (index + 1) & 0x3fffffff;
                const int j = index % size;
                switch (p.direction) {
                case 1:
                    step = size - 1 - j;
                    break;
                case 2:
                    step = size > 1 ? size - 1 - std::abs(index % (2 * size - 2) - (size - 1)) : 0;
                    break;
                case 3:
                    step = std::min(size - 1, int((noise + 1) * .5f * size));
                    break;
                default:
                    step = j;
                }
            }
        }
        bool open = ext ? clock : phase < .67;
        if (mode == 2) {
            if (step < 0)
                return false;
            int j = step % p.length;
            note = p.base + (n ? p.notes[active[n - 1]] : 0) + p.pattern[j];
            return open && p.gates[j] && (!p.keyRun || n);
        }
        if (!n)
            return false;
        if (mode == 1) {
            if (step < 0)
                return false;
            note = p.base + p.notes[active[step % n]] + (step % size / n) * p.interval;
            return open;
        }
        note = p.base + p.notes[active[n - 1]];
        return true;
    }
};

struct Performance {
    Lane lanes[2];
    Meter meter;
    double time = 0, phase[5]{};
    float note[2] = {48, 48}, vibrato = 0, level = 0, target = 0;
    double touchedAt = 0;
    bool last[6]{}, touch = false;
    uint32_t rng = 3472247;
    float noise() {
        rng ^= rng << 13;
        rng ^= rng >> 17;
        rng ^= rng << 5;
        return int32_t(rng) * (1.f / 2147483648.f);
    }
    float oscillator(int index, float rate, double dt) {
        auto &t = phase[index];
        t += rate * dt;
        t -= floor(t);
        return float(t);
    }
    bool rising(int i, float s) {
        bool hi = s > .22f, edge = hi && !last[i];
        last[i] = hi;
        return edge;
    }
    float cv(int i, float normal = 0) const { return i ? meter.cv[i] : normal; }
    void update(const Input &s, const Input &old) {
        bool reset = s.reset != old.reset || !old.power;
        if (reset)
            meter.step = -1;
        const auto &k = s.patch.keyboard;
        const auto &prior = old.patch.keyboard;
        for (int i = 0; i < 2; i++)
            lanes[i].setKeys(s, i, reset || k.mode[i] != prior.mode[i] || k.split != prior.split);
    }
    void control(const Input &s, float dt) {
        time += dt;
        const auto &p = s.patch;
        auto c = meter.cv;
        c[stickX] = p.stick[0];
        c[stickY] = p.stick[1];
        for (int i = 0; i < 2; i++) {
            const auto &d = p.drone[i ? 5 : 2];
            float t = oscillator(i, p.rate[i], dt);
            c[lfoA + i] = mix(t < .5f ? 0 : 1, 1 - fabsf(t * 2 - 1), p.wave[i]);
            c[d3lfo + i] = oscillator(i + 2, d.rate, dt) < .5f;
            if (rising(i, cv(d.clock)))
                c[d3sh + i] = cv(d.sample, noise());
        }
        c[pulse] = oscillator(4, p.pulser, dt) < .5f;
        float clk = cv(p.clock, c[pulse]);
        if (rising(2, clk) || meter.step < 0)
            meter.step = (meter.step + 1) % p.stages;
        c[seq] = p.steps[meter.step];
        c[seqgate] = clk > .22f && p.gates[meter.step];
        const auto &k = p.keyboard;
        bool reset = rising(3, cv(k.reset)), edge = rising(4, cv(k.clock));
        for (int i = 0; i < (k.split ? 2 : 1); i++) {
            c[left + i] =
                lanes[i].advance(k, i, note[i], dt, reset, k.clock, cv(k.clock) > .22f, edge, noise());
            if (!i || k.mode[1] == 2)
                meter.index = lanes[i].step;
        }
        if (!k.split) {
            note[1] = note[0];
            c[right] = c[left];
        }
        if (s.pads[6])
            c[left] = 1;
        if (s.pads[7])
            c[right] = 1;
        meter.note = note[0];
        c[vo] = (note[0] - 24) / 60;
        if (s.count && !touch) {
            target = k.pressureMode == 4 ? (noise() + 1) * .5f : 1;
            touchedAt = time;
        }
        touch = s.count > 0;
        switch (k.pressureMode) {
        case 0:
            target = touch ? s.pressure : 0;
            break;
        case 1:
            target = touch;
            break;
        case 2:
            if (level > .99f)
                target = 0;
            break;
        case 3:
            if (level > .99f)
                target = 0;
            else if (level < .01f)
                target = 1;
            break;
        }
        level += (target - level) * pole(1 / dt, target > level ? k.rise : k.fall);
        c[pressure] = k.split ? (note[1] - 24) / 60 : level;
        vibrato = sin(time * 2 * M_PI * k.vibRate) * k.vibrato *
                  unit((time - touchedAt) / (.0001f + k.vibDelay * 3)) * (k.vibTouch ? level : 1);
    }
};
} // namespace solar
