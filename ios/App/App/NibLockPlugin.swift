import Foundation
import Capacitor
import CoreText
import LocalAuthentication
import UIKit
import WidgetKit

/// "Lock Nib": Face ID, Touch ID or the device passcode before anything is
/// shown. Enforced here rather than in the page: the cover has to be up before
/// the web view has drawn anything on a cold launch, and before iOS takes the
/// app-switcher snapshot on the way out, and JavaScript runs too late for both.
/// The page only shows and changes the setting (src/lib/lock.ts).
///
/// The cover is its own window above Nib's, not a view inside it, so it also
/// covers whatever Nib has presented on top: a share sheet, the Save dialog.
final class NibLock {
    static let shared = NibLock()

    private static let enabledKey = "nib.lock.enabled"
    private static let afterKey = "nib.lock.after"
    /// The delays Settings offers (src/lib/lock.ts `LOCK_AFTER`). Anything else
    /// is taken down to the nearest of them, never up.
    private static let delays = [0, 60, 300, 900, 3600]
    private static func clamped(_ after: Int) -> Int { delays.last { $0 <= after } ?? 0 }

    /// Stored natively, so it is known before the page loads.
    var enabled: Bool { UserDefaults.standard.bool(forKey: Self.enabledKey) }
    /// Seconds away before it locks again; 0 is immediately.
    var after: Int { Self.clamped(UserDefaults.standard.integer(forKey: Self.afterKey)) }

    private var cover: UIWindow?
    private weak var scene: UIWindowScene?
    /// Nib's own window, to take the keyboard from and to hand focus back to.
    private weak var window: UIWindow?
    /// Authentication is needed before the cover comes down. Read by the Mac
    /// menu bar (AppDelegate), whose commands would otherwise run behind it.
    private(set) var locked = false
    /// The cover is up, locked or not: in privacy mode it's up while the
    /// screen is recorded. Read by NibStore, which asks for no review over it.
    var covering: Bool { cover.map { !$0.isHidden } ?? false }
    /// The Face ID or passcode sheet makes the app resign and become active
    /// again. Without this, coming back from the sheet would ask again, forever.
    private var authenticating = false
    /// The sheet being shown, so that leaving can call it off.
    private var context: LAContext?
    /// Face ID or the passcode has been asked for since Nib was last left.
    /// Closing that sheet, with Cancel or after a face it didn't know, makes
    /// Nib active again too, and asking then put the sheet straight back:
    /// so it's asked once on coming back, and after that the cover's button
    /// asks. Leaving Nib clears it.
    private var askedHere = false
    #if targetEnvironment(macCatalyst)
    /// The window has come to the front since Nib opened. Till then Touch ID
    /// waits: asked at once, its panel came up over the app in front and
    /// Nib's window, with the cover on it, stayed behind until clicked in
    /// the Dock (the owner's recording, 13 December 2026).
    private var windowShown = false
    #endif
    /// When Nib went away, in nanoseconds of a clock that keeps counting while
    /// the device sleeps and that setting the date and time can't move. With
    /// `Date()`, setting the clock back opened Nib without asking.
    private var awayAt: UInt64?
    /// Nib has stopped being the app in use, on an iPad, but hasn't left:
    /// back within `moment`, in nanoseconds, it wasn't away (`sceneDidBecomeActive`).
    private var onlyResigned = false
    /// Ten seconds, so Control Center or a glance at another app doesn't ask
    /// for Face ID again, and a real stay beside another app still does (the
    /// user's choice, 2026-11-13; it was two).
    private static let moment: Int64 = 10_000_000_000
    private static func now() -> UInt64 { clock_gettime_nsec_np(CLOCK_MONOTONIC) }
    #if targetEnvironment(macCatalyst)
    /// Covers a window left showing behind another app's once the delay is up.
    private var relock: Timer?

    /// The Mac's own signs it has been left with Nib in front: its screen
    /// locked, its displays asleep, or itself asleep. Nib stays the app in use
    /// through each, so none was away, and a Mac locked for an hour opened on
    /// the notes (the audit of 2026-11-29). The screen's are the system's, to
    /// every app; the rest are the workspace's, AppKit's, which a Mac Catalyst
    /// app runs in but can't name.
    private static let leaving = ["com.apple.screenIsLocked", "NSWorkspaceScreensDidSleepNotification", "NSWorkspaceWillSleepNotification"]
    private static let returning = ["com.apple.screenIsUnlocked", "NSWorkspaceScreensDidWakeNotification", "NSWorkspaceDidWakeNotification"]
    /// The screen is locked: the displays waking isn't coming back till it's unlocked too.
    private var screenLocked = false
    private var screenWatch: ScreenWatch?

