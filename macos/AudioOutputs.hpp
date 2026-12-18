#pragma once
#import <AVFoundation/AVFoundation.h>
#import <CoreAudio/CoreAudio.h>
#import <Foundation/Foundation.h>
#include <vector>

namespace routing {
static constexpr AudioObjectID systemID = kAudioObjectSystemObject;

template <typename T> T property(AudioObjectID id, AudioObjectPropertySelector selector) {
    AudioObjectPropertyAddress address{selector, kAudioObjectPropertyScopeGlobal,
                                       kAudioObjectPropertyElementMain};
    T value{};
    UInt32 size = sizeof(value);
    if (AudioObjectGetPropertyData(id, &address, 0, nullptr, &size, &value) != noErr)
        return {};
    return value;
}
inline AudioDeviceID systemOutput() {
    return property<AudioDeviceID>(systemID, kAudioHardwarePropertyDefaultOutputDevice);
}
inline UInt32 channels(AudioDeviceID device) {
    AudioObjectPropertyAddress address{kAudioDevicePropertyStreamConfiguration,
                                       kAudioDevicePropertyScopeOutput, kAudioObjectPropertyElementMain};
    UInt32 size = 0;
    if (AudioObjectGetPropertyDataSize(device, &address, 0, nullptr, &size) != noErr || !size)
        return 0;
    std::vector<unsigned char> bytes(size);
    auto *list = reinterpret_cast<AudioBufferList *>(bytes.data());
    if (AudioObjectGetPropertyData(device, &address, 0, nullptr, &size, list) != noErr)
        return 0;
    UInt32 n = 0;
    for (UInt32 i = 0; i < list->mNumberBuffers; i++)
        n += list->mBuffers[i].mNumberChannels;
    return n;
}
inline NSArray<NSDictionary *> *devices() {
    AudioObjectPropertyAddress address{kAudioHardwarePropertyDevices, kAudioObjectPropertyScopeGlobal,
                                       kAudioObjectPropertyElementMain};
    UInt32 size = 0;
    if (AudioObjectGetPropertyDataSize(systemID, &address, 0, nullptr, &size) != noErr || !size)
        return @[];
    std::vector<AudioDeviceID> ids(size / sizeof(AudioDeviceID));
    if (AudioObjectGetPropertyData(systemID, &address, 0, nullptr, &size, ids.data()) != noErr)
        return @[];
    NSMutableArray *result = [NSMutableArray array];
    const auto current = systemOutput();
    for (auto id : ids) {
        if (!id || !property<UInt32>(id, kAudioDevicePropertyDeviceIsAlive))
            continue;
        // Temporary Core Audio aggregates are internal to the owning process.
        if (id != current) {
            if (property<UInt32>(id, kAudioDevicePropertyIsHidden))
                continue;
            if (property<AudioClassID>(id, kAudioObjectPropertyClass) == kAudioAggregateDeviceClassID) {
                NSDictionary *composition = CFBridgingRelease(
                    property<CFDictionaryRef>(id, kAudioAggregateDevicePropertyComposition));
                if ([composition[@kAudioAggregateDeviceIsPrivateKey] boolValue])
                    continue;
            }
        }
        UInt32 n = channels(id);
        if (!n)
            continue;
        NSString *uid = CFBridgingRelease(property<CFStringRef>(id, kAudioDevicePropertyDeviceUID));
        NSString *name = CFBridgingRelease(property<CFStringRef>(id, kAudioObjectPropertyName));
        if (id != current && [name hasPrefix:@"CADefaultDeviceAggregate-"])
            continue;
        if (uid.length && name.length)
            [result addObject:@{@"id" : @(id), @"uid" : uid, @"name" : name, @"channels" : @(n)}];
    }
    return result;
}

inline OSStatus mapPair(AVAudioOutputNode *node, UInt32 first, UInt32 count) {
    // first is one-based. Leave the device's own mapping intact for the
    // system default and ordinary stereo or mono outputs.
    if (!first || count <= 2)
        return noErr;
    std::vector<SInt32> map(count, -1);
    map[first - 1] = 0;
    map[first] = 1;
    return AudioUnitSetProperty(node.audioUnit, kAudioOutputUnitProperty_ChannelMap,
                                kAudioUnitScope_Input, 0, map.data(),
                                UInt32(map.size() * sizeof(SInt32)));
}
inline bool matches(AVAudioOutputNode *node, AudioDeviceID device, UInt32 first) {
    if (node.AUAudioUnit.deviceID != device)
        return false;
    if (!first)
        return true;
    auto count = channels(device);
    if (!count || first >= count)
        return false;
    if (count == 2)
        return true;
    NSArray<NSNumber *> *mapping = node.AUAudioUnit.channelMap;
    if (mapping.count != count)
        return false;
    for (UInt32 i = 0; i < count; i++) {
        int expected = i == first - 1 ? 0 : i == first ? 1 : -1;
        if (mapping[i].intValue != expected)
            return false;
    }
    return true;
}
} // namespace routing
