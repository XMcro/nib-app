import AVFAudio
import Capacitor
import CoreMedia
import Foundation
import Speech

/// Voice notes (src/lib/voiceNotes.ts): the microphone recorded, from iOS 26 and macOS 26, where Apple's speech
/// recognition can turn it into text on the device. Kept as 16 kHz mono 16-bit audio, as that recognition takes it,
/// in pieces of five minutes in Application Support/Recordings/<id>/: a piece is closed, whole, as the next begins,
/// so if Nib is closed mid-recording, at most the piece under way is lost. With the screen locked it goes on
/// (UIBackgroundModes audio). A call, or another app taking the microphone, pauses it, and the page is told so,
/// and it goes on by itself once that's over, where iOS says it may; the device running out of room pauses it too. Another microphone coming or going
/// (AirPods, headphones) is followed. "recording" tells the page how long so far and how loud, a few times a second.
///
/// Each piece is turned into text as it closes, on the device (Apple's SpeechTranscriber where this device has it,
/// its DictationTranscriber where not), and its text kept beside it as NNN.json; `finish` does any not done yet,
/// telling "transcribing" how far, and answers the whole. A recording stays, `left`, till the page `discard`s it,
/// once its note is made; `compress` makes it one .m4a first, to attach or save a copy of.
@objc(NibRecorderPlugin)
public class NibRecorderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NibRecorderPlugin"
    public let jsName = "NibRecorder"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pause", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "left", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "compress", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discard", returnType: CAPPluginReturnPromise)
    ]

    private static let rate = 16_000.0
    private static let pieceFrames = AVAudioFramePosition(300 * rate)

    /// A recording under way. Everything to do with one happens on `queue`.
    private final class Recording {
        let id: String
        let folder: URL
        let format: AVAudioFormat
        /// From the microphone as it is now: made again when it changes.
        var converter: AVAudioConverter?
        var file: AVAudioFile?
        /// Each piece, and how far into the recording, in frames, it starts.
        var pieces: [(url: URL, at: AVAudioFramePosition)] = []
        var frames: AVAudioFramePosition = 0
        var paused = false
        var interrupted = false
        /// Paused because the device had no room for more.
        var full = false
        var level: Float = 0
        var told = Date.distantPast

        init(id: String, folder: URL, format: AVAudioFormat) {
            self.id = id
            self.folder = folder
            self.format = format
        }
    }

    private let engine = AVAudioEngine()
    private let queue = DispatchQueue(label: "app.nib.recorder")
    private var recording: Recording?
    private var watching: NSObjectProtocol?
    private var changing: NSObjectProtocol?
    /// The pieces being turned into text, one after another: each waits for the last.
    private var chain: Task<Void, Never>?

    /// Kept out of the device's backups, to iCloud, a computer or Time Machine: a recording is the writer's own voice,
    /// and its text, till its note is made, and one put off or that couldn't be made into text stays (the audit of
    /// 2026-11-29). Marked on the folder, which marks all that's in it, recordings from before this among them.
    private static let recordings: URL? = {
        guard var folder = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            .appendingPathComponent("Recordings", isDirectory: true) else { return nil }
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var unsaved = URLResourceValues()
        unsaved.isExcludedFromBackup = true
        try? folder.setResourceValues(unsaved)
        return folder
    }()

    /// A recording's folder, by an id the page was given: never a path of the page's making.
    private static func folder(_ id: String?) -> URL? {
        guard let id, UUID(uuidString: id) != nil else { return nil }
        return recordings?.appendingPathComponent(id, isDirectory: true)
    }

    /// Whether this device can make voice notes: from iOS 26 and macOS 26, in a language its recognition knows.
    ///
    /// And the recording going now, if one is. The page asks this as it loads, and a page loaded again while one
    /// is going (iOS ends the web page under a long recording; the error screen reloads it) knew nothing of it:
    /// no bar, no Stop, no limit, and the microphone on until Nib was closed (the audit of 2026-11-29).
    @objc func status(_ call: CAPPluginCall) {
        guard #available(iOS 26, macCatalyst 26, *) else { return call.resolve(["available": false]) }
        Task {
            let available = await Self.module() != nil
            // Read last, as the answer goes: one paused while this waited is told as paused.
            self.queue.async {
                var answer: JSObject = ["available": available]
                if let recording = self.recording { answer["recording"] = Self.heard(recording) }
                call.resolve(answer)
            }
        }
    }

    // MARK: Text

    /// The recognition for this device's language: Apple's SpeechTranscriber where the device has it, else its
    /// DictationTranscriber. None where neither knows the language.
    @available(iOS 26, macCatalyst 26, *)
    private static func module() async -> (any SpeechModule)? {
        if SpeechTranscriber.isAvailable, let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale.current) {
            return SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange])
        }
        if let locale = await DictationTranscriber.supportedLocale(equivalentTo: Locale.current) {
            return DictationTranscriber(locale: locale, contentHints: [], transcriptionOptions: [.punctuation], reportingOptions: [], attributeOptions: [.audioTimeRange])
        }
        return nil
    }

    private struct Failed: Error {
        let code: String
    }

    /// `module` ready to use: Apple's model for it fetched first if it isn't on the device, `fetching` told so.
    @available(iOS 26, macCatalyst 26, *)
    private static func ready(_ module: any SpeechModule, fetching: () -> Void) async throws {
        do {
            if let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) {
                fetching()
                try await request.downloadAndInstall()
            }
        } catch {
            throw Failed(code: "model")
        }
    }

    /// What was said in the piece at `url`: each phrase, with where it starts and ends in the piece, in seconds.
    @available(iOS 26, macCatalyst 26, *)
    private static func transcribe(_ url: URL, with module: any SpeechModule) async throws -> [[String: Any]] {
        let file = try AVAudioFile(forReading: url)
        let analyzer = SpeechAnalyzer(modules: [module])
        func said(_ text: AttributedString, _ range: CMTimeRange) -> [String: Any] {
            ["text": String(text.characters), "start": range.start.seconds.isFinite ? range.start.seconds : 0, "end": CMTimeRangeGetEnd(range).seconds.isFinite ? CMTimeRangeGetEnd(range).seconds : 0]
        }
        let collect: Task<[[String: Any]], Error>
        if let speech = module as? SpeechTranscriber {
            collect = Task { var all: [[String: Any]] = []; for try await result in speech.results { all.append(said(result.text, result.range)) }; return all }
        } else if let dictation = module as? DictationTranscriber {
            collect = Task { var all: [[String: Any]] = []; for try await result in dictation.results { all.append(said(result.text, result.range)) }; return all }
        } else {
            throw Failed(code: "unsupported")
        }
        if let last = try await analyzer.analyzeSequence(from: file) {
            try await analyzer.finalizeAndFinish(through: last)
        } else {
            await analyzer.cancelAndFinishNow()
        }
        return try await collect.value
    }

    /// The piece at `url` turned into text and kept beside it, unless it's been done already. A recognition of its
    /// own for each: one can't serve two analyses (SpeechAnalyzer stops Nib if it's asked to).
    @available(iOS 26, macCatalyst 26, *)
    private static func keepText(of url: URL) async throws {
        let text = url.deletingPathExtension().appendingPathExtension("json")
        if FileManager.default.fileExists(atPath: text.path) { return }
        guard let module = await module() else { throw Failed(code: "unsupported") }
        let said = try await transcribe(url, with: module)
        try JSONSerialization.data(withJSONObject: said).write(to: text, options: .atomic)
    }

    /// A piece just closed while recording, turned into text after any before it, while the recording goes on. If
    /// it can't be now (no model yet), `finish` tries again.
    private func textLater(_ url: URL) {
        guard #available(iOS 26, macCatalyst 26, *) else { return }
        let before = chain
        chain = Task.detached(priority: .utility) {
            await before?.value
            guard let module = await Self.module(), await AssetInventory.status(forModules: [module]) == .installed else { return }
            try? await Self.keepText(of: url)
        }
    }

    /// A recording's pieces, in order, each with where it starts and how long it is, in seconds; an empty one let go.
    private static func pieces(in folder: URL) -> [(url: URL, at: Double, seconds: Double)] {
        let files = ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [])
            .filter { $0.pathExtension == "caf" }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
        var at = 0.0
        var found: [(URL, Double, Double)] = []
        for url in files {
            guard let file = try? AVAudioFile(forReading: url), file.length > 0 else { continue }
            let seconds = Double(file.length) / file.fileFormat.sampleRate
            found.append((url, at, seconds))
            at += seconds
        }
        return found
    }

    private static func startedAt(_ folder: URL) -> Double {
        let meta = (try? Data(contentsOf: folder.appendingPathComponent("meta.json"))).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        if let at = meta?["startedAt"] as? Double { return at }
        let made = (try? FileManager.default.attributesOfItem(atPath: folder.path)[.creationDate] as? Date) ?? Date()
        return made.timeIntervalSince1970 * 1000
    }

    /// The recording turned into text, every piece: those not done while recording, now, "transcribing" told how
    /// far. `unsupported` where the device can't, `model` where Apple's model couldn't be fetched, `busy` while
    /// it's still being recorded.
    @objc func finish(_ call: CAPPluginCall) {
        guard #available(iOS 26, macCatalyst 26, *) else { return call.reject("Not on this device.", "unsupported") }
        guard let id = call.getString("id"), let folder = Self.folder(id), FileManager.default.fileExists(atPath: folder.path) else {
            return call.reject("No such recording.")
        }
        queue.async {
            guard self.recording?.id != id else { return call.reject("Still recording.", "busy") }
            let before = self.chain
            let pieces = Self.pieces(in: folder)
            let tell = { (done: Int, preparing: Bool) in
                self.notifyListeners("transcribing", data: ["id": id, "done": done, "of": pieces.count, "preparing": preparing])
            }
            let work = Task.detached(priority: .userInitiated) {
                await before?.value
                do {
                    guard let module = await Self.module() else { throw Failed(code: "unsupported") }
                    try await Self.ready(module) { tell(0, true) }
                    var segments: [JSObject] = []
                    for (done, piece) in pieces.enumerated() {
                        tell(done, false)
                        try await Self.keepText(of: piece.url)
                        let text = piece.url.deletingPathExtension().appendingPathExtension("json")
                        let said = (try? JSONSerialization.jsonObject(with: Data(contentsOf: text)) as? [[String: Any]]) ?? []
                        for one in said {
                            segments.append([
                                "text": one["text"] as? String ?? "",
                                "at": piece.at + (one["start"] as? Double ?? 0),
                                "to": piece.at + (one["end"] as? Double ?? 0),
                            ])
                        }
                    }
                    tell(pieces.count, false)
                    call.resolve(["id": id, "startedAt": Self.startedAt(folder), "seconds": pieces.reduce(0) { $0 + $1.seconds }, "segments": segments])
                } catch let failed as Failed {
                    call.reject("Couldn’t turn the recording into text.", failed.code)
                } catch {
                    call.reject("Couldn’t turn the recording into text.", nil, error)
                }
            }
            self.chain = Task { await work.value }
        }
    }

    /// The recordings not yet made into notes, oldest first: as when Nib closed before one was. Not one being recorded.
    @objc func left(_ call: CAPPluginCall) {
        queue.async {
            guard let root = Self.recordings else { return call.resolve(["recordings": []]) }
            let folders = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
            let kept: [JSObject] = folders.compactMap { folder in
                let id = folder.lastPathComponent
                guard UUID(uuidString: id) != nil, id != self.recording?.id else { return nil }
                let pieces = Self.pieces(in: folder)
                guard !pieces.isEmpty else { return nil }
                return ["id": id, "startedAt": Self.startedAt(folder), "seconds": pieces.reduce(0) { $0 + $1.seconds }]
            }
            call.resolve(["recordings": kept.sorted { ($0["startedAt"] as? Double ?? 0) < ($1["startedAt"] as? Double ?? 0) }])
        }
    }

    /// The recording as one compressed file, AAC at 24 kbit/s (about 10 MB an hour), named `name` in
    /// Caches/exports, where an attachment is read from and the share sheet and Save dialog take it from.
    @objc func compress(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let folder = Self.folder(id), FileManager.default.fileExists(atPath: folder.path),
              let given = call.getString("name"), case let name = (given as NSString).lastPathComponent,
              name.hasSuffix(".m4a"), !name.hasPrefix("."), !name.contains("/") else { return call.reject("No such recording.") }
        queue.async {
            guard self.recording?.id != id else { return call.reject("Still recording.", "busy") }
            Task.detached(priority: .userInitiated) {
                do {
                    let exports = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                        .appendingPathComponent("exports", isDirectory: true)
                    try FileManager.default.createDirectory(at: exports, withIntermediateDirectories: true)
                    let url = exports.appendingPathComponent(name)
                    try? FileManager.default.removeItem(at: url)
                    let settings: [String: Any] = [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: Self.rate, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 24_000]
                    // Closed before it's answered, so the file is whole.
                    do {
                        let out = try AVAudioFile(forWriting: url, settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false)
                        for piece in Self.pieces(in: folder) {
                            let file = try AVAudioFile(forReading: piece.url, commonFormat: .pcmFormatFloat32, interleaved: false)
                            guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: 16_384) else { continue }
                            while file.framePosition < file.length {
                                try file.read(into: buffer)
                                if buffer.frameLength == 0 { break }
                                try out.write(from: buffer)
                            }
                        }
                    }
                    let size = (try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int) ?? 0
                    call.resolve(["path": url.absoluteString, "size": size])
                } catch {
                    call.reject("Couldn’t make the audio file.", nil, error)
                }
            }
        }
    }

    /// Made into a note: the recording let go of, its pieces and their text deleted. Not one still being recorded.
    @objc func discard(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let folder = Self.folder(id) else { return call.reject("No such recording.") }
        queue.async {
            guard self.recording?.id != id else { return call.reject("Still recording.", "busy") }
            try? FileManager.default.removeItem(at: folder)
            call.resolve()
        }
    }

    /// The microphone asked for, the first time, then recording. `denied` when it isn't allowed; `away` unless Nib is
    /// in front with its cover down. The page asks only when the writer chooses New voice note, but script that ever
    /// got into it could have asked with Nib away or locked (the audit of 2026-11-29).
    @objc func start(_ call: CAPPluginCall) {
        guard #available(iOS 26, macCatalyst 26, *) else { return call.reject("Not on this device.", "unavailable") }
        DispatchQueue.main.async {
            guard self.bridge?.viewController?.view.window?.windowScene?.activationState == .foregroundActive,
                  !NibLock.shared.locked, !NibLock.shared.covering else { return call.reject("Nib isn’t in front.", "away") }
            AVAudioApplication.requestRecordPermission { allowed in
                self.queue.async {
                    guard allowed else { return call.reject("The microphone isn’t allowed.", "denied") }
                    guard self.recording == nil else { return call.reject("Already recording.", "busy") }
                    let id = UUID().uuidString
                    do {
                        try self.begin(id)
                        call.resolve(["id": id])
                    } catch {
                        // Nothing recorded: its folder goes too, or it would be offered as a voice note to finish.
                        self.end()
                        if let folder = Self.folder(id) { try? FileManager.default.removeItem(at: folder) }
                        call.reject("Couldn’t start recording.", nil, error)
                    }
                }
            }
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        queue.async {
            if let recording = self.recording {
                recording.paused = true
                self.engine.pause()
                self.tell(recording, now: true)
            }
            call.resolve()
        }
    }

    /// Recording again after a pause, the writer's, a call's or a full device's: `away` unless Nib is in front with its
    /// cover down, as for `start`. The page asks only when the writer chooses Resume, but script that ever got into it
    /// could have asked with Nib away or locked (the audit of 2026-11-29). A call's end isn't this: where iOS says the
    /// recording may go on, it goes on by itself (`begin`), screen locked or not, as the writer's recording went on before.
    @objc func resume(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.bridge?.viewController?.view.window?.windowScene?.activationState == .foregroundActive,
                  !NibLock.shared.locked, !NibLock.shared.covering else { return call.reject("Nib isn’t in front.", "away") }
            self.queue.async {
                guard let recording = self.recording else { return call.resolve() }
                do {
                    try self.goOn(recording)
                    call.resolve()
                } catch {
                    call.reject("Couldn’t go on recording.", nil, error)
                }
            }
        }
    }

    /// Recording again, from the microphone as it is now, into a piece begun afresh if the last couldn't be.
    private func goOn(_ recording: Recording) throws {
        try AVAudioSession.sharedInstance().setActive(true)
        if recording.file == nil { try openPiece(recording) }
        try listen(recording)
        recording.paused = false
        recording.interrupted = false
        recording.full = false
        tell(recording, now: true)
    }

    /// Ends it: every piece kept. A last piece begun just as it was stopped, with nothing in it, let go.
    @objc func stop(_ call: CAPPluginCall) {
        queue.async {
            guard let recording = self.recording else { return call.reject("Nothing is being recorded.") }
            self.end()
            if let last = recording.pieces.last, last.at >= recording.frames { try? FileManager.default.removeItem(at: last.url) }
            call.resolve(["id": recording.id, "seconds": Double(recording.frames) / Self.rate])
        }
    }

    // MARK: Recording, on `queue`

    @available(iOS 26, macCatalyst 26, *)
    private func begin(_ id: String) throws {
        // On a Mac too: a Mac Catalyst app's session starts as playback only, and its microphone has no channels.
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try session.setActive(true)
        // A call, or another app taking the microphone: paused, and the page told why. Once it's over, where iOS
        // says the recording may go on, it does, by itself; if it can't, Resume tries again. One the writer had
        // paused stays paused.
        watching = NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: session, queue: nil) { [weak self] note in
            guard let self, let kind = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init) else { return }
            let options = AVAudioSession.InterruptionOptions(rawValue: note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
            self.queue.async {
                guard let recording = self.recording else { return }
                switch kind {
                case .began:
                    guard !recording.paused else { return }
                    recording.paused = true
                    recording.interrupted = true
                    self.tell(recording, now: true)
                case .ended:
                    guard options.contains(.shouldResume), recording.interrupted else { return }
                    try? self.goOn(recording)
                @unknown default:
                    return
                }
            }
        }
        guard let folder = Self.folder(id) else { throw NSError(domain: "NibRecorder", code: 2) }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        // When it began, for the note's date and for offering it again if Nib closes first.
        try JSONSerialization.data(withJSONObject: ["startedAt": Date().timeIntervalSince1970 * 1000]).write(to: folder.appendingPathComponent("meta.json"), options: .atomic)
        guard let format = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: Self.rate, channels: 1, interleaved: true) else {
            throw NSError(domain: "NibRecorder", code: 1, userInfo: [NSLocalizedDescriptionKey: "No microphone to record from."])
        }
        let recording = Recording(id: id, folder: folder, format: format)
        try openPiece(recording)
        self.recording = recording
        try listen(recording)
        // Another microphone (AirPods, headphones, another input chosen on a Mac): the engine stops by itself, so
        // it's begun again from the new one. Paused, and the page told, if it can't be.
        changing = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: nil) { [weak self] _ in
            self?.queue.async {
                guard let self, let recording = self.recording, !recording.paused else { return }
                do {
                    try self.listen(recording)
                } catch {
                    recording.paused = true
                    self.tell(recording, now: true)
                }
            }
        }
    }

    /// The microphone as it is now, tapped and converted to the recording's format, and the engine started.
    private func listen(_ recording: Recording) throws {
        let input = engine.inputNode
        input.removeTap(onBus: 0)
        let natural = input.outputFormat(forBus: 0)
        guard natural.sampleRate > 0, natural.channelCount > 0, let converter = AVAudioConverter(from: natural, to: recording.format) else {
            throw NSError(domain: "NibRecorder", code: 1, userInfo: [NSLocalizedDescriptionKey: "No microphone to record from."])
        }
        recording.converter = converter
        input.installTap(onBus: 0, bufferSize: 4096, format: natural) { [weak self] buffer, _ in
            self?.queue.async { self?.take(buffer, into: recording) }
        }
        engine.prepare()
        try engine.start()
    }

    /// No room to write more: paused, what's recorded kept, and the page told why.
    private func stall(_ recording: Recording) {
        recording.paused = true
        recording.full = true
        engine.pause()
        tell(recording, now: true)
    }

    private func openPiece(_ recording: Recording) throws {
        let url = recording.folder.appendingPathComponent(String(format: "%03d.caf", recording.pieces.count))
        recording.file = try AVAudioFile(forWriting: url, settings: recording.format.settings, commonFormat: .pcmFormatInt16, interleaved: true)
        recording.pieces.append((url, recording.frames))
    }

    private func take(_ buffer: AVAudioPCMBuffer, into recording: Recording) {
        guard self.recording === recording, !recording.paused, let file = recording.file, let converter = recording.converter else { return }
        let capacity = AVAudioFrameCount(Double(buffer.frameLength) * Self.rate / buffer.format.sampleRate) + 32
        guard let out = AVAudioPCMBuffer(pcmFormat: recording.format, frameCapacity: capacity) else { return }
        var given = false
        var failure: NSError?
        converter.convert(to: out, error: &failure) { _, status in
            if given { status.pointee = .noDataNow; return nil }
            given = true
            status.pointee = .haveData
            return buffer
        }
        guard failure == nil, out.frameLength > 0 else { return }
        do {
            try file.write(from: out)
        } catch {
            return stall(recording)
        }
        recording.frames += AVAudioFramePosition(out.frameLength)
        if let samples = buffer.floatChannelData?[0], buffer.frameLength > 0 {
            var sum: Float = 0
            for at in 0 ..< Int(buffer.frameLength) { sum += samples[at] * samples[at] }
            recording.level = min(1, (sum / Float(buffer.frameLength)).squareRoot() * 8)
        }
        // Five minutes in this piece: it's closed, whole, the next begun, and it's turned into text meanwhile.
        if recording.frames - (recording.pieces.last?.at ?? 0) >= Self.pieceFrames, let closed = recording.pieces.last?.url {
            recording.file = nil
            textLater(closed)
            do { try openPiece(recording) } catch { return stall(recording) }
        }
        tell(recording)
    }

    /// How long so far and how loud, a few times a second, or at once as it pauses or goes on.
    private func tell(_ recording: Recording, now: Bool = false) {
        guard now || Date().timeIntervalSince(recording.told) > 0.25 else { return }
        recording.told = Date()
        notifyListeners("recording", data: Self.heard(recording))
    }

    /// A recording as the page is told of it: how long so far, how loud, and whether and why it's paused.
    private static func heard(_ recording: Recording) -> JSObject {
        [
            "elapsed": Double(recording.frames) / rate,
            "level": recording.paused ? 0 : Double(recording.level),
            "paused": recording.paused,
            "interrupted": recording.interrupted,
            "full": recording.full,
        ]
    }

    private func end() {
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        recording?.file = nil
        recording = nil
        for observer in [watching, changing].compactMap({ $0 }) { NotificationCenter.default.removeObserver(observer) }
        watching = nil
        changing = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
