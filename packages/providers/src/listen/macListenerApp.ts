import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The small menu bar app that keeps the microphone open while the dashboard is closed. */
export interface ListenerApp {
  readonly version: string;
  /** Builds it when needed and starts it. Starting it twice does nothing. */
  open(): Promise<void>;
}

const PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.secondbrainos.jarvis</string>
<key>CFBundleName</key><string>Jarvis</string>
<key>CFBundleExecutable</key><string>Jarvis</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>LSUIElement</key><true/>
<key>NSMicrophoneUsageDescription</key><string>Jarvis luistert naar twee klappen en naar "Hey Jarvis", ook als je dashboard dicht is. Het geluid blijft op je Mac en wordt niet bewaard.</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
`;

// It only listens and passes the sound on to the API on this Mac; deciding what was heard happens there.
const SOURCE = `import ApplicationServices
import AVFoundation
import Cocoa

struct Config: Decodable { let url: String; let version: String; let token: String? }
struct Answer: Decodable { let state: String; let sound: Bool?; let full: [String]? }

final class Jarvis: NSObject, NSApplicationDelegate {
  let config: Config
  var engine: AVAudioEngine?
  let lock = NSLock()
  var samples: [Int16] = []
  var rate = 48000.0
  var heardAt = Date()
  var busy = false
  var waitUntil = Date.distantPast
  var state = "starting"
  // The dashboard apps to show full screen, and which of them had a window a moment ago.
  var full: [String] = []
  var hadWindow: [pid_t: Bool] = [:]
  var firstLook = true
  let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
  let line = NSMenuItem(title: "", action: nil, keyEquivalent: "")

  init(_ c: Config) { config = c }

  func applicationDidFinishLaunching(_ n: Notification) {
    let menu = NSMenu()
    menu.addItem(line)
    menu.addItem(.separator())
    let open = NSMenuItem(title: "Open dashboard", action: #selector(openDashboard), keyEquivalent: "")
    let off = NSMenuItem(title: "Zet luisteren uit", action: #selector(turnOff), keyEquivalent: "")
    for i in [open, off] { i.target = self; menu.addItem(i) }
    item.menu = menu
    show("starting")
    NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { [weak self] _ in self?.stop() }
    Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in self?.tick() }
    Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in self?.fillScreen() }
    AVCaptureDevice.requestAccess(for: .audio) { _ in }
  }

