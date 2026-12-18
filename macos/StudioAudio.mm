#import "StudioAudio.h"
#import <AVFoundation/AVFoundation.h>
#import <AudioToolbox/AudioToolbox.h>
#include <memory>
#include <thread>
#include <mach/mach_time.h>
#include "PanelMapping.hpp"
#include "Instrument.hpp"
#include "AudioOutputs.hpp"

namespace {
using namespace solar;
NSError *failure(OSStatus status, NSString *name) {
    return [NSError
        errorWithDomain:NSOSStatusErrorDomain
                   code:status
               userInfo:@{
                   NSLocalizedDescriptionKey : [NSString stringWithFormat:@"%@ (%d)", name, (int)status]
               }];
}
struct Loop {
    std::vector<float> samples;
    size_t index = 0, fade = 0;
    float next() {
        size_t n = samples.size();
        float x = samples[index];
        if (index < fade)
            x *= float(index) / fade;
        if (index >= n - fade) {
            size_t i = index - (n - fade);
            x = mix(x, samples[i], float(i) / fade);
        }
        if (++index >= n)
            index = fade;
        return x;
    }
};
struct Capture {
    ExtAudioFileRef file = nullptr;
    NSURL *url = nil;
    OSStatus status = noErr;
    ~Capture() {
        if (file)
            ExtAudioFileDispose(file);
    }
};
struct Render {
    Instrument synth;
    Latest<Input> messages;
    Latest<Meter> status;
    Meter report;
    unsigned frames = 0;
    std::atomic<Loop *> loops[2]{{nullptr}, {nullptr}};
    std::atomic<Capture *> writer{nullptr};
    std::atomic<bool> reading{false};
    float scratch[2][512]{}, last[2]{};
    bool mute;
    std::atomic<bool> routingMuted{true};
    float monitorGain = 0;
    double secondsPerTick;
    uint64_t callbacks = 0, overruns = 0, maxTicks = 0;
    double tickSum = 0;
    uint64_t frameSum = 0;
    std::atomic<float> utilization{0};
    std::atomic<uint64_t> count{0}, late{0}, longest{0};
    Render(double sr, bool muted) : synth(sr), mute(muted) {
        mach_timebase_info_data_t info;
        mach_timebase_info(&info);
        secondsPerTick = double(info.numer) / info.denom * 1e-9;
    }
    ~Render() {
        delete loops[0].load();
        delete loops[1].load();
        delete writer.load();
    }
    // Only the background disposal queue waits. The callback never waits on
    // the graph, UI, decoder, allocator, or recording finalizer.
    void waitForReader() {
        while (reading.load())
            std::this_thread::sleep_for(std::chrono::microseconds(100));
    }
    OSStatus render(UInt32 n, AudioBufferList *out) noexcept {
        if (out->mNumberBuffers != 2 || !out->mBuffers[0].mData || !out->mBuffers[1].mData)
            return kAudio_ParamError;
        auto start = mach_absolute_time();
        float *left = (float *)out->mBuffers[0].mData, *right = (float *)out->mBuffers[1].mData;
        if (const Input *s = messages.take())
            synth.apply(*s);
        reading.store(true);
        Loop *sources[] = {loops[0].load(), loops[1].load()};
        auto *capture = writer.load();
        for (unsigned offset = 0; offset < n; offset += 512) {
            unsigned size = std::min(512u, n - offset);
            const float *inputs[] = {static_cast<const float *>(nullptr),
                                     static_cast<const float *>(nullptr)};
            for (int i = 0; i < 2; i++) {
                if (!sources[i] && fabsf(last[i]) < 1e-7f)
                    continue;
                inputs[i] = scratch[i];
                for (unsigned j = 0; j < size; j++) {
                    if (sources[i])
                        last[i] = sources[i]->next();
                    else
                        last[i] *= .994f;
                    scratch[i][j] = last[i];
                }
            }
            synth.render(left + offset, right + offset, size, inputs[0], inputs[1]);
            for (int i = 0; i < 2; i++)
                report.peaks[i] = std::max(report.peaks[i], synth.perf.meter.peaks[i]);
        }
        if (capture && capture->status == noErr)
            capture->status = ExtAudioFileWriteAsync(capture->file, n, out);
        reading.store(false);
        if (mute) {
            std::fill_n(left, n, 0.f);
            std::fill_n(right, n, 0.f);
        } else {
            // Fade only the monitor feed, downstream of the recorder.
            const float target = routingMuted.load(std::memory_order_relaxed) ? 0.f : 1.f;
            if (monitorGain != 1 || target != 1) {
                const float step = (target ? 1.f : -1.f) / (.009f * synth.sr);
                for (unsigned i = 0; i < n; i++) {
                    monitorGain = unit(monitorGain + step);
                    left[i] *= monitorGain;
                    right[i] *= monitorGain;
                }
            }
        }
        frames += n;
        if (frames >= synth.sr / 40) {
            auto m = synth.perf.meter;
            for (int i = 0; i < 2; i++) {
                m.peaks[i] = report.peaks[i];
                report.peaks[i] = 0;
            }
            status.send(m);
            frames = 0;
        }
        auto elapsed = mach_absolute_time() - start;
        tickSum += elapsed;
        frameSum += n;
        utilization.store(float(tickSum * secondsPerTick * synth.sr / frameSum * 100),
                          std::memory_order_relaxed);
        maxTicks = std::max(elapsed, maxTicks);
        if (elapsed * secondsPerTick * synth.sr > n)
            overruns++;
        count.store(++callbacks, std::memory_order_relaxed);
        late.store(overruns, std::memory_order_relaxed);
        longest.store(maxTicks, std::memory_order_relaxed);
        return noErr;
    }
};

// Apply a 3 ms ramp to each end of an exported take, off the render
// thread. Only the two edge regions of the 24-bit stereo file are touched.
OSStatus fadeRecording(NSURL *url, double sr) {
    AudioFileID file = nullptr;
    OSStatus err = AudioFileOpenURL((__bridge CFURLRef)url, kAudioFileReadWritePermission,
                                    kAudioFileWAVEType, &file);
    if (err)
        return err;
    UInt64 bytes = 0;
    UInt32 size = sizeof(bytes);
    err = AudioFileGetProperty(file, kAudioFilePropertyAudioDataByteCount, &size, &bytes);
    const UInt32 frames = std::min<UInt64>(bytes / 12, UInt64(sr * .003));
    std::vector<UInt8> buf(frames * 6);
    for (int side = 0; side < 2 && !err && frames > 1; side++) {
        UInt32 count = buf.size();
        SInt64 offset = side ? bytes - count : 0;
        err = AudioFileReadBytes(file, false, offset, &count, buf.data());
        if (err || count != buf.size()) {
            if (!err)
                err = kAudioFileInvalidFileError;
            break;
        }
        for (unsigned i = 0; i < frames; i++) {
            float gain = float(side ? frames - i - 1 : i) / (frames - 1);
            for (int c = 0; c < 2; c++) {
                auto *d = &buf[6 * i + 3 * c];
                int sample = (d[0] | (d[1] << 8) | (d[2] << 16));
                if (sample & 0x800000)
                    sample -= 0x1000000;
                uint32_t value = uint32_t(lroundf(sample * gain));
                for (int b = 0; b < 3; b++)
                    d[b] = uint8_t(value >> (8 * b));
            }
        }
        err = AudioFileWriteBytes(file, false, offset, &count, buf.data());
    }
    AudioFileClose(file);
    return err;
}

OSStatus loadFile(NSURL *url, double rate, Loop &loop) {
    ExtAudioFileRef file = nullptr;
    OSStatus err = ExtAudioFileOpenURL((__bridge CFURLRef)url, &file);
    if (err)
        return err;
    AudioStreamBasicDescription format = {
        rate, kAudioFormatLinearPCM, kAudioFormatFlagsNativeFloatPacked, 4, 1, 4, 1, 32, 0};
    err = ExtAudioFileSetProperty(file, kExtAudioFileProperty_ClientDataFormat, sizeof(format), &format);
    std::array<float, 8192> block;
    while (!err) {
        UInt32 n = block.size();
        AudioBufferList list = {1, {{1, sizeof(block), block.data()}}};
        err = ExtAudioFileRead(file, &n, &list);
        if (!n || err)
            break;
        try {
            loop.samples.insert(loop.samples.end(), block.begin(), block.begin() + n);
        } catch (const std::bad_alloc &) {
            err = memFullErr;
            break;
        }
    }
    ExtAudioFileDispose(file);
    if (err || loop.samples.empty())
        return err ? err : kAudioFileInvalidFileError;
    loop.fade = std::min(loop.samples.size() / 4, size_t(rate * .008));
    // The first pass fades in; subsequent wraps overlap the start and end.
    return noErr;
}
} // namespace

