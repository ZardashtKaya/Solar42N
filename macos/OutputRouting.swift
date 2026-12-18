import AppKit
import WebKit

@MainActor
final class OutputRouter: NSObject, NSMenuDelegate {
    private struct Device {
        let id: UInt32
        let uid: String
        let name: String
        let channels: Int

        init?(_ properties: [String: Any]) {
            guard let id = properties["id"] as? UInt32, let uid = properties["uid"] as? String,
                let name = properties["name"] as? String, let channels = properties["channels"] as? Int
            else { return nil }
            self.id = id
            self.uid = uid
            self.name = name
            self.channels = channels
        }
    }

    // Core Audio's numeric IDs can be reassigned on reconnect. Persist the UID
    // and the one-based first channel instead. A nil UID follows the default.
    private struct Route: Codable, Equatable {
        var uid: String?
        var name = "System Default"
        var first: UInt32 = 0
        var label: String { first == 0 ? name : "\(name) · \(first)–\(first+1)" }
    }
    private static let preference = "studio.outputRoute"
    private let audio: StudioAudio
    private weak var view: WKWebView?
    private let testing: Bool
    private var route = Route()
    private var powered = false
    private var disconnected = false
    private var change: Task<Void, Never>?
    private var refresh: Task<Void, Never>?
    let menu = NSMenu(title: "Audio Output")

    init(audio: StudioAudio, view: WKWebView, testing: Bool) {
        self.audio = audio
        self.view = view
        self.testing = testing
        super.init()
        if !testing, let data = UserDefaults.standard.data(forKey: Self.preference),
            let saved = try? JSONDecoder().decode(Route.self, from: data)
        {
            route = saved
        }
        menu.delegate = self
        menuNeedsUpdate(menu)
        audio.observeOutputs { [weak self] in self?.scheduleRefresh() }
    }

    private var devices: [Device] { StudioAudio.outputDevices().compactMap(Device.init) }

    private func resolve(_ selection: Route, in devices: [Device]) -> Device? {
        if let uid = selection.uid {
            return devices.first { $0.uid == uid && Int(selection.first) < $0.channels }
        }
        let id = StudioAudio.defaultOutputID()
        return devices.first { $0.id == id }
    }

    private func activate(_ selection: Route, in devices: [Device]) throws {
        guard let device = resolve(selection, in: devices) else {
            throw NSError(
                domain: "SolarOutput", code: 1,
                userInfo: [
                    NSLocalizedDescriptionKey: "\(selection.label) is unavailable.",
                    NSLocalizedRecoverySuggestionErrorKey:
                        "Reconnect the device or choose a different output in Instrument → Audio Output.",
                ])
        }
        try audio.start(device: device.id, first: selection.first)
    }

    func start() throws {
        if powered { return }
        let available = devices
        do {
            try activate(route, in: available)
            powered = true
            disconnected = false
            updateButton()
        } catch {
            disconnected = true
            updateButton()
            throw error
        }
    }
    func stop() {
        powered = false
        audio.fadeOut()
    }