    private func watchScreen() {
        guard screenWatch == nil else { return }
        let watch = ScreenWatch { [weak self] name in self?.screenChanged(name) }
        screenWatch = watch
        let workspace = (NSClassFromString("NSWorkspace") as AnyObject?)?.value(forKeyPath: "sharedWorkspace.notificationCenter") as? NotificationCenter
        for name in Self.leaving + Self.returning {
            if name.hasPrefix("com.apple.") {
                // At once, even with Nib not in front, when the system holds them back by default: heard late, a
                // lock and an unlock could come in the wrong order, and the delay run out with the writer back.
                DistributedNotificationCenter.default().addObserver(watch, selector: #selector(ScreenWatch.heard(_:)), name: Notification.Name(name), object: nil, suspensionBehavior: .deliverImmediately)
            } else {
                workspace?.addObserver(watch, selector: #selector(ScreenWatch.heard(_:)), name: Notification.Name(name), object: nil)
            }
        }
    }

    /// Away, as another app in front is, unless it is already; back, as on coming back to Nib, once the screen is
    /// awake and unlocked. Nib not in front has gone away already, and comes back as it becomes active.
    private func screenChanged(_ name: String) {
        if name == "com.apple.screenIsLocked" { screenLocked = true }
        if name == "com.apple.screenIsUnlocked" { screenLocked = false }
        guard scene?.activationState == .foregroundActive else { return }
        if Self.leaving.contains(name) { if awayAt == nil { sceneWillResignActive() } }
        else if !screenLocked { sceneDidBecomeActive() }
    }
    #endif
    /// The page's vault is open (NibLockPlugin `vault`), so a locked note's
    /// text or title may be on screen: covered on the way out, for the
    /// app-switcher snapshot, even with Lock Nib off.
    var vaultOpen = false

    private static let privacyKey = "nib.lock.privacy"
    /// Privacy mode (Settings, on an iPhone or iPad): covered on the way out
    /// whatever is on screen, as with the vault open, and with nothing asked
    /// on the way back; and covered for as long as the screen is being
    /// recorded, mirrored or shared (`watched`). Stored natively, so it holds
    /// before the page loads.
    var privacy: Bool {
        get { UserDefaults.standard.bool(forKey: Self.privacyKey) }
        set {
            UserDefaults.standard.set(newValue, forKey: Self.privacyKey)
            // Turned on or off while a recording runs: covered, or shown, from now.
            captureChanged()
        }
    }

    /// In privacy mode with the screen being recorded, mirrored or shared:
    /// the cover is up, and stays up through whatever else would take it down.
    private var watched: Bool {
        #if targetEnvironment(macCatalyst)
        return false
        #else
        return privacy && scene?.screen.isCaptured == true
        #endif
    }
    private var captureWatch: NSObjectProtocol?
    static let watchedReason = "Covered while the screen is being recorded or shared. Privacy mode is on in Nib’s Settings."

    private func captureChanged() {
        if watched { show() }
        // Not while Nib is away: coming back takes the cover down, or asks first.
        else if !locked, scene?.activationState == .foregroundActive { hide() }
    }

    // MARK: Scene lifecycle (SceneDelegate)

    func sceneDidConnect(_ scene: UIWindowScene, window: UIWindow?) {
        // A cover made for a scene since gone would show nowhere: made anew.
        if cover?.windowScene !== scene { cover = nil }
        self.scene = scene
        self.window = window
        backdrop()
        #if targetEnvironment(macCatalyst)
        watchScreen()
        #endif
        #if !targetEnvironment(macCatalyst)
        if captureWatch == nil {
            captureWatch = NotificationCenter.default.addObserver(forName: UIScreen.capturedDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
                self?.captureChanged()
            }
        }
        #endif
        // A cold launch always locks: there is no telling how long it was away.
        if enabled { lock(arriving: true) }
        // Launched into a recording, in privacy mode.
        else if watched { show(arriving: true) }
    }

    func sceneWillResignActive() {
        #if !targetEnvironment(macCatalyst)
        if !enabled, vaultOpen || privacy { return show(keepingKeyboard: true) }
        #endif
        guard enabled, !authenticating else { return }
        askedHere = false
        #if targetEnvironment(macCatalyst)
        // A Mac has no app-switcher snapshot, and covering the window every
        // time another app is in front would hide the writing for nothing.
        // Being away starts here instead, and a window left showing behind
        // another app's is covered once the delay is up, as it would be on
        // the way back.
        awayAt = Self.now()
        relock?.invalidate()
        relock = Timer.scheduledTimer(withTimeInterval: TimeInterval(after), repeats: false) { [weak self] _ in
            guard let self, self.enabled, !self.locked else { return }
            self.lock()
        }
        #else
        // Up before the snapshot is taken. This alone does not ask for Face ID:
        // pulling down Notification Center is not leaving. Nor does it take the
        // keyboard, and the caret with it: leaving does (sceneDidEnterBackground).
        show(keepingKeyboard: true)
        // Beside another app, though (Split View, Slide Over, Stage Manager), inactive is
        // that app in use with Nib still on screen, for as long as the writer
        // likes. That is away, as on the Mac: an hour in Safari beside Nib
        // ended with the notes open to a tap. On every iPad, as Nib's window
        // can be full-size with another app over it; a return within a moment
        // is Notification Center and the like, and isn't away.
        if UIDevice.current.userInterfaceIdiom == .pad, awayAt == nil {
            awayAt = Self.now()
            onlyResigned = true
        }
        #endif
    }

    func sceneDidEnterBackground() {
        #if !targetEnvironment(macCatalyst)
        if !enabled, vaultOpen || privacy { return show() }
        #endif
        guard enabled else { return }
        askedHere = false
        // Even with a Face ID or passcode sheet up: the sheet only makes Nib
        // resign, never leave, so being here means the writer left. Skipping
        // this left Nib uncovered and never relocking. Away since it went
        // inactive beside another app, if it did.
        awayAt = awayAt ?? Self.now()
        onlyResigned = false
        show()
        context?.invalidate()
    }

    func sceneDidBecomeActive() {
        #if targetEnvironment(macCatalyst)
        relock?.invalidate()
        relock = nil
        #endif
        guard !authenticating else { return }
        if !locked, enabled, let away = awayAt {
            // A clock that went backwards is not time to trust: lock.
            let away = Int64(bitPattern: Self.now()) - Int64(bitPattern: away)
            if away < 0 || away >= max(Int64(after) * 1_000_000_000, onlyResigned ? Self.moment : 0) { lock() }
        }
        awayAt = nil
        onlyResigned = false
        if locked { if !askedHere { askOnceShown() } }
        else if leaveWhenBack {
            leaveWhenBack = false
            leave()
        } else { hide() }
    }

    // MARK: Settings (NibLockPlugin)

    struct Status {
        var enabled: Bool
        var after: Int
        /// False when the device has no passcode, so there is nothing to unlock with.
        var available: Bool
        var biometry: String
        /// Behind the cover now, waiting for Face ID or the passcode.
        var locked: Bool
    }

    func status() -> Status {
        let context = LAContext()
        var error: NSError?
        let available = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error)
        // biometryType is only filled in once canEvaluatePolicy has been asked.
        _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        let biometry: String
        switch context.biometryType {
        case .faceID: biometry = "faceID"
        case .touchID: biometry = "touchID"
        default:
            if #available(iOS 17, macCatalyst 17, *), context.biometryType == .opticID { biometry = "opticID" } else { biometry = "none" }
        }
        return Status(enabled: enabled && available, after: after, available: available, biometry: biometry, locked: locked)
    }

    /// Turning it on or off asks first: on, to prove it will open again; off,
    /// so someone handed the unlocked phone cannot quietly leave it off. A
    /// longer delay while it is on asks too, for the same reason; a shorter one
    /// does not.
    func set(enabled next: Bool, after: Int, done: @escaping (Bool) -> Void) {
        let delay = Self.clamped(after)
        let turningOn = next && !enabled
        let store = {
            UserDefaults.standard.set(next, forKey: Self.enabledKey)
            UserDefaults.standard.set(delay, forKey: Self.afterKey)
            // A reminder shows past the lock: those already set stop showing their note's title.
            if turningOn { NibRemindersPlugin.retitle(nil, as: "A reminder") }
            // And the share sheet, which offered notes to add to by their titles, offers none.
            if turningOn { NibInbox.setTargets([]) }
            // And the widgets, which showed notes and books by their titles till Nib next left the front, show none
            // from now: what they have is kept without them, as it is while the lock is on (the audit of 2026-11-29).
            if turningOn, let shown = NibSnapshot.read() {
                NibSnapshot.write(shown.withheld)
                WidgetCenter.shared.reloadAllTimelines()
            }
            done(true)
        }
        if next == enabled {
            guard next, delay > self.after else { return store() }
            return authenticate(reason: "lock Nib less often") { ok in
                if ok { store() } else { done(false) }
            }
        }
        // The page disables the switch then, but it must not turn on with
        // nothing to unlock it.
        if next && !status().available { return done(false) }
        authenticate(reason: next ? "turn on Lock Nib" : "turn off Lock Nib") { ok in
            if ok { store() } else { done(false) }
        }
    }

    // MARK: The cover

    private func lock(arriving: Bool = false) {
        locked = true
        show(arriving: arriving)
        // The page shuts the vault when it is hidden, but a Mac window covered
        // after the delay never is: tell it (src/App.tsx `onLocked`).
        (window?.rootViewController as? CAPBridgeViewController)?.bridge?.triggerWindowJSEvent(eventName: "niblock")
    }

    private func unlock() {
        locked = false
        // On a launch, the page's loading screen waited behind the cover; it
        // plays now, as the cover goes (src/lib/opening.ts).
        (window?.rootViewController as? CAPBridgeViewController)?.bridge?.triggerWindowJSEvent(eventName: "nibunlock")
        leave()
    }

    /// Counts each time the cover is put up or starts to go, so a cover put
    /// up again while it was going stays up.
    private var going = 0
    /// Unlocked with Face ID's panel still over the middle of the screen,
    /// where Inkwell is: it wakes once Nib is in front again and the panel
    /// has gone (`sceneDidBecomeActive`), where it can be seen to.
    private var leaveWhenBack = false

    /// Unlocked: Inkwell wakes, or the nib lifts, and the cover fades from
    /// over Nib, which can be used from the first moment of it.
    private func leave() {
        guard let cover, !cover.isHidden, !watched, let controller = cover.rootViewController as? CoverController else { return hide() }
        guard scene?.activationState == .foregroundActive else {
            leaveWhenBack = true
            return
        }
        going += 1
        let mine = going
        cover.isUserInteractionEnabled = false
        window?.makeKeyAndVisible()
        controller.wake {
            guard mine == self.going else { return }
            UIView.animate(withDuration: max(0.2, 0.35 * self.motion), delay: 0, options: [.curveEaseOut]) {
                cover.alpha = 0
            } completion: { _ in
                guard mine == self.going else { return }
                self.hide()
                cover.alpha = 1
                cover.isUserInteractionEnabled = true
            }
        }
    }

    // MARK: Colours

    private static let colorsKey = "nib.lock.colors"

    /// The page's shell and ink (NibWindowPlugin `setCover`), kept for the next
    /// launch, whose cover is up before the page has said anything. Till the
    /// page first says, Nib's own light and dark (src/index.css).
    var colors: (shell: UIColor, ink: UIColor) {
        if let stored = UserDefaults.standard.stringArray(forKey: Self.colorsKey), stored.count == 2,
           let shell = Self.color(stored[0]), let ink = Self.color(stored[1]) {
            return (shell, ink)
        }
        return (
            UIColor { $0.userInterfaceStyle == .dark ? Self.color("#0e0f11")! : Self.color("#fafaf8")! },
            UIColor { $0.userInterfaceStyle == .dark ? Self.color("#e6e6e6")! : Self.color("#1a1a1a")! }
        )
    }

    func setColors(shell: String, ink: String) {
        guard Self.color(shell) != nil, Self.color(ink) != nil else { return }
        UserDefaults.standard.set([shell, ink], forKey: Self.colorsKey)
        restyle()
    }

    private static let lookKey = "nib.lock.look"

    /// What else the page says of the cover (NibWindowPlugin `setCover`),
    /// kept for the next launch as the colours are: Inkwell is in its corner,
    /// so it's asleep on the cover; Nib Plus, for its colours; and
    /// Customize's Motion. Till the page first says, the plain nib, moving.
    struct Look {
        var inkwell = false
        var plus = false
        var motion = "full"
    }

    var look: Look {
        let stored = UserDefaults.standard.dictionary(forKey: Self.lookKey) ?? [:]
        return Look(inkwell: stored["inkwell"] as? Bool ?? false, plus: stored["plus"] as? Bool ?? false, motion: stored["motion"] as? String ?? "full")
    }

    /// What's said, over what was; anything not said stays as it was.
    func setLook(inkwell: Bool?, plus: Bool?, motion: String?) {
        var next = look
        if let inkwell { next.inkwell = inkwell }
        if let plus { next.plus = plus }
        if let motion, ["full", "less", "none"].contains(motion) { next.motion = motion }
        UserDefaults.standard.set(["inkwell": next.inkwell, "plus": next.plus, "motion": next.motion], forKey: Self.lookKey)
        restyle()
    }

    /// How much the cover moves, as index.css's --m: all of it, half with
    /// Motion at Less, and none at None or when the system asks for less
    /// motion, which still fades it.
    var motion: Double {
        if UIAccessibility.isReduceMotionEnabled { return 0 }
        return ["less": 0.5, "none": 0][look.motion] ?? 1
    }

    /// The cover in the page's colours, and the status bar over it light or
    /// dark to suit them, whatever the system's own appearance.
    private func restyle() {
        backdrop()
        guard let cover else { return }
        (cover.rootViewController as? CoverController)?.recolor()
        var white: CGFloat = 0
        let stored = UserDefaults.standard.stringArray(forKey: Self.colorsKey) != nil
        colors.shell.getWhite(&white, alpha: nil)
        cover.overrideUserInterfaceStyle = !stored ? .unspecified : white < 0.5 ? .dark : .light
    }

    /// Behind the page, the window in the page's shell. While a field in a
    /// sheet is typed in, the page ends at the keyboard (MainViewController
    /// `fitsKeyboard`), and iOS 27's bar over the keyboard is glass: what
    /// showed through it was the window, a black band between the page and
    /// the keys (seen on the simulator, 11 December).
    private func backdrop() {
        window?.backgroundColor = colors.shell
    }

    /// `#rrggbb`, as the page's theme colours are written.
    private static func color(_ hex: String) -> UIColor? {
        guard hex.count == 7, hex.hasPrefix("#"), let value = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        return UIColor(red: CGFloat(value >> 16 & 0xFF) / 255, green: CGFloat(value >> 8 & 0xFF) / 255, blue: CGFloat(value & 0xFF) / 255, alpha: 1)
    }

    private func show(keepingKeyboard: Bool = false, arriving: Bool = false) {
        guard let scene else { return }
        // The keyboard sits above every window in the app, cover included, and
        // its suggestions can show words from the note, in the app-switcher
        // snapshot too.
        if !keepingKeyboard { window?.endEditing(true) }
        let window = cover ?? {
            let window = UIWindow(windowScene: scene)
            window.windowLevel = .alert + 1
            window.rootViewController = CoverController { [weak self] in
                self?.ask()
            }
            cover = window
            restyle()
            return window
        }()
        (window.rootViewController as? CoverController)?.showsUnlock = locked
        (window.rootViewController as? CoverController)?.says = watched ? Self.watchedReason : nil
        // Up again while it was going, or before it went: it stays, asleep.
        going += 1
        leaveWhenBack = false
        window.alpha = 1
        window.isUserInteractionEnabled = true
        (window.rootViewController as? CoverController)?.settle(arriving: arriving)
        window.isHidden = false
        window.makeKeyAndVisible()
        UIAccessibility.post(notification: .screenChanged, argument: window.rootViewController?.view)
    }

    private func hide() {
        guard let cover, !cover.isHidden else { return }
        // Still being recorded or shared, in privacy mode: the cover stays, with nothing left to unlock, saying why.
        if watched {
            (cover.rootViewController as? CoverController)?.showsUnlock = false
            (cover.rootViewController as? CoverController)?.says = Self.watchedReason
            return
        }
        cover.isHidden = true
        window?.makeKeyAndVisible()
        UIAccessibility.post(notification: .screenChanged, argument: nil)
    }

    /// `ask`, on the Mac only once the window is in front (`windowShown`):
    /// when AppKit makes it the main window, or after a moment and a half
    /// at most, so a window that never does is still asked for.
    private func askOnceShown() {
        #if targetEnvironment(macCatalyst)
        if !windowShown {
            askedHere = true
            var observer: NSObjectProtocol?
            var done = false
            let go = { [weak self] in
                guard let self, !done else { return }
                done = true
                if let observer { NotificationCenter.default.removeObserver(observer) }
                self.windowShown = true
                // Left meanwhile: coming back asks.
                guard self.locked, self.scene?.activationState == .foregroundActive else { return self.askedHere = false }
                self.ask()
            }
            observer = NotificationCenter.default.addObserver(forName: NSNotification.Name("NSWindowDidBecomeMainNotification"), object: nil, queue: .main) { _ in
                DispatchQueue.main.async { go() }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { go() }
            return
        }
        #endif
        ask()
    }

    /// Face ID or the passcode, to unlock: on coming back to Nib, or from the cover's button.
    private func ask() {
        askedHere = true
        let controller = cover?.rootViewController as? CoverController
        controller?.asking(true)
        authenticate(reason: "unlock your notes") { ok in
            if ok { self.unlock() }
            // Put away unanswered; not when it was turned down for another already up.
            else if !self.authenticating { controller?.asking(false) }
        }
    }

    private func authenticate(reason: String, then: @escaping (Bool) -> Void) {
        // One sheet at a time. A second request is answered, as a no, rather
        // than left waiting for ever.
        guard !authenticating else { return then(false) }
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            if (error as? LAError)?.code == .passcodeNotSet {
                // The passcode was removed after the lock was turned on. There
                // is nothing left to unlock with, so rather than shut the writer
                // out of their own notes, the lock opens and switches itself off.
                UserDefaults.standard.set(false, forKey: Self.enabledKey)
                return then(true)
            }
            return then(false)
        }
        authenticating = true
        self.context = context
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
            DispatchQueue.main.async {
                self.authenticating = false
                self.context = nil
                then(ok)
                // Left while the sheet was up, and back before it answered:
                // coming back was skipped then, so it happens now.
                if self.awayAt != nil, self.scene?.activationState == .foregroundActive { self.sceneDidBecomeActive() }
                #if targetEnvironment(macCatalyst)
                // Left while it was up, and still away: leaving was skipped,
                // as the sheet itself makes Nib resign, so no relock started.
                // A moment on, so the sheet has handed Nib back if it is here.
                DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
                    if self.scene?.activationState != .foregroundActive { self.sceneWillResignActive() }
                }
                #endif
            }
        }
    }
}

