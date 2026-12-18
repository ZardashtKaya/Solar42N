// Main-thread translation of the existing panel schema. No Foundation objects
// or string lookups are used by the audio render block.
#pragma once
#import <Foundation/Foundation.h>
#include "Parameters.hpp"
namespace solar {
static NSArray<NSString *> *const signals = @[
    @"",       @"d1env", @"d2env", @"d3env",   @"d4env",   @"d5env", @"d6env", @"Aenv",
    @"Benv",   @"lfoA",  @"lfoB",  @"d3lfo",   @"d6lfo",   @"d3sh",  @"d6sh",  @"stickX",
    @"stickY", @"pulse", @"seq",   @"seqgate", @"vo",      @"left",  @"right", @"pressure",
    @"Aout",   @"Bout",  @"Bosc",  @"follow",  @"trigger", @"pre"
];
static int choice(NSArray *options, id key) {
    NSUInteger idx = key ? [options indexOfObject:key] : NSNotFound;
    return idx == NSNotFound ? 0 : (int)idx;
}
static void update(Input &s, NSDictionary *msg) {
    if (msg[@"power"])
        s.power = [msg[@"power"] boolValue];
    if ([msg[@"reset"] boolValue])
        ++s.reset;
    if ([msg[@"tap"] boolValue])
        ++s.tap;
    if (NSArray *keys = msg[@"keys"]) {
        s.count = (int)std::min<NSUInteger>(keys.count, 12);
        for (int j = 0; j < s.count; j++)
            s.keys[j] = std::clamp([keys[j] intValue], 0, 11);
        NSArray *pads = msg[@"pads"];
        for (int j = 0; j < 8; j++)
            s.pads[j] = j < pads.count && [pads[j] boolValue];
        s.pressure = unit([msg[@"pressure"] floatValue]);
    }
    NSDictionary *p = msg[@"p"];
    if (!p)
        return;
    s.revision++;
    auto &t = s.patch;
    NSDictionary *w = p[@"wires"];
    auto number = [&](NSString *key) { return [p[key] floatValue]; };
    auto knob = [&](NSString *key) { return unit(number(key)); };
    auto wire = [&](NSString *key) { return choice(signals, w[key]); };
    auto array = [&](NSString *key, int i) {
        NSArray *a = p[key];
        return i < a.count ? [a[i] floatValue] : 0.f;
    };
    auto envelope = [&](Envelope &e, NSString *base, bool melodic) {
        e.attack = 4.615f * (.002f + 1.9f * cube(knob([base stringByAppendingString:@"att"])));
        e.release = .003f + 3.4f * cube(knob([base stringByAppendingString:@"rls"]));
        e.hold = knob([base stringByAppendingString:@"hold"]);
        e.gate = wire([base stringByAppendingString:@"gate"]);
        if (melodic) {
            e.loop = knob([base stringByAppendingString:@"loop"]);
            e.decay = .002f + 3.4f * cube(knob([base stringByAppendingString:@"dec"]));
            e.sustain = knob([base stringByAppendingString:@"sus"]);
        }
    };
    for (int i = 0; i < 6; i++) {
        auto &d = t.drone[i];
        NSString *prefix = [NSString stringWithFormat:@"d%d", i + 1];
        auto val = [&](NSString *key) { return knob([prefix stringByAppendingString:key]); };
        envelope(d.env, prefix, false);
        d.in = wire([prefix stringByAppendingString:@"in"]);
        if (i % 3 == 2) {
            d.rate = .25f * powf(480, val(@"rate")) / (val(@"slow") ? 10 : 1);
            d.amount = val(@"pitch");
            d.pitch = 24 + 48 * d.amount + (val(@"low") ? 0 : 24) - val(@"divider") * 22;
            d.mod = val(@"mod");
            d.noise = val(@"noise");
            d.am = val(@"am");
            d.fm = val(@"fm");
            d.sample = wire([prefix stringByAppendingString:@"sample"]);
            d.clock = wire([prefix stringByAppendingString:@"clock"]);
        } else {
            d.volt = val(@"volt");
            d.eye = val(@"eye") - .5f;
            d.depth = val(@"cv");
            for (int j = 0; j < 5; j++) {
                d.tune[j] =
                    12 + 7 * j + 60 * val([NSString stringWithFormat:@"%dtune", j]) - 15 * (1 - d.volt);
                d.level[j] = 1 - val([NSString stringWithFormat:@"%dmute", j]);
                d.modulate[j] = val([NSString stringWithFormat:@"%dmod", j]);
            }
        }
    }
    for (int i = 0; i < 2; i++) {
        auto &v = t.vco[i];
        NSString *k = i ? @"B" : @"A", *l = i ? @"R" : @"L";
        auto val = [&](NSString *key) { return knob([k stringByAppendingString:key]); };
        auto jack = [&](NSString *key) { return wire([k stringByAppendingString:key]); };
        envelope(v.env, k, true);
        int oct = (int)number([k stringByAppendingString:@"oct"]);
        v.offset = (val(@"tune") - .5f) * 12 + (oct == 0 ? 36 : oct == 2 ? -12 : 0);
        v.width = val(@"pw");
        v.pwm = val(@"pwm");
        v.amt = val(@"amt");
        v.waveform = lroundf(val(@"wave") * 5);
        v.exp = val(@"exp");
        v.sub = val(@"sub");
        v.pitch = jack(@"vo");
        v.fm = jack(@"cv");
        v.pulseWidth = jack(@"pulse");
        v.vca = jack(@"vca");
        int speed = (int)number([@"speed" stringByAppendingString:k]);
        t.rate[i] = .024f * powf(300, knob([@"rate" stringByAppendingString:k])) *
                    (speed == 0   ? 6
                     : speed == 2 ? 10
                                  : 1);
        t.wave[i] = knob([@"wave" stringByAppendingString:k]);
        auto &f = t.strip[i];
        f.cv = wire([@"filter" stringByAppendingString:l]);
        f.mod = knob([@"mod" stringByAppendingString:l]);
        f.band = knob([@"bp" stringByAppendingString:l]);
        f.cutoff = knob([@"freq" stringByAppendingString:l]);
        f.res = knob([@"res" stringByAppendingString:l]);
        f.bank = choice(
            @[
                @"Cathedral", @"Magic", @"Time", @"Vibrotrem", @"Filter", @"Vibe", @"Pitch Shifter",
                @"Infinity", @"String Ringer", @"Syntex-1", @"Orche", @"Digital", @"Generator"
            ],
            p[[@"cart" stringByAppendingString:l]]);
        f.program = (int)number([@"fx" stringByAppendingString:l]);
        f.bypass = knob([@"bypass" stringByAppendingString:l]);
    }
    t.link = knob(@"link");
    t.sync = wire(@"Async");
    t.stick[0] = number(@"stickX") + 2 * knob(@"joyX") - 1;
    t.stick[1] = number(@"stickY") + 2 * knob(@"joyY") - 1;
    t.pulser = .24f * powf(50, knob(@"pulser"));
    t.clock = wire(@"clock");
    t.stages = number(@"stages") == 0 ? 4 : number(@"stages") == 1 ? 5 : 3;
    for (int i = 0; i < 5; i++) {
        t.steps[i] = knob([NSString stringWithFormat:@"step%d", i]);
        t.gates[i] = knob([NSString stringWithFormat:@"gate%d", i]);
    }
    for (int i = 0; i < 10; i++) {
        float a = knob([NSString stringWithFormat:@"pan%d", i]) * M_PI_2;
        float amp = powf(knob([NSString stringWithFormat:@"vol%d", i]), 1.5f);
        t.pan[i][0] = cosf(a) * amp;
        t.pan[i][1] = sinf(a) * amp;
    }
    t.preamp = knob(@"pre") * 5;
    t.rise = .001f + cube(knob(@"rise"));
    t.fall = .008f + cube(knob(@"fall"));
    t.dist = knob(@"dist");
    t.drive = 1.8f + 25 * knob(@"gain");
    t.blend = knob(@"blend");
    t.master = powf(knob(knob(@"monitor") ? @"phones" : @"master"), 1.5f) * 1.38f;
    for (int i = 0; i < 3; i++) {
        NSString *key = @[ @"X", @"Y", @"Z" ][i];
        t.fx[i] = knob(key);
        t.fxCV[i] = wire([@"fx" stringByAppendingString:key]);
    }
    auto &k = t.keyboard;
    NSArray *modes = @[ @"Keyboard", @"Arpeggiator", @"Sequencer" ];
    k.mode[0] = choice(modes, p[@"mode"]);
    k.mode[1] = choice(modes, p[@"modeB"]);
    k.split = number(@"split");
    k.base = 36 + number(@"octave") * 12 + number(@"root");
    k.tempo = number(@"tempo");
    k.division = number(@"division");
    k.interval = number(@"interval");
    k.variation = std::clamp((int)number(@"variation"), 0, 3);
    k.length = std::clamp((int)number(@"length"), 2, 16);
    k.direction = choice(@[ @"Forward", @"Reverse", @"Pendulum", @"Random" ], p[@"direction"]);
    k.arpHold = knob(@"arpHold");
    k.keyRun = knob(@"keyRun");
    k.glide = knob(@"glide");
    k.vibrato = knob(@"vibrato");
    k.vibRate = number(@"vibRate");
    k.vibDelay = knob(@"vibDelay");
    k.vibTouch = knob(@"vibTouch");
    k.pressureMode = choice(@[ @"Pressure", @"ASR", @"AD", @"Loop", @"Random" ], p[@"pressureMode"]);
    k.rise = .001f + 2 * cube(knob(@"pressureRise"));
    k.fall = .001f + 2 * cube(knob(@"pressureFall"));
    k.clock = wire(@"keyclock");
    k.reset = wire(@"reset");
    for (int i = 0; i < 12; i++)
        k.notes[i] = array(@"notes", i);
    for (int i = 0; i < 16; i++) {
        k.pattern[i] = array(@"pattern", i);
        k.gates[i] = array(@"gates", i);
    }
}
} // namespace solar
