// Offline deterministic tests. These run the same renderer as the AVAudioSourceNode.
#include "Instrument.hpp"
#include "PanelMapping.hpp"
#include <cassert>
#include <chrono>
#include <cstdio>
#include <fstream>

using namespace solar;
constexpr int block = 128;
struct Test {
    Instrument synth;
    Input state;
    float l[block]{}, r[block]{};
    Test(float sr) : synth(sr) {
        state.revision = 1;
        state.power = true;
        auto &p = state.patch;
        p.master = .7;
        p.blend = .47;
        p.fx[0] = .32;
        p.fx[1] = .41;
        p.fx[2] = .71;
        p.rise = .002;
        p.fall = .1;
        p.drive = 2;
        for (auto &c : p.pan)
            c[0] = c[1] = .4;
        for (int i = 0; i < 6; i++) {
            auto &d = p.drone[i];
            d.pitch = 43;
            d.amount = .5;
            d.noise = .1;
            for (int j = 0; j < 5; j++) {
                d.tune[j] = 30 + 3 * i + 7 * j;
                d.level[j] = 1;
            }
        }
        p.vco[0].waveform = 1;
        p.vco[1].waveform = 2;
        p.keyboard.notes[1] = 7;
        state.count = 1;
        state.keys[0] = 1;
        for (int i = 0; i < 6; i++)
            state.pads[i] = true;
    }
    void post() {
        ++state.revision;
        synth.apply(state);
    }
    float render(int blocks) {
        float peak = 0;
        for (int i = 0; i < blocks; i++) {
            synth.render(l, r, block);
            for (int j = 0; j < block; j++) {
                assert(std::isfinite(l[j]) && std::isfinite(r[j]));
                peak = std::max({peak, fabsf(l[j]), fabsf(r[j])});
            }
        }
        assert(peak <= .991f);
        return peak;
    }
};

static void checkVoices() {
    for (int i = 0; i < 8; i++) {
        Test t(48000);
        t.state.patch.blend = 0;
        t.state.count = 0;
        for (int j = 0; j < 6; j++)
            t.state.pads[j] = i == j;
        if (i >= 6)
            t.state.patch.vco[i - 6].env.hold = true;
        t.post();
        assert(t.render(200) > .01f);
        if (i >= 6)
            t.state.patch.vco[i - 6].env.hold = false;
        else
            t.state.pads[i] = false;
        t.post();
        t.render(800);
        assert(t.render(12) < .0001f);
    }
    for (int bank = 0; bank <= Generator; bank++) {
        for (int m = 0; m < 3; m++) {
            Test t(44100);
            for (auto &f : t.state.patch.strip) {
                f.bank = bank;
                f.program = m;
            }
            t.state.patch.blend = 1;
            t.state.patch.fx[2] = .1;
            t.post();
            assert(t.render(500) > .001f);
        }
    }
    puts("Eight isolated attacks/releases and 39 wet programs passed");
}
static void checkTransitions(float cutoff) {
    Test t(48000);
    auto &p = t.state.patch;
    for (auto &pad : t.state.pads)
        pad = false;
    p.pan[5][0] = p.pan[5][1] = 0;
    p.pan[4][0] = 1;
    p.pan[4][1] = 0;
    p.blend = 0;
    p.vco[0].waveform = 0;
    p.strip[0].cutoff = cutoff;
    t.post();
    t.render(300);
    float step = 0;
    for (int i = 0; i < 120; i++) {
        float last = t.l[block - 1];
        p.pan[4][0] = i % 2;
        t.post();
        t.render(1);
        for (int j = 0; j < 64; j++) {
            step = std::max(step, fabsf(last - t.l[j]));
            last = t.l[j];
        }
        t.render(6);
    }
    printf("Cutoff %.2f, peak adjacent-sample delta after 120 pan changes: %.6f FS\n", cutoff, step);
    assert(step < .02f);
    t.state.power = false;
    t.post();
    t.render(10);
    assert(t.render(2) == 0);
}
static void measure(float rate) {
    Test t(rate);
    using Clock = std::chrono::steady_clock;
    t.post();
    t.render(300);
    constexpr int blocks = 3000;
    double seconds[blocks];
    for (int i = 0; i < blocks; i++) {
        auto &p = t.state.patch;
        p.strip[0].cutoff = .55f + .4f * sinf(.013f * i);
        p.fx[1] = .32f + .22f * cosf(.021f * i);
        p.vco[0].waveform = (i / 24) % 6;
        p.drone[0].level[0] = (i / 8) % 2;
        auto start = Clock::now();
        t.post();
        t.synth.render(t.l, t.r, block);
        seconds[i] = std::chrono::duration<double>(Clock::now() - start).count();
    }
    std::sort(seconds, seconds + blocks);
    double total = 0;
    for (double s : seconds)
        total += s;
    printf("%.0f Hz / %d frames · mean %.1f us · p99 %.1f us · %.2f%% of block time (mean)\n", rate,
           block, total * 1e6 / blocks, seconds[blocks * 99 / 100] * 1e6,
           100 * total * rate / (block * blocks));
}
static void factoryPatches(const char *filename) {
    NSData *data = [NSData dataWithContentsOfFile:[NSString stringWithUTF8String:filename]];
    NSArray *presets = [NSJSONSerialization JSONObjectWithData:data options:0 error:nullptr];
    assert(presets.count >= 8);
    for (NSDictionary *entry in presets) {
        Test t(48000);
        update(t.state, @{@"p" : entry[@"patch"]});
        t.post();
        assert(t.render(500) > .01f);
    }
    puts("Factory presets passed");
}
int main(int argc, char **argv) {
    @autoreleasepool {
        checkVoices();
        checkTransitions(.5f);
        checkTransitions(.95f);
        if (argc > 1)
            factoryPatches(argv[1]);
        for (auto sr : {44100.f, 48000.f, 96000.f})
            measure(sr);
    }
}