#if targetEnvironment(macCatalyst)
/// Hears the Mac's screen and sleep for NibLock, as the system's own notification centre takes only an object to tell.
private final class ScreenWatch: NSObject {
    private let changed: (String) -> Void

    init(_ changed: @escaping (String) -> Void) {
        self.changed = changed
    }

    @objc func heard(_ note: Notification) {
        changed(note.name.rawValue)
    }
}
#endif

private extension NSLayoutConstraint {
    func withPriority(_ priority: UILayoutPriority) -> NSLayoutConstraint {
        self.priority = priority
        return self
    }
}

/// Nothing of the writing: the nib where the launch screen has it, in the
/// page's colours, and the way back in. With Inkwell in its corner (the
/// page's `setCover`), the nib is Inkwell, asleep, drawn a little larger than
/// the launch screen's so its face can be seen: eyes shut, breathing, and z's
/// rising beside its head. Without, it says plainly that Nib is locked.
private final class CoverController: UIViewController {
    private let onUnlock: () -> Void
    /// In the launch screen's box, so a launch goes from one to the other with
    /// nothing moving; Inkwell grows from it (`InkwellView.grown`).
    private let nib = InkwellView()
    private let sleep = SleepView()
    private let words = UIStackView()
    private let heading = UILabel()
    private let subtitle = UILabel()
    private let line = UILabel()
    private let reason = UILabel()
    private let unlock = UIButton(type: .system)
    private var wordsTop: NSLayoutConstraint!
    /// The button under the words, where there's room (iPad, Mac), or near the bottom (iPhone).
    private var under: [NSLayoutConstraint] = []
    private var low: [NSLayoutConstraint] = []
    private var roomy: Bool?