@implementation StudioAudio {
    AVAudioEngine *_engine;
    AVAudioSourceNode *_source;
    std::shared_ptr<Render> _render;
    solar::Input _input;
    solar::Meter _meter;
    BOOL _muted;
    NSUInteger _generation;
    UInt32 _firstChannel;
    AudioObjectPropertyListenerBlock _listener;
    void (^_changed)(void);
    dispatch_queue_t _files;
}
- (instancetype)initWithMutedOutput:(BOOL)mute {
    if ((self = [super init])) {
        _muted = mute;
        _files = dispatch_queue_create("local.solar42n.files", DISPATCH_QUEUE_SERIAL);
    }
    return self;
}
- (double)sampleRate {
    return _render ? _render->synth.sr : 0;
}
- (void)send:(NSDictionary *)message {
    solar::update(_input, message);
    if (_render)
        _render->messages.send(_input);
}
+ (NSArray<NSDictionary<NSString *, id> *> *)outputDevices {
    return routing::devices();
}
+ (uint32_t)defaultOutputID {
    return routing::systemOutput();
}

- (void)observeOutputs:(void (^)(void))handler {
    _changed = [handler copy];
    if (_listener)
        return;
    __weak StudioAudio *weakSelf = self;
    _listener = ^(UInt32, const AudioObjectPropertyAddress *) {
        StudioAudio *owner = weakSelf;
        if (owner && owner->_changed)
            owner->_changed();
    };
    for (auto selector : {kAudioHardwarePropertyDevices, kAudioHardwarePropertyDefaultOutputDevice}) {
        AudioObjectPropertyAddress key{selector, kAudioObjectPropertyScopeGlobal,
                                       kAudioObjectPropertyElementMain};
        AudioObjectAddPropertyListenerBlock(routing::systemID, &key, dispatch_get_main_queue(),
                                            _listener);
    }
}
- (void)dealloc {
    if (_listener)
        for (auto selector : {kAudioHardwarePropertyDevices, kAudioHardwarePropertyDefaultOutputDevice}) {
            AudioObjectPropertyAddress key{selector, kAudioObjectPropertyScopeGlobal,
                                           kAudioObjectPropertyElementMain};
            AudioObjectRemovePropertyListenerBlock(routing::systemID, &key, dispatch_get_main_queue(),
                                                   _listener);
        }
}
- (void)rampDown {
    if (_render)
        _render->routingMuted.store(true);
}
- (void)pauseRoute {
    [self rampDown];
    [_engine stop];
}
- (BOOL)isRunningOnDevice:(uint32_t)device firstChannel:(uint32_t)first {
    return _engine.running && first == _firstChannel &&
           routing::matches(_engine.outputNode, device, first);
}

