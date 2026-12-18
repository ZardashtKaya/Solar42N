#pragma once
#include <array>
#include <atomic>
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace solar {
inline float unit(float x) {
    return std::clamp(x, 0.f, 1.f);
}
inline float cube(float x) {
    return x * x * x;
}
inline float mix(float a, float b, float t) {
    return a + (b - a) * t;
}
inline float pole(float sr, float seconds) {
    return -std::expm1(-1.f / (sr * seconds));
}
inline float wrap(float v) {
    return v - std::floor(v);
}
inline float saturate(float v) {
    return v / (1.f + std::abs(v));
}

// Three slots, one publisher and one consumer. Only the middle slot changes
// ownership. Multiple knob messages between blocks intentionally coalesce.
template <class T> class Latest {
    static_assert(std::atomic<unsigned>::is_always_lock_free);
    T slots[3]{};
    static constexpr unsigned pending = 4;
    alignas(64) std::atomic<unsigned> middle{1};
    alignas(64) unsigned writer = 2;
    alignas(64) unsigned reader = 0;

  public:
    void send(const T &v) noexcept {
        slots[writer] = v;
        writer = middle.exchange(writer | pending, std::memory_order_acq_rel) & 3;
    }
    const T *take() noexcept {
        if (!(middle.load(std::memory_order_acquire) & pending))
            return nullptr;
        reader = middle.exchange(reader, std::memory_order_acq_rel) & 3;
        return &slots[reader];
    }
};

enum Signal {
    none,
    d1env,
    d2env,
    d3env,
    d4env,
    d5env,
    d6env,
    Aenv,
    Benv,
    lfoA,
    lfoB,
    d3lfo,
    d6lfo,
    d3sh,
    d6sh,
    stickX,
    stickY,
    pulse,
    seq,
    seqgate,
    vo,
    left,
    right,
    pressure,
    Aout,
    Bout,
    Bosc,
    follow,
    trigger,
    pre,
    signalCount
};
struct Meter {
    float cv[signalCount]{};
    float peaks[2]{};
    float note = 48;
    int step = -1, index = -1;
};
struct Envelope {
    float attack = .05f, decay = .1f, sustain = 1, release = .3f;
    bool hold = false, loop = false;
    int gate = 0;
};
struct Drone {
    Envelope env;
    float tune[5]{}, level[5]{}, modulate[5]{};
    float volt = 1, eye = 0, depth = 0;
    float rate = 1, pitch = 0, mod = 0, noise = 0, amount = 0;
    bool am = false, fm = false;
    int in = 0, sample = 0, clock = 0;
};
struct VCO {
    Envelope env;
    float offset = 0, width = .5f, pwm = 0, amt = 0;
    int waveform = 0, pitch = 0, fm = 0, pulseWidth = 0, vca = 0;
    bool exp = false, sub = false;
};
enum Cartridge {
    Cathedral,
    Magic,
    Time,
    Vibrotrem,
    Filter,
    Vibe,
    Pitch,
    Infinity,
    StringRinger,
    Syntex,
    Orche,
    Digital,
    Generator
};
struct Strip {
    float cutoff = .5f, mod = 0, res = 0;
    int cv = 0, bank = Cathedral, program = 2;
    bool band = false, bypass = false;
};
struct Keyboard {
    int mode[2]{}, split = 0, direction = 0, variation = 0, length = 8, pressureMode = 0;
    float base = 48, tempo = 72, division = 2, interval = 12, glide = 0, vibrato = 0, vibRate = 0,
          vibDelay = 0, rise = 0, fall = 0;
    bool arpHold = false, keyRun = false, vibTouch = false;
    float notes[12]{}, pattern[16]{};
    bool gates[16]{};
    int clock = 0, reset = 0;
};
struct Patch {
    Drone drone[6];
    VCO vco[2];
    Keyboard keyboard;
    Strip strip[2];
    float pan[10][2]{}, rate[2]{}, wave[2]{}, stick[2]{}, pulser = 1, steps[5]{};
    bool gates[5]{};
    float preamp = 0, rise = 0, fall = 0, dist = 0, drive = 0, blend = 0, master = 0, fx[3]{};
    int stages = 5, clock = 0, sync = 0, fxCV[3]{};
    bool link = false;
};
struct Input {
    Patch patch;
    uint32_t revision = 0, reset = 0, tap = 0;
    int keys[12]{}, count = 0;
    bool pads[8]{}, power = false;
    float pressure = 0;
};
} // namespace solar