    private func scheduleRefresh() {
        refresh?.cancel()
        refresh = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(90))
            guard !Task.isCancelled, let self else { return }
            let available = devices
            let target = resolve(route, in: available)
            if powered {
                if let target {
                    if !audio.running(device: target.id, first: route.first) {
                        do {
                            try activate(route, in: available)
                            updateButton(message: "Output restored · \(target.name)")
                        } catch {
                            audio.pauseRoute()
                            disconnected = true
                            updateButton(message: "Output unavailable · Select another device")
                            return
                        }
                    }
                } else {
                    audio.pauseRoute()
                    if !disconnected { updateButton(message: "Output disconnected · Playback paused") }
                }
            }
            disconnected = target == nil
            updateButton()
        }
    }

    func updateButton(message: String? = nil) {
        guard let view else { return }
        let active = resolve(route, in: devices)
        let unavailable = disconnected || active == nil
        let name = route.uid == nil ? "System Default · \(active?.name ?? "No device")" : route.label
        view.callAsyncJavaScript(
            """
            const button = document.getElementById('audioOutput')
            button.title = 'Audio output · ' + name
            button.setAttribute('aria-label', button.title)
            button.classList.toggle('offline', offline)
            button.querySelector('span').textContent = offline ? 'Offline' : 'Output'
            if (message) toast(message)
            """, arguments: ["name": name, "offline": unavailable, "message": message ?? ""],
            in: nil, in: .page, completionHandler: nil)
    }

    private func choose(_ next: Route) async throws {
        if powered {
            audio.rampDown()
            await Task.yield()
            try await Task.sleep(for: .milliseconds(32))
        }
        try Task.checkCancellation()
        let available = devices
        if powered {
            do {
                try activate(next, in: available)
            } catch {
                do { try activate(route, in: available) } catch {
                    audio.pauseRoute()
                    disconnected = true
                }
                updateButton()
                throw error
            }
        }
        route = next
        disconnected = resolve(route, in: available) == nil
        if !testing { UserDefaults.standard.set(try JSONEncoder().encode(route), forKey: Self.preference) }
        updateButton(message: "Output · \(route.label)")
    }

    @objc private func selectOutput(_ item: NSMenuItem) {
        guard let next = item.representedObject as? Route else { return }
        change?.cancel()
        change = Task {
            do { try await choose(next) } catch is CancellationError { return } catch {
                NSApp.presentError(error)
            }
        }
    }
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let available = devices
        func add(_ destination: NSMenu, _ title: String, _ option: Route) {
            let item = destination.addItem(
                withTitle: title, action: #selector(selectOutput(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = option
            item.state = route.uid == option.uid && route.first == option.first ? .on : .off
        }
        let current = resolve(Route(), in: available)?.name ?? "Unavailable"
        add(menu, "System Default · \(current)", Route())
        if route.uid != nil && resolve(route, in: available) == nil {
            let item = menu.addItem(
                withTitle: route.label + " (disconnected)", action: nil, keyEquivalent: "")
            item.state = .on
        }
        menu.addItem(.separator())
        for device in available.sorted(by: { $0.name.localizedStandardCompare($1.name) == .orderedAscending })
        {
            let choice = Route(uid: device.uid, name: device.name)
            if device.channels <= 2 {
                add(menu, device.name, choice)
            } else {
                let parent = menu.addItem(withTitle: device.name, action: nil, keyEquivalent: "")
                parent.state = route.uid == device.uid ? .on : .off
                let pairs = NSMenu(title: device.name)
                for first in stride(from: 1, to: device.channels, by: 2) {
                    var option = choice
                    option.first = UInt32(first)
                    add(pairs, "Channels \(first)–\(first+1)", option)
                }
                parent.submenu = pairs
            }
        }
    }
    func popUp(x: Double, y: Double) {
        guard let view else { return }
        let popup = NSMenu(title: "Audio Output")
        menuNeedsUpdate(popup)
        popup.popUp(
            positioning: nil, at: NSPoint(x: x, y: view.isFlipped ? y : view.bounds.height - y), in: view)
    }

    func verify() async throws {
        guard testing else { return }
        let initial = StudioAudio.defaultOutputID()
        menuNeedsUpdate(menu)
        guard audio.running(device: initial, first: 0), menu.items.first?.state == .on else { exit(1) }
        let available = devices
        print("Available outputs: \(available.map(\.name))")
        guard
            let test = available.first(where: {
                $0.name.hasPrefix("BlackHole") && $0.channels >= 4 && $0.id != initial
            })
        else {
            print("No secondary BlackHole output. Skipping virtual device test.")
            return
        }
        for first: UInt32 in [3, 1] {
            let selection = Route(uid: test.uid, name: test.name, first: first)
            try await choose(selection)
            try await Task.sleep(for: .milliseconds(250))
            menuNeedsUpdate(menu)
            guard audio.running(device: test.id, first: first),
                menu.item(withTitle: test.name)?.submenu?.items[Int(first / 2)].state == .on,
                StudioAudio.defaultOutputID() == initial
            else { exit(1) }
            print("Verified \(selection.label)")
        }
        do {
            try await choose(Route(uid: "nonexistent.test.output", name: "Test missing device"))
            exit(1)
        } catch {
            guard audio.running(device: test.id, first: 1), route.uid == test.uid else { exit(1) }
            print("Missing destination rejected. Previous route retained.")
        }
        try await choose(Route())
        guard audio.running(device: initial, first: 0), StudioAudio.defaultOutputID() == initial else {
            exit(1)
        }
        print("Returned to System Default. Global output unchanged.")
    }
}
