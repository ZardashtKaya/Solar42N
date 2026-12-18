#pragma once
#include "Effects.hpp"
#include "Performance.hpp"
#include "Control/adsr.h"
#include "Synthesis/oscillator.h"

namespace solar {
using Osc = daisysp::Oscillator;
using daisysp::fonepole;
struct Tone {
    Osc osc;
    float hz = 0, target = 0, level = 0;
    void init(float sr, int wave) {
        osc.Init(sr);
        osc.SetWaveform(wave);
        osc.SetAmp(1);
    }
    void tune(float freq) {
        target = freq;
        if (!hz)
            hz = freq;
    }
    float play(float detune, float sr, float smoothing) {
        fonepole(hz, target, smoothing);
        osc.SetFreq(std::clamp(hz * detune, 1.f, .45f * sr));
        return osc.Process();
    }
};

struct Melodic {
    Osc sine, tri, saw, pulse, sub;
    float pitch = 48, hz = 0, target = 0, width = .5f, widthTarget = .5f, cross = 0, crossTarget = 0;
    float weights[6]{}, bass = 0, level = 0, offset = 0, lastSample = 0;
    void init(float sr) {
        auto prepare = [&](Osc &osc, int wave, float gain) {
            osc.Init(sr);
            osc.SetWaveform(wave);
            osc.SetAmp(gain);
        };
        prepare(sine, Osc::WAVE_SIN, 1);
        prepare(tri, Osc::WAVE_TRI, -1);
        prepare(saw, Osc::WAVE_POLYBLEP_SAW, -1);
        prepare(pulse, Osc::WAVE_POLYBLEP_SQUARE, 1 / .707f);
        prepare(sub, Osc::WAVE_POLYBLEP_SQUARE, 1 / .707f);
    }
    void sync() {
        sine.Reset();
        tri.Reset();
        saw.Reset();
        pulse.Reset();
        resetting = true;
    }
    float play(const VCO &v, float fm, float sr, float smooth, float quick) {
        fonepole(hz, target, quick);
        fonepole(width, widthTarget, smooth);
        fonepole(cross, crossTarget, smooth);
        float rate = hz;
        if (cross > .00001f)
            rate *= v.exp ? exp2f(fm * cross * 2) : std::max(.02f, 1 + fm * cross * 2);
        rate = std::clamp(rate, 1.f, .45f * sr);
        sine.SetFreq(rate);
        tri.SetFreq(rate);
        saw.SetFreq(rate);
        pulse.SetFreq(rate);
        sub.SetFreq(rate * .5f);
        pulse.SetPw(width);
        float a = sine.Process(), b = tri.Process(), c = saw.Process(), d = pulse.Process();
        float values[] = {a, b, c, d, c * (2 * width - 1), mix(a, b, width)}, sample = 0;
        for (int j = 0; j < 6; j++) {
            fonepole(weights[j], j == v.waveform, smooth);
            sample += weights[j] * values[j];
        }
        fonepole(bass, v.sub, smooth);
        sample = sample * (1 - .26f * bass) + sub.Process() * .36f * bass;
        if (resetting) {
            offset = lastSample - sample;
            resetting = false;
        }
        sample += offset;
        offset *= 1 - quick;
        return lastSample = sample;
    }
    bool resetting = false;
};

struct Output {
    Effect fx;
    daisysp::DcBlock dc;
    float band = 0, low = 0, g = 0, damping = 1, mode = 0, gTarget = 0, dTarget = 1, modeTarget = 0;
    Output(float sr, int i) : fx(sr, i) { dc.Init(sr); }
    void tune(const Strip &strip, float cv, float sr, int i) {
        float hz = std::clamp(36 * powf(420, strip.cutoff + strip.mod * cv * .55f), 27.f, sr * .39f);
        gTarget = tanf(float(M_PI) * hz * (i ? 1.008f : 1) / sr);
        dTarget = 1.84f - 1.78f * powf(strip.res, .65f);
        modeTarget = strip.band;
    }
    float process(float x, float smooth, float dist, float drive, float blend, float master) {
        fonepole(g, gTarget, smooth);
        fonepole(damping, dTarget, smooth);
        fonepole(mode, modeTarget, smooth);
        float b = (band + g * (x - low)) / (1 + g * (g + damping)), l = low + g * b;
        band = 2 * b - band;
        low = 2 * l - low;
        float dry = mix(l, b, mode) * (.75f + damping * .15f);
        dry = mix(dry, saturate(dry * drive) * .75f, dist);
        // Preserve a linear clean path. Only bend peaks above the knee.
        float y = dc.Process(mix(dry, fx.process(dry), blend)) * master;
        if (fabsf(y) > .8f)
            y = copysignf(.8f + .19f * tanhf((fabsf(y) - .8f) / .19f), y);
        return y;
    }
};

struct Instrument {
    const float sr, smooth, quick, decay, muteStep;
    Input input;
    Performance perf;
    Output output[2];
    Tone osc[22];
    Melodic melodic[2];
    daisysp::Adsr envelopes[8];
    bool gate[8]{};
    float pan[10][2]{}, env[8]{}, fm[6]{}, noise[2]{}, amount[2]{};
    float master = 0, dist = 0, drive = 1, blend = 0, hit = 0, level = 0, rise = 0, fall = 0, preamp = 0,
          fade = 0;
    int untilControl = 0;
    explicit Instrument(float rate)
        : sr(rate), smooth(pole(sr, .004f)), quick(pole(sr, .0008f)), decay(expf(-1 / (sr * .036f))),
          muteStep(1 / (sr * .012f)), output{{rate, 0}, {rate, 1}} {
        for (auto &e : envelopes)
            e.Init(sr);
        for (int i = 0; i < 22; i++)
            osc[i].init(sr, i < 20 ? Osc::WAVE_POLYBLEP_SAW : Osc::WAVE_POLYBLEP_SQUARE);
        for (auto &v : melodic)
            v.init(sr);
    }
    void apply(const Input &next) {
        perf.update(next, input);
        if (next.tap != input.tap)
            hit = 1;
        if (next.revision != input.revision) {
            for (int i = 0; i < 8; i++) {
                const auto &e = i < 6 ? next.patch.drone[i].env : next.patch.vco[i - 6].env;
                envelopes[i].SetTime(daisysp::ADSR_SEG_ATTACK, e.attack);
                envelopes[i].SetDecayTime(e.decay);
                envelopes[i].SetReleaseTime(e.release);
                envelopes[i].SetSustainLevel(e.sustain);
            }
            rise = pole(sr, next.patch.rise);
            fall = pole(sr, next.patch.fall);
        }
        input = next;
    }
    float frequency(float pitch) const { return std::clamp(daisysp::mtof(pitch), 1.f, sr * .43f); }
    void control() {
        constexpr int interval = 32;
        untilControl = interval;
        const float dt = interval / sr;
        const auto &p = input.patch;
        perf.control(input, dt);
        auto c = perf.meter.cv;
        for (int i = 0; i < 8; i++) {
            const auto &e = i < 6 ? p.drone[i].env : p.vco[i - 6].env;
            c[d1env + i] = env[i];
            gate[i] = e.hold || (i < 6 ? (input.pads[i] || perf.cv(e.gate) > .22f)
                                       : perf.cv(e.gate, c[left + i - 6]) > .22f);
            if (e.loop)
                gate[i] = gate[i] ? env[i] < .99f : env[i] < .01f;
        }
        for (int i = 0; i < 6; i++) {
            const auto &d = p.drone[i];
            if (i % 3 == 2) {
                int j = i / 3;
                float mod = (c[d3lfo + j] - .5f) * 2 + perf.cv(d.in);
                osc[20 + j].tune(frequency(d.pitch + (d.fm ? mod * 24 * d.mod : 0)));
            } else if (gate[i] || env[i] > 0) {
                int offset = (i - i / 3) * 5;
                float mod = perf.cv(d.in, d.eye) * d.depth;
                for (int j = 0; j < 5; j++) {
                    int idx = offset + j;
                    float drift = .046f * sin(perf.time * (.18 + .043 * idx) + idx);
                    osc[idx].tune(frequency(d.tune[j] + d.modulate[j] * mod * 20 + drift));
                }
            }
        }
        float params[3];
        for (int j = 0; j < 3; j++)
            params[j] = unit(p.fx[j] + perf.cv(p.fxCV[j]));
        for (int i = 0; i < 2; i++) {
            const auto &v = p.vco[i];
            auto &m = melodic[i];
            float target = perf.cv(v.pitch, (perf.note[i] - 24) / 60) * 60 + 24;
            fonepole(m.pitch, target,
                     p.keyboard.glide ? pole(1 / dt, .001f + cube(p.keyboard.glide) * 1.4f) : 1);
            float mod = perf.cv(v.fm) * v.amt;
            m.target = frequency(m.pitch + v.offset + perf.vibrato + (v.exp ? 24 * mod : 0)) *
                       (v.exp ? 1 : std::max(.01f, 1 + 2 * mod));
            if (!m.hz)
                m.hz = m.target;
            m.widthTarget = std::clamp(v.width + perf.cv(v.pulseWidth) * v.pwm, .02f, .98f);
            m.crossTarget = i && !v.fm ? v.amt : 0;
            if (!i && perf.rising(5, perf.cv(p.sync))) {
                m.sync();
            }
            const auto &f = p.strip[p.link ? 0 : i];
            output[i].tune(f, perf.cv(f.cv, perf.cv(p.strip[0].cv)), sr, i);
            output[i].fx.configure(p.strip[i], params, perf.time, dt, perf.noise());
        }
        c[follow] = unit(level * 3);
        c[trigger] = c[follow] > .3f;
        c[pre] = level;
    }
    float drone(int i) {
        if (env[i] == 0)
            return 0;
        const auto &d = input.patch.drone[i];
        if (i % 3 == 2) {
            int j = i / 3;
            fonepole(noise[j], d.noise, smooth);
            float am = (d.am ? 1 - d.mod * (1 - perf.cv(d3lfo + j)) : 1) * unit(d.amount * 20);
            fonepole(amount[j], am, quick);
            return env[i] * (osc[20 + j].play(1, sr, quick) * (.44f / .707f) * amount[j] +
                             perf.noise() * noise[j] * .6f);
        }
        int offset = (i - i / 3) * 5;
        fonepole(fm[i], std::max(0.f, .5f - d.volt) * .37f, smooth);
        float sum = 0;
        for (int j = 0; j < 5; j++) {
            auto &o = osc[offset + j];
            fonepole(o.level, d.level[j], smooth);
            sum -= o.play(1 + sum * fm[i], sr, quick) * o.level;
        }
        return sum * .275f * env[i];
    }
    void render(float *l, float *r, unsigned n, const float *external = nullptr,
                const float *mic = nullptr) noexcept {
        const auto &p = input.patch;
        auto &meter = perf.meter;
        meter.peaks[0] = meter.peaks[1] = 0;
        for (unsigned j = 0; j < n; j++) {
            if (!untilControl)
                control();
            untilControl--;
            for (int i = 0; i < 8; i++)
                env[i] = envelopes[i].Process(gate[i]);
            float a = melodic[0].play(p.vco[0], 0, sr, smooth, quick);
            float b = melodic[1].play(p.vco[1], a, sr, smooth, quick);
            meter.cv[Bosc] = b;
            for (int i = 0; i < 2; i++) {
                auto &v = melodic[i];
                fonepole(v.level, unit(perf.cv(p.vco[i].vca, env[6 + i])), quick);
                meter.cv[Aout + i] = (i ? b : a) * .5f * v.level;
            }
            float tap = 0;
            if (hit > .000001f) {
                tap = hit * (.58f * perf.noise() + .42f * sin(perf.time * 1380));
                hit *= decay;
            }
            fonepole(preamp, p.preamp, smooth);
            float src = saturate((tap + (mic ? mic[j] : 0)) * preamp);
            fonepole(level, fabsf(src), fabsf(src) > level ? rise : fall);
            float ch[] = {drone(0),       drone(1),       drone(2), external ? external[j] : 0,
                          meter.cv[Aout], meter.cv[Bout], src,      drone(3),
                          drone(4),       drone(5)};
            float mixdown[2]{};
            for (int i = 0; i < 10; i++)
                for (int side = 0; side < 2; side++) {
                    fonepole(pan[i][side], p.pan[i][side], smooth);
                    mixdown[side] += ch[i] * pan[i][side];
                }
            fonepole(master, p.master, smooth);
            fonepole(dist, p.dist, smooth);
            fonepole(drive, p.drive, smooth);
            fonepole(blend, p.blend, smooth);
            fade = unit(fade + (input.power ? muteStep : -muteStep));
            l[j] = output[0].process(mixdown[0], smooth, dist, drive, blend, master) * fade;
            r[j] = output[1].process(mixdown[1], smooth, dist, drive, blend, master) * fade;
            meter.peaks[0] = std::max(meter.peaks[0], fabsf(l[j]));
            meter.peaks[1] = std::max(meter.peaks[1], fabsf(r[j]));
        }
    }
};
} // namespace solar
