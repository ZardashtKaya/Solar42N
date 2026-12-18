import AVFoundation
import AppKit
import UniformTypeIdentifiers
import WebKit

@MainActor
final class Studio: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate,
    WKScriptMessageHandler
{
    private let title = "Solar 42N Studio"
    private let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 1200, height: 840),
        styleMask: [.titled, .closable, .miniaturizable, .resizable],
        backing: .buffered, defer: false)
    private var view: WKWebView!
    private lazy var audio = StudioAudio(mutedOutput: testing)
    private lazy var outputs = OutputRouter(audio: audio, view: view, testing: testing)
    private var timer: Timer?
    private var sendingMeters = false
    private var take: (url: URL, name: String)?
    private var saving = false
    private let testing = CommandLine.arguments.contains("--self-test")

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard
            let index = Bundle.main.url(
                forResource: "index", withExtension: "html", subdirectory: "Instrument")
        else {
            NSLog("Missing bundled instrument")
            exit(1)
        }
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        if testing { config.websiteDataStore = .nonPersistent() }
        let controller = config.userContentController
        controller.add(self, name: "fullscreen")
        controller.add(self, name: "studio")
        controller.addUserScript(
            WKUserScript(
                source: """
                    document.getElementById('full').onclick = () => window.webkit.messageHandlers.fullscreen.postMessage(null)
                    """, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.underPageBackgroundColor = NSColor(white: 0.105, alpha: 1)
        window.title = title
        window.delegate = self
        window.contentView = view
        window.appearance = NSAppearance(named: .darkAqua)
        window.contentMinSize = NSSize(width: 820, height: 600)
        window.isReleasedWhenClosed = false
        window.collectionBehavior = [.fullScreenPrimary]
        if let screen = NSScreen.main {
            let visible = screen.visibleFrame
            let height = min(1030, visible.height - 64, (visible.width - 60) / 1.4)
            window.setContentSize(NSSize(width: (height - 98) * 1.61, height: height))
            window.center()
        }
        if testing {
            window.alphaValue = 0
            window.orderBack(nil)
        } else {
            makeMenus()
            window.setFrameAutosaveName("Instrument")
            window.makeKeyAndOrderFront(nil)
            window.makeFirstResponder(view)
            NSApp.activate(ignoringOtherApps: true)
        }
        view.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func userContentController(
        _ userContentController: WKUserContentController, didReceive message: WKScriptMessage
    ) {
        guard message.frameInfo.isMainFrame else { return }
        if message.name == "fullscreen" {
            window.toggleFullScreen(nil)
            return
        }
        guard let data = message.body as? [String: Any] else { return }
        if let position = data["outputs"] as? [Double], position.count == 2 {
            outputs.popUp(x: position[0], y: position[1])
        } else if let recording = data["record"] as? Bool {
            if recording { startTake(name: data["name"] as? String ?? "Take") } else { stopTake() }
        } else if let i = data["loop"] as? Int, (0...1).contains(i) {
            changeLoop(i, remove: data["remove"] as? Bool ?? false)
        } else if let on = data["power"] as? Bool {
            if on {
                audio.send(data)
                do {
                    try outputs.start()
                    if timer == nil {
                        timer = Timer.scheduledTimer(
                            timeInterval: 1.0 / 30, target: self,
                            selector: #selector(updateMeters), userInfo: nil, repeats: true)
                    }
                } catch {
                    view.evaluateJavaScript("power(false)")
                    report(error)
                }
            } else {
                outputs.stop()
                timer?.invalidate()
                timer = nil
            }
        } else {
            audio.send(data)
        }
    }

    @objc private func updateMeters() {
        guard !sendingMeters, window.occlusionState.contains(.visible) else { return }
        sendingMeters = true
        Task {
            _ = try? await view.callAsyncJavaScript(
                "if (started) meters(data)", arguments: ["data": audio.meters()],
                in: nil, contentWorld: .page)
            sendingMeters = false
        }
    }

    private func report(_ error: Error) {
        if testing {
            print(error)
            exit(1)
        }
        NSApp.presentError(error)
    }

    private func changeLoop(_ i: Int, remove: Bool) {
        func load(_ url: URL?) {
            audio.loop(i, url: url) { [weak self] error in
                guard let self else { return }
                if let error {
                    self.report(error)
                    return
                }
                let loaded = url != nil
                self.view.evaluateJavaScript(
                    "audioFiles[\(i)] = \(loaded); toast(\(loaded) ? 'Looping audio · Click the input to remove' : 'Audio loop removed')"
                )
            }
        }
        if remove {
            load(nil)
            return
        }
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.audio]
        panel.beginSheetModal(for: window) { result in
            if result == .OK { load(panel.url) }
        }
    }

    private func startTake(name: String) {
        guard take == nil, !saving else {
            view.evaluateJavaScript("if(recording)record()")
            return
        }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".wav")
        do {
            try audio.begin(at: url)
            take = (url, "Solar 42N - \(name.replacingOccurrences(of: "/", with: "-")).wav")
        } catch {
            view.evaluateJavaScript("if(recording) record()")
            report(error)
        }
    }

    private func stopTake() {
        guard let recording = take else { return }
        saving = true
        take = nil
        view.evaluateJavaScript("document.getElementById('record').disabled=true")
        audio.finish { [self] error in
            if let error {
                endSave()
                report(error)
                return
            }
            if testing {
                verifyTake(recording.url)
                return
            }
            save(recording)
        }
    }

    private func verifyTake(_ url: URL) {
        do {
            let file = try AVAudioFile(forReading: url)
            guard
                let buffer = AVAudioPCMBuffer(
                    pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)),
                file.length > 4096
            else { exit(1) }
            try file.read(into: buffer)
            guard let samples = buffer.floatChannelData, buffer.format.channelCount == 2 else { exit(1) }
            for ch in 0..<2 {
                let channel = UnsafeBufferPointer(start: samples[ch], count: Int(buffer.frameLength))
                guard channel.first == 0, channel.last == 0, channel.contains(where: { abs($0) > 0.01 })
                else {
                    print("Silent channel or invalid edge fade")
                    exit(1)
                }
            }
            print("AVAudioEngine \(audio.sampleRate) Hz, \(file.length) frames, stereo WAV and edge fades OK")
            print(
                audio.meters().filter {
                    ["callbacks", "overruns", "maxMS", "renderPercent"].contains($0.key as? String ?? "")
                })
            audio.loop(0, url: url) { [self] error in
                try? FileManager.default.removeItem(at: url)
                if let error {
                    report(error)
                    return
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [self] in
                    audio.loop(0, url: nil) { error in
                        if let error {
                            print(error)
                            exit(1)
                        }
                        print("Native stereo loop import and removal OK")
                        exit(0)
                    }
                }
            }
        } catch { report(error) }
    }

    private func endSave() {
        saving = false
        view.evaluateJavaScript("document.getElementById('record').disabled=false")
    }

    private func save(_ recording: (url: URL, name: String)) {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.wav]
        panel.nameFieldStringValue = recording.name
        panel.beginSheetModal(for: window) { [self] result in
            if result == .OK, let destination = panel.url {
                do {
                    if FileManager.default.fileExists(atPath: destination.path) {
                        _ = try FileManager.default.replaceItemAt(destination, withItemAt: recording.url)
                    } else {
                        try FileManager.default.moveItem(at: recording.url, to: destination)
                    }
                } catch {
                    report(error)
                    save(recording)
                    return
                }
            } else {
                try? FileManager.default.removeItem(at: recording.url)
            }
            endSave()
        }
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if take != nil {
            view.evaluateJavaScript("if(recording)record()")
            return false
        }
        return !saving
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        windowShouldClose(window) ? .terminateNow : .terminateCancel
    }

    func windowDidEnterFullScreen(_ notification: Notification) { setFullScreen(true) }
    func windowDidExitFullScreen(_ notification: Notification) { setFullScreen(false) }
    private func setFullScreen(_ active: Bool) {
        view.evaluateJavaScript("document.getElementById('full').setAttribute('aria-pressed', '\(active)')")
    }

    private func makeMenus() {
        let bar = NSMenu()
        NSApp.mainMenu = bar
        func menu(_ name: String) -> NSMenu {
            let item = bar.addItem(withTitle: name, action: nil, keyEquivalent: "")
            let submenu = NSMenu(title: name)
            item.submenu = submenu
            return submenu
        }
        func command(_ menu: NSMenu, _ label: String, _ key: String, _ id: String) {
            let item = menu.addItem(withTitle: label, action: #selector(panelCommand(_:)), keyEquivalent: key)
            item.target = self
            item.representedObject = id
        }
        let app = menu(title)
        app.addItem(
            withTitle: "About \(title)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Hide \(title)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(
            withTitle: "Quit \(title)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let instrument = menu("Instrument")
        command(instrument, "Power", "p", "power")
        let route = instrument.addItem(withTitle: "Audio Output", action: nil, keyEquivalent: "")
        route.submenu = outputs.menu
        command(instrument, "Start or Stop Recording", "r", "record")
        instrument.addItem(.separator())
        command(instrument, "Load Preset…", "o", "patch")
        command(instrument, "Save Preset…", "s", "save")
        instrument.addItem(.separator())
        instrument.addItem(
            withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let edit = menu("Edit")
        for (name, action, key) in [
            ("Undo", "undo:", "z"), ("Redo", "redo:", "Z"), ("Cut", "cut:", "x"),
            ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a"),
        ] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        let display = menu("View")
        command(display, "Toggle Key Labels", "k", "keys")
        command(display, "Toggle Panel Zoom", "=", "zoom")
        let full = display.addItem(
            withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)),
            keyEquivalent: "f")
        full.keyEquivalentModifierMask = [.command, .control]
        let windows = menu("Window")
        NSApp.windowsMenu = windows
        windows.addItem(
            withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        command(menu("Help"), "Playing Guide", "?", "help")
    }

    @objc private func panelCommand(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String else { return }
        view.evaluateJavaScript(
            "if (!document.querySelector('dialog').open) document.getElementById('\(id)').click()")
    }

    func webView(
        _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
        decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void
    ) {
        let url = action.request.url
        if url == Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Instrument") {
            decisionHandler(.allow)
        } else {
            if action.navigationType == .linkActivated, let url, url.scheme == "https" {
                NSWorkspace.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        outputs.updateButton()
        guard testing else { return }
        Task {
            do {
                let result = try await webView.callAsyncJavaScript(
                    """
                    if (!document.querySelector('[data-id="key0"]')) throw Error('Missing touch keyboard')
                    $('#save').click()
                    document.querySelector('form').requestSubmit()
                    if (!localStorage.getItem('solar-patches')) throw Error('Preset save failed')
                    await power()
                    if (ctx || !studio) throw Error('Expected native audio')
                    for(let i=1;i<=6;i++) press('test'+i, 'pad'+i)
                    press('key', 'key4')
                    await record()
                    return 'Native voices and controls'
                    """, arguments: [:], in: nil, contentWorld: .page)
                if CommandLine.arguments.contains("--test-routing") { try await outputs.verify() }
                for i in 0..<100 {
                    _ = try await webView.callAsyncJavaScript(
                        """
                        adjust('freqL', .45+.3*Math.sin(i*.3))
                        if(i%12===0) toggle('d10mute')
                        if(i%10===0) adjust('Awave', (i%60)/50)
                        if(i%3===0) adjust('Y', .3+.1*Math.cos(i*.2))
                        """, arguments: ["i": i], in: nil, contentWorld: .page)
                    try await Task.sleep(for: .milliseconds(20))
                }
                _ = try await webView.evaluateJavaScript("releaseAll()")
                try await Task.sleep(for: .milliseconds(300))
                _ = try await webView.callAsyncJavaScript(
                    "await record()", arguments: [:], in: nil, contentWorld: .page)
                print("Playback test: \(result ?? "no result")")
            } catch {
                print(error)
                exit(1)
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 35) {
            print("Recording did not complete")
            exit(1)
        }
    }
}

let app = NSApplication.shared
let studio = Studio()
app.setActivationPolicy(CommandLine.arguments.contains("--self-test") ? .accessory : .regular)
app.delegate = studio
app.run()
