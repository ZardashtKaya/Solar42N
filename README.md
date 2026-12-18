# Solar 42N

## macOS app

Download the [latest macOS release](https://github.com/ZardashtKaya/Solar42N/releases/latest), unzip it and open **Solar 42N Studio.app**. Local builds appear in `dist`. The bundle includes the instrument and runs offline. Version 1.2 uses AVAudioEngine and Core Audio for playback. AppKit and WebKit host the instrument panel. Presets are local to the app and independent of the browser version.

Choose **Output** beside the meters or **Instrument → Audio Output** to route the synth. **System Default** follows the Mac’s current output. Select a specific device to keep using it across launches. Multichannel devices offer stereo pairs such as **Channels 3–4**. If a selected device disconnects during playback, the app pauses until it returns or you choose another output. Switching can briefly interrupt playback. The selection applies only to the Mac app.

Use **⌘P** for power, **⌘R** to start or stop recording, **⌘O** to load a preset, **⌘S** to save a preset, and **⌘K** to toggle key labels. When a recording stops, choose a destination in the macOS Save panel.

Run `./macos/build.sh` with a Swift 6 macOS toolchain to rebuild the universal app and ZIP for macOS 13 or later. The build uses local ad hoc signing and has no Apple notarization. The icon is bundled in the source tree. Regenerate it with `./macos/icon.sh` if you edit the SVG and have `rsvg-convert` installed.

To check local preset storage, audio processing and WAV creation without playing through the speakers, run

```sh
"dist/Solar 42N Studio.app/Contents/MacOS/Solar42NStudio" --self-test
```

Add `--test-routing` to the self-test to check channel changes during recording, recovery from an unavailable destination and the return to System Default. This optional test uses a secondary BlackHole device with at least four channels and leaves saved routes alone.

### Native signal path

The app opens the selected Mac output through [AVAudioEngine](https://developer.apple.com/documentation/avfaudio/avaudioengine) and renders stereo at the output rate detected on first use. The [AVAudioSourceNode](https://developer.apple.com/documentation/avfaudio/avaudiosourcenode) runs compiled C++ directly in the render callback. No samples travel through the panel. A route change can trigger an engine restart and macOS can convert the stream to the new device rate. The app leaves system volume, buffer size and device preferences alone.

The native port uses oscillators, ADSR envelopes, DC blocking and parameter smoothing from [DaisySP](https://github.com/daisyaudio/DaisySP/tree/2c72eaf9eac5fc0dca1919d65d606da907832618). The corresponding unmodified files and MIT license are in `macos/vendor/DaisySP`. The existing Solar patch format, routing, filter model, sequencers and effects were adapted from `sound.js`. The Mac build omits the browser audio renderer entirely.

The panel passes the latest control snapshot through a lock-free three-slot exchange. Pan, gain, waveform changes, oscillator mutes, modulation and filter settings are smoothed. Cartridge changes briefly fade through the dry path. The clean output stays linear below the limiter knee. First Light starts with distortion at zero. Saved presets keep their original settings.

The recorder streams stereo PCM using [ExtAudioFileWriteAsync](https://developer.apple.com/documentation/audiotoolbox/extaudiofilewriteasync(_:_:_:)). After recording, the app fades the first and last 3 ms of the WAV to reduce clicks at its edges. External audio loops are decoded to mono on a background queue and held in memory with an 8 ms overlap at the loop boundary. Large imports use memory proportional to their duration.

### Audio checks

Run `./macos/check.sh` to test isolated voices, release tails, every wet effects program, pan changes, power ramps and offline rendering at 44.1, 48 and 96 kHz. Timings use all eight voices with changing parameters and 128-frame blocks. The reported percentage is the render duration divided by the time available for one block. It excludes the UI and hardware latency.

The app self-test above also exercises the current Mac output with monitoring muted. It records before the mute, checks both WAV channels and their fades, and loads the recording back into a loop slot. The overrun counter measures callback execution time against each buffer duration. It cannot detect every driver underrun or measure end-to-end latency.

## Browser version

Open [index.html](index.html) in a current desktop browser. Keep the JavaScript, CSS and SVG files next to it. No install, build or internet connection is required. The first playing gesture enables audio. [First Light](First%20Light.mp3) is a 26-second performance rendered with the original browser engine.

## First patch

1. Start on **First Light** and press **Shift + 1** to latch the low drone.
2. Play **A D G H** slowly over it. Turn the two orange **FREQ** knobs above the mixer.
3. Click the jack on **LFO A**, then **CV L** beside the left filter. Turn **MOD L** and **MOD R** to hear the sweep. Click the connected input to unplug it.
4. Click **Rec** to start recording. Click again to save a stereo WAV. The Mac app records at 24 bits and the standalone browser version at 16 bits.
5. Press **Shift + 1** again to release the drone. **Esc** cancels a pending cable or stops audio when the panel has focus.

## Controls

| Gesture | Action |
| --- | --- |
| 1 through 6 | Hold individual drones. Shift toggles their hold switches. |
| A S D F G H J K L and the next three punctuation keys on a US keyboard | Play the twelve plates. Click the keyboard icon for a map. |
| Left and right brackets | Transpose by octave. |
| Z and X | Manual gates for A and B. |
| Space or sun symbol | Tap the modeled contact mic. |
| Drag up or down, or scroll | Adjust a knob. Hold Shift for fine steps. Double-click restores the selected preset's value. |
| Drag a silver dome | Vary the light for that drone's enabled MOD switches. A patched input replaces the light signal. |
| Drag the joystick | Set X and Y voltages. Patch its outputs to hear the result. Double-click to center. |
| Blue display or red encoder | Open scales, keyboard modes, split layout and clock settings. Scroll the encoder to set tempo, or hold a plate and scroll to tune it in five-cent increments. |
| Cartridge slot | Pick programs per side and bypass either side. The two nearby switches cycle programs. |
| EXT. AUDIO or preamp socket | Loop a local audio file. Click again to remove it. |
| Floppy disk icon | Save the panel and patch cables locally. Audio files stay separate. |
| Magnifier | Enlarge the panel and pan by dragging an empty area. |

**Five Moons** routes the five-step voltage and gate outputs to VCO A. Enable power, then adjust the red step knobs. The touch keyboard's independent sequencer offers up to 16 steps. **Pulse Garden** is an arpeggiator patch. Hold several notes to hear the pattern.

## Scope and references

This independent recreation follows the cream 42N revision. The manually drawn SVG panel uses the proportions and module positions from [ELTA's panel drawing](https://framerusercontent.com/assets/lIyZa6ZIjJpXwJzz4mp56WxbU0.pdf). Control behavior and routing were informed by [ELTA's user manual](https://framerusercontent.com/assets/tFufqSibLE9uUTp85z1eTHVFX3U.pdf) and [product overview](https://www.eltamusic.com/products/solar-42n).

The audio engine synthesizes four banks of five drifting saws, two pulse and noise drones, and two melodic voices. Stereo filters use a two-pole state-variable model. The effect programs are original DSP interpretations. The analog tolerances, modulation curves, distortion, filters and cartridge algorithms have not been calibrated against a physical unit.

The virtual patch bay updates control signals every 32 samples. Hardware-level audio-rate patching, physical CV and separate analog output jacks are outside this version. Pointer position substitutes for pressure and light, and a synthesized impulse substitutes for the case microphone. The keyboard editor simplifies the hardware menus and shares some timing and scale settings between sides. Custom presets, key hints and WAV recording are software additions.