    var showsUnlock = false {
        didSet { arrange() }
    }
    /// Why it's up, when that needs saying: nothing to unlock, and Nib is in front.
    var says: String? {
        didSet { arrange() }
    }

    init(onUnlock: @escaping () -> Void) {
        self.onUnlock = onUnlock
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// Caveat, the hand Inkwell's words are in on the page, from the asset
    /// catalog as the page has it: WOFF2, which Core Text reads as it is.
    private static let caveat: CTFontDescriptor? = {
        guard let data = NSDataAsset(name: "Caveat")?.data,
              let found = CTFontManagerCreateFontDescriptorsFromData(data as CFData) as? [CTFontDescriptor] else { return nil }
        return found.first
    }()

    static func hand(_ size: CGFloat) -> UIFont {
        caveat.map { CTFontCreateWithFontDescriptor($0, size, nil) as UIFont } ?? .italicSystemFont(ofSize: size * 0.8)
    }

    private static func serif(_ size: CGFloat) -> UIFont {
        let font = UIFont.systemFont(ofSize: size, weight: .medium)
        return font.fontDescriptor.withDesign(.serif).map { UIFont(descriptor: $0, size: size) } ?? font
    }

    private static func scaled(_ font: UIFont, _ style: UIFont.TextStyle) -> UIFont {
        // Grown with the system's text size, to a point: on an iPhone the words hang down from the middle towards
        // a button pinned to the bottom, and at the largest sizes ran under it (the audit of 2026-12-12).
        UIFontMetrics(forTextStyle: style).scaledFont(for: font, maximumPointSize: (font.pointSize * 1.4).rounded())
    }

    /// What opens Nib, in the words the device itself uses, and its symbol.
    private static func way() -> (title: String, symbol: String) {
        switch NibLock.shared.status().biometry {
        case "faceID": return ("Unlock with Face ID", "faceid")
        case "touchID": return ("Unlock with Touch ID", "touchid")
        case "opticID": return ("Unlock with Optic ID", "opticid")
        default:
            #if targetEnvironment(macCatalyst)
            return ("Unlock with your password", "lock")
            #else
            return ("Unlock with your passcode", "lock")
            #endif
        }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // VoiceOver reads this window and nothing behind it.
        view.accessibilityViewIsModal = true
        nib.isAccessibilityElement = true

        heading.text = "Nib is locked"
        heading.font = Self.scaled(Self.serif(24), .title2)
        subtitle.text = "Your writing is waiting."
        subtitle.font = Self.scaled(.systemFont(ofSize: 15), .subheadline)
        line.text = "Inkwell is keeping your pages locked and secure."
        line.font = Self.scaled(Self.hand(27), .title2)
        reason.font = Self.scaled(.systemFont(ofSize: 13), .footnote)
        for label in [heading, subtitle, line, reason] {
            label.numberOfLines = 0
            label.textAlignment = .center
            label.adjustsFontForContentSizeCategory = true
            words.addArrangedSubview(label)
        }
        words.axis = .vertical
        // Each line as wide as the words' column, its text centred in it. With
        // the stack centring them instead, a line that wraps kept its first
        // line's width and sat to the left (seen on the iPhone 18 Pro, 2026-11-27).
        words.alignment = .fill
        words.spacing = 6

        unlock.addAction(UIAction { [weak self] _ in self?.onUnlock() }, for: .touchUpInside)
        #if targetEnvironment(macCatalyst)
        // Drawn as on an iPad, a capsule in the page's ink, not as a Mac push button.
        unlock.preferredBehavioralStyle = .pad
        #endif

        for subview in [sleep, nib, words, unlock] {
            subview.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(subview)
        }
        wordsTop = words.topAnchor.constraint(equalTo: nib.centerYAnchor)
        NSLayoutConstraint.activate([
            // As index.html's loading screen has it (#nib-opening .nib-mark).
            nib.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            nib.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            nib.widthAnchor.constraint(equalToConstant: 55),
            nib.heightAnchor.constraint(equalToConstant: 89),
            // Just off Inkwell's head, up and to the right of its eyes.
            sleep.centerXAnchor.constraint(equalTo: nib.centerXAnchor, constant: 26),
            sleep.centerYAnchor.constraint(equalTo: nib.centerYAnchor, constant: -48),
            sleep.widthAnchor.constraint(equalToConstant: 1),
            sleep.heightAnchor.constraint(equalToConstant: 1),
            wordsTop,
            words.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            words.widthAnchor.constraint(equalToConstant: 300).withPriority(.defaultHigh + 1),
            words.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 32),
            unlock.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            unlock.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
        ])
        under = [unlock.topAnchor.constraint(equalTo: words.bottomAnchor, constant: 28)]
        low = [
            unlock.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -28),
            unlock.widthAnchor.constraint(greaterThanOrEqualToConstant: 236),
        ]
        recolor()
    }

    override func viewWillLayoutSubviews() {
        super.viewWillLayoutSubviews()
        let now = traitCollection.horizontalSizeClass == .regular
        guard now != roomy else { return }
        roomy = now
        NSLayoutConstraint.deactivate(now ? low : under)
        NSLayoutConstraint.activate(now ? under : low)
    }

    func recolor() {
        guard isViewLoaded else { return }
        let colors = NibLock.shared.colors
        let look = NibLock.shared.look
        view.backgroundColor = colors.shell
        nib.draw(ink: colors.ink, shell: colors.shell, face: look.inkwell, plus: look.plus)
        nib.accessibilityLabel = look.inkwell ? "Inkwell, asleep" : "Nib"
        sleep.ink = colors.ink
        sleep.isHidden = !look.inkwell
        heading.textColor = colors.ink
        line.textColor = colors.ink
        subtitle.textColor = colors.ink.withAlphaComponent(0.62)
        reason.textColor = colors.ink.withAlphaComponent(0.72)
        // Under Inkwell as grown, or under the launch screen's nib.
        wordsTop.constant = look.inkwell ? 89 * InkwellView.grown / 2 + 20 : 89 / 2 + 24
        dress(ink: colors.ink, shell: colors.shell)
        arrange()
    }

    private func dress(ink: UIColor, shell: UIColor) {
        let mac = traitCollection.userInterfaceIdiom == .mac
        let way = Self.way()
        var look = UIButton.Configuration.filled()
        look.cornerStyle = .capsule
        look.baseBackgroundColor = ink
        look.baseForegroundColor = shell
        look.title = way.title
        look.image = UIImage(systemName: way.symbol)
        look.imagePadding = mac ? 7 : 9
        look.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(pointSize: mac ? 15 : 19, weight: .medium)
        look.contentInsets = mac ? NSDirectionalEdgeInsets(top: 9, leading: 18, bottom: 9, trailing: 18) : NSDirectionalEdgeInsets(top: 15, leading: 24, bottom: 15, trailing: 24)
        let font = Self.scaled(.systemFont(ofSize: mac ? 14 : 17, weight: .semibold), .headline)
        look.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { attributes in
            var attributes = attributes
            attributes.font = font
            return attributes
        }
        unlock.configuration = look
    }

    /// What shows: the words and the button while it waits to be unlocked, and
    /// why it's up when that needs saying, with an eye struck through.
    private func arrange() {
        guard isViewLoaded else { return }
        let inkwell = NibLock.shared.look.inkwell
        let asking = showsUnlock && says == nil
        heading.isHidden = !asking || inkwell
        subtitle.isHidden = !asking || inkwell
        line.isHidden = !asking || !inkwell
        unlock.isHidden = !showsUnlock
        reason.isHidden = says == nil
        reason.attributedText = says.map { says in
            let text = NSMutableAttributedString()
            if let eye = UIImage(systemName: "eye.slash")?.withTintColor(reason.textColor, renderingMode: .alwaysOriginal) {
                text.append(NSAttributedString(attachment: NSTextAttachment(image: eye)))
                text.append(NSAttributedString(string: " "))
            }
            text.append(NSAttributedString(string: says))
            return text
        }
    }

    /// As it's put up: asleep, as it will stay, at once; or, on a launch, coming
    /// in on the launch screen's paper and growing into Inkwell as the rest
    /// comes in. The launch screen has no nib of its own: it can't know of
    /// Lock Nib, Inkwell or Plus, and its white nib went blue (13 December).
    func settle(arriving: Bool) {
        loadViewIfNeeded()
        let inkwell = NibLock.shared.look.inkwell
        let m = NibLock.shared.motion
        let grown = inkwell ? InkwellView.grown : 1
        let rest: [UIView] = [sleep, words, unlock]
        for view in rest { view.layer.removeAllAnimations() }
        nib.layer.removeAllAnimations()
        if arriving, m > 0 {
            nib.alpha = 0
            UIView.animate(withDuration: 0.25 * m, delay: 0, options: [.curveEaseOut]) { self.nib.alpha = 1 }
            nib.sleep(from: grown * 0.8, to: grown, over: 0.45 * m)
            for view in rest { view.alpha = 0 }
            UIView.animate(withDuration: 0.3 * m, delay: 0.25 * m, options: [.curveEaseOut]) {
                for view in rest { view.alpha = 1 }
            }
        } else {
            nib.alpha = 1
            nib.sleep(from: grown, to: grown, over: 0)
            for view in rest { view.alpha = 1 }
        }
        nib.breathe(inkwell && m > 0)
        sleep.drift(m > 0)
    }

    /// Face ID or the passcode is being asked for: the button, which the
    /// system's panel stands in for, goes, and is back if the asking is put
    /// away unanswered. Inkwell and the words stay where they are. They
    /// moved aside for the panel once, Inkwell up and the words down, and as
    /// Face ID came up it looked wrong (the owner's word on build 64, 11
    /// December); on an unlock Inkwell wakes where it is.
    func asking(_ on: Bool) {
        guard isViewLoaded else { return }
        let m = NibLock.shared.motion
        let fade = { self.unlock.alpha = on ? 0 : 1 }
        guard m > 0 else { return fade() }
        UIView.animate(withDuration: 0.2 * m, delay: 0, options: [.beginFromCurrentState, .allowUserInteraction], animations: fade)
    }

    /// Unlocked: Inkwell opens its eyes and hops, or the nib lifts, and then
    /// `done`, for the cover to go.
    func wake(then done: @escaping () -> Void) {
        let m = NibLock.shared.motion
        let inkwell = NibLock.shared.look.inkwell
        UIView.animate(withDuration: 0.2 * m) {
            self.sleep.alpha = 0
            self.unlock.alpha = 0
        }
        if inkwell { nib.wake(m) } else { nib.lift(m) }
        DispatchQueue.main.asyncAfter(deadline: .now() + (inkwell ? 0.5 : 0.15) * m, execute: done)
    }
}