  // Only a dashboard window that just opened. Leave full screen yourself and it stays that way.
  func fillScreen() {
    if full.isEmpty { return }
    if !AXIsProcessTrusted() {
      if !UserDefaults.standard.bool(forKey: "askedAccess") {
        UserDefaults.standard.set(true, forKey: "askedAccess")
        _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary)
      }
      return
    }
    var now: [pid_t: Bool] = [:]
    for app in NSWorkspace.shared.runningApplications where full.contains(app.bundleIdentifier ?? "") {
      let pid = app.processIdentifier
      let element = AXUIElementCreateApplication(pid)
      AXUIElementSetMessagingTimeout(element, 1)
      var value: CFTypeRef?
      let answer = AXUIElementCopyAttributeValue(element, kAXWindowsAttribute as CFString, &value)
      // Still starting, or busy: look again in a moment.
      guard answer == .success, let windows = value as? [AXUIElement] else { now[pid] = hadWindow[pid] ?? false; continue }
      guard let window = windows.first else { now[pid] = false; continue }
      now[pid] = true
      if firstLook || hadWindow[pid] == true { continue }
      var filled: CFTypeRef?
      AXUIElementCopyAttributeValue(window, "AXFullScreen" as CFString, &filled)
      if (filled as? Bool) == true { continue }
      // Asked again until the window says it is full screen: the first moment it may still be too early.
      AXUIElementSetAttributeValue(window, "AXFullScreen" as CFString, kCFBooleanTrue)
      now[pid] = false
    }
    hadWindow = now
    firstLook = false
  }

  func show(_ s: String) {
    state = s
    let texts = ["listening": "Jarvis luistert", "question": "Jarvis wacht op je vraag", "paused": "Gepauzeerd: microfoon uit", "denied": "Geen toegang tot de microfoon", "offline": "Second Brain OS reageert niet: microfoon uit"]
    line.title = texts[s] ?? "Klaarzetten"
    let on = s == "listening" || s == "question"
    item.button?.image = NSImage(systemSymbolName: on ? "waveform" : "waveform.slash", accessibilityDescription: line.title)
    item.button?.toolTip = line.title
  }

  func allowed() -> Bool { AVCaptureDevice.authorizationStatus(for: .audio) == .authorized }
  func denied() -> Bool { [.denied, .restricted].contains(AVCaptureDevice.authorizationStatus(for: .audio)) }

  func feed(_ data: UnsafeMutablePointer<Float>, _ n: Int, _ r: Double) {
    lock.lock()
    rate = r
    heardAt = Date()
    for i in 0..<n { samples.append(Int16(max(-1, min(1, data[i])) * 32767)) }
    let most = Int(r) * 5
    if samples.count > most { samples.removeFirst(samples.count - most) }
    lock.unlock()
  }

  func start() {
    guard engine == nil, allowed() else { return }
    let e = AVAudioEngine()
    let format = e.inputNode.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else { return }
    e.inputNode.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] b, _ in
      if let d = b.floatChannelData { self?.feed(d[0], Int(b.frameLength), b.format.sampleRate) }
    }
    do { try e.start() } catch { e.inputNode.removeTap(onBus: 0); return }
    lock.lock(); heardAt = Date(); lock.unlock()
    engine = e
  }

  func stop() {
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop()
    engine = nil
    lock.lock(); samples = []; lock.unlock()
  }

  func tick() {
    if busy || Date() < waitUntil { return }
    lock.lock()
    let now = samples; let r = rate; let silent = Date().timeIntervalSince(heardAt)
    samples = []
    lock.unlock()
    // After sleep or another microphone the sound can stop without a word: start again.
    if engine != nil && silent > 5 { stop() }
    let mic = denied() ? "denied" : allowed() ? "ok" : "asking"
    var q = request("/api/wake/stream?rate=\\(Int(r))&mic=\\(mic)&v=\\(config.version)&ax=\\(AXIsProcessTrusted() ? 1 : 0)", "application/octet-stream")
    q.httpBody = now.withUnsafeBytes { Data($0) }
    busy = true
    URLSession.shared.dataTask(with: q) { data, _, _ in
      let a = data.flatMap { try? JSONDecoder().decode(Answer.self, from: $0) }
      DispatchQueue.main.async { self.answered(a, mic) }
    }.resume()
  }

  func answered(_ a: Answer?, _ mic: String) {
    busy = false
    guard let a else { stop(); show("offline"); waitUntil = Date().addingTimeInterval(3); return }
    if a.state == "off" { stop(); NSApp.terminate(nil); return }
    full = a.full ?? []
    if a.sound == true { NSSound(named: "Tink")?.play() }
    if a.state == "paused" || mic != "ok" {
      stop()
      waitUntil = Date().addingTimeInterval(2)
      show(a.state == "paused" ? "paused" : mic == "denied" ? "denied" : "starting")
      return
    }
    start()
    if engine == nil { waitUntil = Date().addingTimeInterval(2) }
    show(engine == nil ? "starting" : a.state)
  }

  func request(_ path: String, _ type: String) -> URLRequest {
    var q = URLRequest(url: URL(string: config.url + path)!, timeoutInterval: 10)
    q.httpMethod = "POST"
    q.setValue(type, forHTTPHeaderField: "content-type")
    if let t = config.token { q.setValue("Bearer \\(t)", forHTTPHeaderField: "authorization") }
    return q
  }

  @objc func openDashboard() {
    var q = request("/api/wake/open", "application/json"); q.httpBody = Data("{}".utf8)
    URLSession.shared.dataTask(with: q).resume()
  }

  @objc func turnOff() {
    stop()
    var q = request("/api/wake/background", "application/json"); q.httpBody = Data("{\\"on\\":false}".utf8)
    URLSession.shared.dataTask(with: q) { _, _, _ in DispatchQueue.main.async { NSApp.terminate(nil) } }.resume()
  }
}

@main struct Main { static func main() {
  let file = Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("jarvis.json")
  guard let data = try? Data(contentsOf: file), let config = try? JSONDecoder().decode(Config.self, from: data) else { exit(1) }
  let app = NSApplication.shared
  app.setActivationPolicy(.accessory)
  let jarvis = Jarvis(config)
  app.delegate = jarvis
  withExtendedLifetime(jarvis) { app.run() }
}}
`;

const run = (cmd: string, args: string[], timeout: number) =>
  new Promise<void>((ok, fail) => execFile(cmd, args, { timeout }, (err) => (err ? fail(err) : ok())));

export class MacListenerApp implements ListenerApp {
  readonly version = createHash('sha256').update(SOURCE + PLIST).digest('hex').slice(0, 12);
  private building?: Promise<void>;

  /** dir: outside the project, because macOS guards the Desktop folder. url: this API. */
  constructor(
    private readonly dir: string,
    private readonly url: string,
    private readonly token?: string,
  ) {}

  async open(): Promise<void> {
    this.building ??= this.build().finally(() => (this.building = undefined));
    await this.building;
    await run('/usr/bin/open', ['-g', join(this.dir, 'Jarvis.app')], 10_000);
  }

  private async build(): Promise<void> {
    const app = join(this.dir, 'Jarvis.app');
    const built = join(this.dir, 'version');
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    writeFileSync(join(this.dir, 'jarvis.json'), JSON.stringify({ url: this.url, version: this.version, token: this.token }), { mode: 0o600 });
    if (existsSync(app) && existsSync(built) && readFileSync(built, 'utf8') === this.version) return;
    rmSync(app, { recursive: true, force: true });
    mkdirSync(join(app, 'Contents/MacOS'), { recursive: true });
    writeFileSync(join(app, 'Contents/Info.plist'), PLIST);
    const source = join(this.dir, 'Jarvis.swift');
    writeFileSync(source, SOURCE);
    await run('/usr/bin/swiftc', ['-O', '-parse-as-library', source, '-o', join(app, 'Contents/MacOS/Jarvis')], 300_000);
    // Signed on this Mac only, so macOS can remember your choice about the microphone.
    await run('/usr/bin/codesign', ['--force', '--sign', '-', app], 30_000);
    rmSync(source, { force: true });
    writeFileSync(built, this.version);
  }
}
