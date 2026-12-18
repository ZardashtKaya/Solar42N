#pragma once
#include "Parameters.hpp"
#include <vector>
#include "Utility/dcblock.h"

namespace solar {
// Native port of sound.js's dual cartridge processor. All memory is prepared
// before playback. On program changes invalidate old history without clearing
// several megabytes inside the audio callback.
struct Effect {
    struct Line {
        std::vector<float> data;
        unsigned pos = 0;
        float z = 0;
    };
    Line lines[8];
    std::vector<float> buf;
    unsigned pos = 0, valid = 0;
    float sr, side, phase = 0, head[2]{}, lp = 0, hp = 0, held = 0, rnd = 0, env = 0, angle = 0,
                    modPhase = 0;
    float subSign = 1, subLast = 0, subLevel = 0, stages[6]{};
    unsigned reverse = 0, reverseStart = 0, reverseSize = 0;
    bool armed = true;
    int bank = -1, program = -1;
    float x = 0, y = 0, z = 0, depth = 0, delay = 0, delayTarget = 0, delayCoeff, ratio = 1, ratio2 = 1,
          cut = 0, cut2 = 0, ring = 0;
    float phaser = 0, lfo = 0, lfoTarget = 0, preMod = 0, preTarget = 0, wetMix = 0, fadeStep;
    int div = 1, tickCount = 0;
    bool changing = false;
    explicit Effect(float rate, int channel)
        : buf(size_t(rate * 3)), sr(rate), side(channel), delayCoeff(pole(sr, .026f)),
          fadeStep(1 / (.012f * sr)) {
        constexpr float lengths[] = {.0371f, .0517f, .0593f, .0717f, .0893f, .0977f, .1073f, .1231f};
        for (int i = 0; i < 8; i++)
            lines[i].data.resize(lroundf(sr * lengths[i] * (side ? 1.023f : 1)));
    }
    void configure(const Strip &strip, const float *v, double time, float dt, float noise) {
        const int target = strip.bypass ? -2 : strip.bank;
        changing = bank != target || program != strip.program;
        if (changing && wetMix == 0) {
            bank = target;
            program = strip.program;
            changing = false;
            valid = reverse = 0;
            armed = true;
            head[0] = head[1] = lp = hp = env = phase = angle = modPhase = held = subLevel = 0;
            for (auto &l : lines)
                l.z = 0;
            for (auto &s : stages)
                s = 0;
            x = v[0];
            y = v[1];
            z = v[2];
        }
        if (bank < 0)
            return;
        const float k = pole(1 / dt, .009f);
        x += k * (v[0] - x);
        y += k * (v[1] - y);
        z += k * (v[2] - z);
        float rate = bank == StringRinger ? 22 * powf(48, x) : .07f * powf(120, y);
        phase = wrap(phase + dt * rate);
        lfoTarget = sinf(phase * 2 * M_PI);
        if (phase < dt * rate)
            rnd = noise;
        depth = bank == Infinity ? .78f + .2f * z : .55f + .42f * z;
        delayTarget = sr * (.036f + 1.15f * y * y) * (side ? 1.067f : 1);
        if (!valid)
            delay = delayTarget;
        ratio = exp2f(2 * z - 1);
        if (bank == Pitch) {
            ratio = program == 2 ? exp2f(2 * x - 1) : .5f;
            ratio2 = program == 2 ? exp2f(2 * y - 1) : 2;
        }
        cut = .003f + .8f * x * x;
        cut2 = .003f + .8f * y * y;
        div = 1 + lroundf((1 - x) * (1 - x) * 150);
        ring = rate / sr;
        if (bank == Vibe && !program) {
            float coef = tanf(float(M_PI) * (350 + 2600 * x * (1 + lfo)) / sr);
            phaser = (1 - coef) / (1 + coef);
        }
        if (bank == Generator) {
            ring = (program == 0 ? 28 * powf(22, x) : 30 * powf(20, y)) / sr;
            ratio2 = 12 * powf(12, y) / sr;
        }
        preTarget = sin(time * 1.37 + side);
    }
    float reverb(float input) {
        float sum = 0;
        for (auto &l : lines) {
            const float old = valid >= l.data.size() ? l.data[l.pos] : 0;
            l.z += .52f * (old - l.z);
            sum += l.z;
        }
        for (auto &l : lines) {
            l.data[l.pos] = input * .44f + depth * (l.z - .25f * sum);
            if (++l.pos == l.data.size())
                l.pos = 0;
        }
        return .58f * (lines[0].z - lines[1].z + lines[2].z + lines[3].z - lines[4].z + lines[5].z -
                       lines[6].z - lines[7].z);
    }
    float read(float samples) const {
        if (samples > valid || samples < 1)
            return 0;
        int n = int(samples), a = int(pos) - n;
        if (a < 0)
            a += int(buf.size());
        int b = a ? a - 1 : int(buf.size()) - 1;
        return mix(buf[a], buf[b], samples - n);
    }
    // Both heads have zero weight at their wrap point, including the lower
    // octave shimmer voice. The previous single read head clicked on wrap.
    float shift(int i, float pitch, float base) {
        const float size = .087f * sr;
        float t = head[i] = wrap(head[i] + (1 - pitch) / size);
        float w = 1 - std::abs(2 * t - 1);
        return w * read(base + t * size) + (1 - w) * read(base + wrap(t + .5f) * size);
    }
    float process(float s) {
        if (bank < 0)
            return s;
        wetMix = unit(wetMix + (changing ? -fadeStep : fadeStep));
        delay += delayCoeff * (delayTarget - delay);
        lfo += .08f * (lfoTarget - lfo);
        preMod += .04f * (preTarget - preMod);
        const int m = program;
        float wet = s, feed = 0;
        switch (bank) {
        case Cathedral:
        case Time:
        case Infinity:
        case Magic:
            if (bank == Cathedral && m == 0) {
                const float high = shift(0, 2, 70), low = shift(1, .5f, 100);
                feed = reverb(s + high * x * .36f + low * y * .3f);
                wet = feed + high * x * .55f + low * y * .35f;
                feed *= .28f;
            } else if (bank == Infinity && !m) {
                wet = reverb(read((.01f + .35f * x + .007f * preMod * y) * sr));
            } else {
                float mod = bank == Time && m ? z * (.002f + .004f * lfo) * sr : 0;
                float echo = bank == Magic || bank == Infinity
                                 ? shift(0, bank == Magic && m == 1 ? -ratio : ratio, delay)
                             : bank == Cathedral && m == 1 ? shift(0, 2, delay)
                                                           : read(delay + mod);
                lp += .38f * (echo - lp);
                feed = (bank == Infinity && m == 1 ? saturate(lp * 2.3f) : lp) * x * .92f;
                if (bank == Cathedral || (bank == Time && !m))
                    wet = echo * .7f + reverb(s * .78f + echo * .56f) * (.32f + .82f * z);
                else if (bank == Magic && m == 2) {
                    angle = wrap(angle + 1069.5f / sr);
                    wet = echo * sinf(angle * 2 * M_PI);
                } else
                    wet = bank == Time && m == 1 ? .55f * (echo + s) : echo;
            }
            break;
        case Vibrotrem:
        case Vibe: {
            float a = read((bank == Vibe ? .002f : .012f) * sr *
                           (1 + lfo * .78f * (bank == Vibe && m == 2 ? z : x)));
            if (bank == Vibe && !m) {
                float v = s;
                for (float &stage : stages) {
                    float h = stage - phaser * v;
                    stage = v + phaser * h;
                    v = h;
                }
                wet = .65f * (s + v);
            } else if (bank == Vibe) {
                feed = a * (m == 2 ? x * .9f : .48f);
                wet = .62f * (s + a);
            } else
                wet = m == 0 ? s * (1 - x * .5f * (1 + lfo)) : m == 1 ? a : .6f * (a + s);
            if (m != 2 || bank == Vibrotrem)
                wet += z * reverb(wet);
            break;
        }
        case Pitch: {
            float a = shift(0, ratio, 40), d = shift(1, ratio2, 40);
            wet = m == 2 ? mix(a, d, z) : (m == 0 ? saturate(a * 2) : a) * x + d * y + s * z;
            break;
        }
        case Filter:
            env += (fabsf(s) - env) * .003f;
            hp += cut * (s - hp);
            lp += (m ? cut2 : std::min(.93f, .015f + env * x * 9 + y * .2f)) * (s - hp * z - lp);
            wet = m == 0 ? lp + reverb(lp) * z : m == 1 ? lp - hp * (1 - z) : s - (lp - hp) * z;
            break;
        case Digital:
            if (--tickCount <= 0) {
                tickCount = div;
                held = roundf(s * (1 + 6 * z) * 64) / 64;
            }
            lp += cut2 * (held - lp);
            wet = m == 0 ? lp : m == 1 ? held * (1 + z * lfo) : saturate(held * (1 + y * 8 * fabsf(s)));
            break;
        case Orche: {
            if (fabsf(s) < z * .15f)
                armed = true;
            if (!reverse && (m == 2 || (armed && fabsf(s) > z * .34f))) {
                reverseStart = pos;
                reverseSize = reverse = lroundf(sr * (.05f + x * (m == 1 ? .34f : 1.18f)));
                armed = false;
            }
            wet = 0;
            if (reverse) {
                unsigned n = reverseSize - reverse;
                unsigned offset = m == 2 ? lroundf(n * (1 + z * lfo * .14f)) : n;
                unsigned idx = (reverseStart + buf.size() - offset - 1) % buf.size();
                if (n + offset < valid)
                    wet = buf[idx] * std::min(1.f, std::min(n, reverse) / 128.f);
                reverse--;
                feed = wet * y * .9f;
            }
            break;
        }
        case StringRinger:
            angle = wrap(angle + ring * (m == 2 ? 1 + .5f * rnd : 1 + y * lfo));
            wet = s * (sinf(angle * 2 * M_PI + z * sinf(angle * 6 * M_PI)) + (m == 0 ? .45f * z : 0));
            if (m == 1)
                wet += z * reverb(wet);
            break;
        case Generator: {
            modPhase = wrap(modPhase + ratio2);
            float mod = m == 0 ? sinf(modPhase * 2 * M_PI) * z * 2 : (2 * z - 1) * lfo;
            angle = wrap(angle + ring * (1 + mod));
            float ramp = angle * 2 - 1;
            lp += cut * (ramp - lp);
            wet = .14f * (m == 0 ? sinf(angle * 2 * M_PI) : m == 1 ? ramp : mix(lp, ramp - lp, z));
            break;
        }
        case Syntex: {
            if (s > .015f && subLast <= .015f)
                subSign = -subSign;
            subLast = s;
            subLevel += (fabsf(s) - subLevel) * .005f;
            angle = wrap(angle + (1 + x * 48) / (2 * M_PI * sr));
            float wobble = sinf(angle * 2 * M_PI);
            float src = m == 0 ? read((.012f + .002f * wobble) * sr) : s;
            lp += (.01f + cut * .5f) * (src + subSign * subLevel * z - lp);
            wet = saturate(lp * (1 + 6 * y)) * (m == 1 ? .6f + .4f * wobble : 1);
            break;
        }
        }
        buf[pos] = std::clamp(s + feed, -2.f, 2.f);
        if (++pos == buf.size())
            pos = 0;
        if (valid < buf.size())
            valid++;
        return mix(s, wet, wetMix);
    }
};
} // namespace solar