/// The nib of the app icon (src/components/NibMark, whose outline `body` is),
/// in the launch screen's box; as Inkwell, with the writing buddy's face
/// (src/components/Buddy) cut out of it in the shell's colour, asleep or
/// awake, and with Nib Plus in the badge's colours as the corner has it.
private final class InkwellView: UIView {
    /// The launch screen's nib (LaunchScreen.storyboard), whose box this always is.
    static let box = CGSize(width: 55, height: 89)
    /// How much larger than the launch screen's nib Inkwell is drawn, so its face reads: 80 points wide.
    static let grown: CGFloat = 80.0 / 55.0
    static let body =
        "M31.2 0.1L32.4 0L33.5 0.3L34.3 0.9L34.9 1.6L35.3 2.4L38.6 10.6L40.5 15L43.2 20.1L45.5 24.2L48.2 28.5L52.2 34L55.6 38.1L62.6 46.2L63.2 47L63.7 48.1L64 49.5L63.8 50.9L63.4 52L59.4 57.7L57.1 61.4L55 65.1L52.7 70L50.6 75.2L49.5 78.6L48.2 83.1L47.3 87.6L47 88.1L46.6 88.4L45.9 88.6L33.8 88.8L33.6 88.7L33.5 87.4L33.5 57.8L33.9 57.1L35.7 56L36.5 55.3L37.1 54.6L38 52.8L38.2 51.9L38.2 50.7L38.1 49.6L37.8 48.8L37.3 47.7L36.6 46.9L36 46.3L34.9 45.6L33.8 45.1L32.8 44.9L31.5 44.9L30.2 45.2L28.9 45.7L27.9 46.4L27.2 47.1L26.5 48.3L26 49.6L25.8 50.7L25.8 51.9L26 52.5L26.8 54.3L27.4 55.1L28.4 56L30 57L30.3 57.4L30.4 57.8L30.4 87.3L30.3 88.7L18.4 88.7L17.7 88.6L16.9 88.1L16.6 87.6L15.7 83.1L14.4 78.6L13 74.4L11.2 70L9.3 65.8L7.2 62L4.7 57.9L0.7 52.3L0.2 51L0 49.9L0 48.9L0.3 47.8L1.2 46.3L2.2 45.1L8 38.5L11.4 34.4L14.7 30L18 24.9L21.5 18.9L23.8 14.2L26 9.1L28.8 1.9L29.2 1.3L30 0.6Z"