- (BOOL)startOnDevice:(uint32_t)device firstChannel:(uint32_t)first error:(NSError **)error {
    ++_generation;
    const UInt32 count = device ? routing::channels(device) : 0;
    if (!count || (first && first >= count)) {
        if (error)
            *error = failure(kAudio_ParamError, @"Output is unavailable. Choose another audio output");
        return NO;
    }
    _input.power = true;
    if ([self isRunningOnDevice:device firstChannel:first]) {
        _render->messages.send(_input);
        _render->routingMuted.store(false);
        return YES;
    }

    // Configure a fresh device graph before retiring the old one. The DSP,
    // loop buffers and recording keep their original rate across route changes.
    AVAudioEngine *candidate = [AVAudioEngine new];
    AVAudioOutputNode *output = candidate.outputNode;
    if (![output.AUAudioUnit setDeviceID:device error:error])
        return NO;
    const double rate = [output outputFormatForBus:0].sampleRate;
    if (rate < 8000 || rate > 384000) {
        if (error)
            *error = failure(kAudio_ParamError, @"Invalid output sample rate");
        return NO;
    }
    auto state = _render ? _render : std::make_shared<Render>(rate, _muted);
    AVAudioFormat *format = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:state->synth.sr
                                                                           channels:2];
    AVAudioSourceNode *source = [[AVAudioSourceNode alloc]
        initWithFormat:format
           renderBlock:^OSStatus(BOOL *silent, const AudioTimeStamp *, AVAudioFrameCount frames,
                                 AudioBufferList *data) {
               *silent = NO;
               return state->render(frames, data);
           }];
    [candidate attachNode:source];
    [candidate connect:source to:candidate.mainMixerNode format:format];
    if (first && count > 2) {
        AVAudioFormat *stereo = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:rate channels:2];
        [candidate connect:candidate.mainMixerNode to:output format:stereo];
        const OSStatus status = routing::mapPair(output, first, count);
        if (status) {
            if (error)
                *error = failure(status, @"Unable to map the stereo pair");
            return NO;
        }
    }
    [candidate prepare];
    [_engine stop];
    state->routingMuted.store(true);
    state->messages.send(_input);
    if (![candidate startAndReturnError:error])
        return NO;
    if (!routing::matches(output, device, first)) {
        [candidate stop];
        if (error)
            *error = failure(kAudio_ParamError, @"The output did not accept the selected route");
        return NO;
    }
    if (_engine)
        [[NSNotificationCenter defaultCenter] removeObserver:self
                                                        name:AVAudioEngineConfigurationChangeNotification
                                                      object:_engine];
    _engine = candidate;
    _source = source;
    _render = state;
    _firstChannel = first;
    _render->routingMuted.store(false);
    [[NSNotificationCenter defaultCenter] addObserver:self
                                             selector:@selector(reconfigured:)
                                                 name:AVAudioEngineConfigurationChangeNotification
                                               object:_engine];
    return YES;
}
- (void)reconfigured:(NSNotification *)notification {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (notification.object == self->_engine && self->_changed)
            self->_changed();
    });
}
- (void)fadeOut {
    _input.power = false;
    if (!_render)
        return;
    _render->messages.send(_input);
    NSUInteger token = ++_generation;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 80 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
        if (token == self->_generation)
            [self->_engine pause];
    });
}
- (NSDictionary *)meters {
    if (!_render)
        return @{};
    if (auto m = _render->status.take())
        _meter = *m;
    NSMutableDictionary *cv = [NSMutableDictionary dictionaryWithCapacity:solar::signalCount];
    for (int i = 1; i < solar::signalCount; i++)
        cv[solar::signals[i]] = @(_meter.cv[i]);
    return @{
        @"cv" : cv,
        @"peaks" : @[ @(_meter.peaks[0]), @(_meter.peaks[1]) ],
        @"step" : @(_meter.step),
        @"index" : @(_meter.index),
        @"note" : @(_meter.note),
        @"callbacks" : @(_render->count.load()),
        @"renderPercent" : @(_render->utilization.load()),
        @"overruns" : @(_render->late.load()),
        @"maxMS" : @(_render->longest.load() * _render->secondsPerTick * 1000)
    };
}
- (BOOL)beginAt:(NSURL *)url error:(NSError **)error {
    if (!_render || _render->writer.load()) {
        if (error)
            *error = failure(kAudio_ParamError, @"Recording unavailable");
        return NO;
    }
    auto capture = std::make_unique<Capture>();
    capture->url = url;
    AudioStreamBasicDescription wav = {self.sampleRate,
                                       kAudioFormatLinearPCM,
                                       kAudioFormatFlagIsPacked | kAudioFormatFlagIsSignedInteger,
                                       6,
                                       1,
                                       6,
                                       2,
                                       24,
                                       0};
    OSStatus status = ExtAudioFileCreateWithURL((__bridge CFURLRef)url, kAudioFileWAVEType, &wav, nullptr,
                                                0, &capture->file);
    const auto stream = *[_source outputFormatForBus:0].streamDescription;
    if (!status)
        status = ExtAudioFileSetProperty(capture->file, kExtAudioFileProperty_ClientDataFormat,
                                         sizeof(stream), &stream);
    // Preallocate Apple's async writer on the control thread.
    if (!status)
        status = ExtAudioFileWriteAsync(capture->file, 0, nullptr);
    if (status) {
        if (error)
            *error = failure(status, @"Could not start WAV recording");
        return NO;
    }
    _render->writer.store(capture.release());
    return YES;
}
- (void)finish:(void (^)(NSError *))completion {
    auto state = _render;
    Capture *capture = state ? state->writer.exchange(nullptr) : nullptr;
    if (!capture) {
        completion(failure(kAudio_ParamError, @"No active recording"));
        return;
    }
    dispatch_async(_files, ^{
        state->waitForReader();
        OSStatus status = ExtAudioFileDispose(capture->file);
        capture->file = nullptr;
        if (capture->status)
            status = capture->status;
        if (!status)
            status = fadeRecording(capture->url, state->synth.sr);
        delete capture;
        dispatch_async(dispatch_get_main_queue(), ^{
            completion(status ? failure(status, @"Recording interrupted") : nil);
        });
    });
}
- (void)loop:(NSInteger)index url:(NSURL *)url completion:(void (^)(NSError *))completion {
    auto state = _render;
    if (!state || index < 0 || index > 1) {
        completion(failure(kAudio_ParamError, @"Invalid input"));
        return;
    }
    dispatch_async(_files, ^{
        std::unique_ptr<Loop> loop;
        OSStatus result = noErr;
        if (url) {
            loop = std::make_unique<Loop>();
            result = loadFile(url, state->synth.sr, *loop);
        }
        if (!result) {
            auto *old = state->loops[index].exchange(loop.release());
            state->waitForReader();
            delete old;
        }
        dispatch_async(dispatch_get_main_queue(), ^{
            completion(result ? failure(result, @"Could not open loop") : nil);
        });
    });
}
@end