    /// The body, only moves and lines, and the collar under it, in NibMark's 64 by 103.4.
    private static let outline: UIBezierPath = {
        let path = UIBezierPath()
        let numbers = body.split(whereSeparator: { "MLZ ".contains($0) }).compactMap { Double($0) }
        for at in stride(from: 0, to: numbers.count - 1, by: 2) {
            let point = CGPoint(x: numbers[at], y: numbers[at + 1])
            if at == 0 { path.move(to: point) } else { path.addLine(to: point) }
        }
        path.close()
        path.append(UIBezierPath(roundedRect: CGRect(x: 10.5, y: 90.1, width: 42.9, height: 13.3), cornerRadius: 3.9))
        return path
    }()

    private static func curve(_ from: CGPoint, _ through: CGPoint, _ to: CGPoint) -> UIBezierPath {
        let path = UIBezierPath()
        path.move(to: from)
        path.addQuadCurve(to: to, controlPoint: through)
        return path
    }
    private static let shutEyes: UIBezierPath = {
        let path = curve(CGPoint(x: 19, y: 31.5), CGPoint(x: 23, y: 34.6), CGPoint(x: 27, y: 31.5))
        path.append(curve(CGPoint(x: 37, y: 31.5), CGPoint(x: 41, y: 34.6), CGPoint(x: 45, y: 31.5)))
        return path
    }()
    private static let openEyes: UIBezierPath = {
        let path = UIBezierPath(arcCenter: CGPoint(x: 23, y: 31), radius: 4.2, startAngle: 0, endAngle: 2 * .pi, clockwise: true)
        path.append(UIBezierPath(arcCenter: CGPoint(x: 41, y: 31), radius: 4.2, startAngle: 0, endAngle: 2 * .pi, clockwise: true))
        return path
    }()
    /// Asleep, a smaller smile; awake, Buddy's own.
    private static let sleepySmile = curve(CGPoint(x: 27, y: 40), CGPoint(x: 32, y: 42.6), CGPoint(x: 37, y: 40))
    private static let smile = curve(CGPoint(x: 25.5, y: 38.5), CGPoint(x: 32, y: 43.5), CGPoint(x: 38.5, y: 38.5))

    /// Grows about its middle, from the launch screen's size.
    private let figure = CALayer()
    /// Breathes and hops, from its foot, as Buddy does (index.css .nib-buddy).
    private let breath = CALayer()
    private let ink = CAShapeLayer()
    private let glow = CAGradientLayer()
    private let glowShape = CAShapeLayer()
    private let shut = CAShapeLayer()
    private let open = CAShapeLayer()
    private let mouth = CAShapeLayer()
    private var awake = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        layer.addSublayer(figure)
        figure.addSublayer(breath)
        glow.mask = glowShape
        glow.colors = [0x65aefe, 0x8097fc, 0x987df8].map { UIColor(red: CGFloat($0 >> 16 & 0xFF) / 255, green: CGFloat($0 >> 8 & 0xFF) / 255, blue: CGFloat($0 & 0xFF) / 255, alpha: 1).cgColor }
        glow.startPoint = .zero
        glow.endPoint = CGPoint(x: 1, y: 1)
        for part in [ink, glow, shut, open, mouth] { breath.addSublayer(part) }
        for part in [shut, mouth] {
            part.fillColor = nil
            part.lineCap = .round
        }
        open.opacity = 0
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    private func scaled(_ path: UIBezierPath) -> CGPath? {
        var scale = CGAffineTransform(scaleX: bounds.width / 64, y: bounds.width / 64)
        return path.cgPath.copy(using: &scale)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        figure.bounds = bounds
        figure.position = CGPoint(x: bounds.midX, y: bounds.midY)
        breath.bounds = bounds
        breath.anchorPoint = CGPoint(x: 0.5, y: 1)
        breath.position = CGPoint(x: bounds.midX, y: bounds.maxY)
        glow.frame = bounds
        ink.path = scaled(Self.outline)
        glowShape.path = ink.path
        shut.path = scaled(Self.shutEyes)
        open.path = scaled(Self.openEyes)
        mouth.path = scaled(awake ? Self.smile : Self.sleepySmile)
        shut.lineWidth = 3 * bounds.width / 64
        mouth.lineWidth = (awake ? 3.2 : 3) * bounds.width / 64
        CATransaction.commit()
    }

    func draw(ink color: UIColor, shell: UIColor, face: Bool, plus: Bool) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        ink.fillColor = color.cgColor
        glow.isHidden = !(face && plus)
        shut.strokeColor = shell.cgColor
        open.fillColor = shell.cgColor
        mouth.strokeColor = shell.cgColor
        for part in [shut, open, mouth] { part.isHidden = !face }
        CATransaction.commit()
    }

    /// Asleep, from `from` times the launch screen's size to `to`, its face coming in as it grows.
    func sleep(from: CGFloat, to: CGFloat, over duration: Double) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        awake = false
        figure.removeAllAnimations()
        for part in [shut, mouth] { part.removeAllAnimations() }
        shut.opacity = 1
        open.opacity = 0
        mouth.path = scaled(Self.sleepySmile)
        mouth.lineWidth = 3 * bounds.width / 64
        figure.transform = CATransform3DMakeScale(to, to, 1)
        CATransaction.commit()
        guard duration > 0, from != to else { return }
        let grow = CABasicAnimation(keyPath: "transform")
        grow.fromValue = CATransform3DMakeScale(from, from, 1)
        grow.toValue = CATransform3DMakeScale(to, to, 1)
        grow.duration = duration
        grow.timingFunction = CAMediaTimingFunction(controlPoints: 0.3, 0.7, 0.2, 1)
        figure.add(grow, forKey: "grow")
        let face = CABasicAnimation(keyPath: "opacity")
        face.fromValue = 0
        face.toValue = 1
        face.duration = duration
        for part in [shut, mouth] { part.add(face, forKey: "face") }
    }

    /// Breathing as Buddy does (index.css buddyBreathe), or keeping still.
    func breathe(_ on: Bool) {
        breath.removeAnimation(forKey: "breathe")
        guard on else { return }
        let height = Self.box.height
        let breathe = CAKeyframeAnimation(keyPath: "transform")
        breathe.values = [CATransform3DIdentity, CATransform3DScale(CATransform3DMakeTranslation(0, -0.02 * height, 0), 1.012, 1.03, 1), CATransform3DIdentity]
        breathe.keyTimes = [0, 0.5, 1]
        breathe.timingFunctions = [CAMediaTimingFunction(name: .easeInEaseOut), CAMediaTimingFunction(name: .easeInEaseOut)]
        breathe.duration = 4.2
        breathe.repeatCount = .infinity
        // Kept while Nib is away, so it's breathing still when it's back.
        breathe.isRemovedOnCompletion = false
        breath.add(breathe, forKey: "breathe")
    }

    /// Eyes open, Buddy's smile, and a hop (index.css buddyPerk), `m` being Motion's share of it.
    func wake(_ m: Double) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        awake = true
        shut.opacity = 0
        open.opacity = 1
        mouth.path = scaled(Self.smile)
        mouth.lineWidth = 3.2 * bounds.width / 64
        CATransaction.commit()
        breath.removeAnimation(forKey: "breathe")
        guard m > 0 else { return }
        let height = Self.box.height
        let perk = CAKeyframeAnimation(keyPath: "transform")
        perk.values = [
            CATransform3DIdentity,
            CATransform3DScale(CATransform3DMakeTranslation(0, -0.12 * height, 0), 1.06, 1.1, 1),
            CATransform3DScale(CATransform3DMakeTranslation(0, 0.02 * height, 0), 1.05, 0.95, 1),
            CATransform3DIdentity,
        ]
        perk.keyTimes = [0, 0.35, 0.65, 1]
        perk.duration = 0.72 * m
        perk.timingFunction = CAMediaTimingFunction(controlPoints: 0.34, 1.56, 0.64, 1)
        breath.add(perk, forKey: "perk")
    }

    /// The plain nib rises a little as the cover goes.
    func lift(_ m: Double) {
        guard m > 0 else { return }
        let lift = CABasicAnimation(keyPath: "transform")
        lift.fromValue = figure.transform
        lift.toValue = CATransform3DTranslate(figure.transform, 0, -10, 0)
        lift.duration = 0.5 * m
        lift.timingFunction = CAMediaTimingFunction(controlPoints: 0.3, 0.7, 0.2, 1)
        lift.fillMode = .forwards
        lift.isRemovedOnCompletion = false
        figure.add(lift, forKey: "lift")
    }
}

/// Three z's in Inkwell's hand, rising one after another from just off its
/// head and fading as they go; with no motion, the three still, along the way
/// they'd have gone.
private final class SleepView: UIView {
    private let zs: [UILabel] = [14, 17, 20].map { size in
        let z = UILabel()
        z.text = "z"
        z.font = CoverController.hand(size)
        z.sizeToFit()
        return z
    }

    var ink: UIColor = .label {
        didSet { for z in zs { z.textColor = ink } }
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        for z in zs { addSubview(z) }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        for z in zs { z.center = CGPoint(x: bounds.midX, y: bounds.midY) }
    }

    func drift(_ moving: Bool) {
        for (n, z) in zs.enumerated() {
            z.layer.removeAllAnimations()
            guard moving else {
                z.layer.opacity = 0.45
                z.layer.transform = CATransform3DMakeTranslation(6 * CGFloat(n), -11 * CGFloat(n), 0)
                continue
            }
            z.layer.opacity = 0
            z.layer.transform = CATransform3DIdentity
            let fade = CAKeyframeAnimation(keyPath: "opacity")
            fade.values = [0, 0.55, 0]
            fade.keyTimes = [0, 0.15, 1]
            let rise = CABasicAnimation(keyPath: "transform")
            rise.fromValue = CATransform3DIdentity
            rise.toValue = CATransform3DMakeTranslation(12, -22, 0)
            let drift = CAAnimationGroup()
            drift.animations = [fade, rise]
            drift.duration = 3.6
            drift.timingFunction = CAMediaTimingFunction(name: .easeOut)
            drift.repeatCount = .infinity
            drift.beginTime = CACurrentMediaTime() + 1.2 * Double(n)
            drift.fillMode = .backwards
            drift.isRemovedOnCompletion = false
            z.layer.add(drift, forKey: "drift")
        }
    }
}

/// The page's side of the lock: read the setting, and change it.
@objc(NibLockPlugin)
public class NibLockPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NibLockPlugin"
    public let jsName = "NibLock"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "vault", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "privacy", returnType: CAPPluginReturnPromise)
    ]

    private func describe(_ status: NibLock.Status) -> [String: Any] {
        let device: String
        #if targetEnvironment(macCatalyst)
        device = "Mac"
        #else
        device = UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone"
        #endif
        return ["enabled": status.enabled, "after": status.after, "available": status.available, "biometry": status.biometry, "device": device, "locked": status.locked, "privacy": NibLock.shared.privacy]
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(self.describe(NibLock.shared.status())) }
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let enabled = call.getBool("enabled") else { return call.reject("Expected enabled.") }
        let after = call.getInt("after") ?? NibLock.shared.after
        DispatchQueue.main.async {
            NibLock.shared.set(enabled: enabled, after: after) { ok in
                if ok { call.resolve(self.describe(NibLock.shared.status())) }
                else { call.reject("Cancelled.") }
            }
        }
    }

    /// Privacy mode on or off. Nothing is asked: it's a cover, not a lock.
    @objc func privacy(_ call: CAPPluginCall) {
        guard let on = call.getBool("on") else { return call.reject("Expected on.") }
        DispatchQueue.main.async {
            NibLock.shared.privacy = on
            call.resolve(self.describe(NibLock.shared.status()))
        }
    }

    @objc func vault(_ call: CAPPluginCall) {
        let open = call.getBool("open") ?? false
        DispatchQueue.main.async {
            NibLock.shared.vaultOpen = open
            call.resolve()
        }
    }
}
