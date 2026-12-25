import Capacitor
import WebKit

/// What a call from the page must pass to reach a plugin: it comes from Nib's
/// own page, in the window's own frame, and is for a plugin Nib uses.
/// Capacitor's bridge asks none of that. It takes a call from any frame, and
/// besides the plugins an app registers it always has its own for requests
/// (CapacitorHttp), cookies and where the web view loads from (WebView), and
/// will load any plugin class at all by its name. Nothing is known to get a
/// script into Nib's page; if something ever did, those would let it send
/// requests the page's content policy never sees, and point the app at a page
/// of its own for every launch after (the red-team review of 2026-11-17).
private final class BridgeGate: NSObject, WKScriptMessageHandler {
    /// Every plugin the page calls (each `registerPlugin` in src, by its
    /// `jsName` here), and Capacitor's own for the console's lines.
    private static let plugins: Set<String> = [
        "NibStore", "NibKeychain", "NibPdf", "NibSave", "NibWindow", "NibLock", "NibClipboard", "NibReminders",
        "NibInbox", "NibText", "NibPicture", "NibSpeech", "NibRecorder", "NibCloud", "NibPreview", "NibMotion", "NibBlog", "NibFolder", "Filesystem", "Share", "Console",
    ]
    private weak var bridge: WKScriptMessageHandler?
    private let page: URL

    init(to bridge: WKScriptMessageHandler, page: URL) {
        self.bridge = bridge
        self.page = page
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let from = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, from.protocol == page.scheme, from.host == page.host,
              let asked = message.body as? [String: Any] else { return }
        switch asked["type"] as? String {
        case "js.error":
            break
        case "message":
            let plugin = asked["pluginId"] as? String ?? "", method = asked["methodName"] as? String ?? ""
            guard Self.plugins.contains(plugin) else { return }
            // Files only where Nib keeps its own (PageFiles, below).
            if plugin == "Filesystem", !PageFiles.allows(method, asked["options"] as? [String: Any] ?? [:]) { return }
        default:
            // Cordova's plugins: Nib has none.
            return
        }
        bridge?.userContentController(userContentController, didReceive: message)
    }
}

/// What the web view asks of the app besides the page's calls (its UI
/// delegate): Capacitor's to answer, but for the camera and the microphone,
/// and the device's motion, which Capacitor gave to anything that asked, and
/// a window opened on an address. Nib's page never asks for any of them:
/// Attach a file's Take Photo or Video is the system's own picker, which
/// doesn't ask this, and a voice note is the app's own recorder
/// (NibRecorderPlugin). Script that ever got into the page could have
/// listened through them (the audit of 2026-11-29, M5).
/// All else, the page's alerts among it, goes on to Capacitor: WebKit asks
/// what its delegate answers as it's set, and hears what Capacitor answers.
private final class PageAsks: NSObject, WKUIDelegate {
    private weak var capacitor: WKUIDelegate?

    init(_ capacitor: WKUIDelegate) {
        self.capacitor = capacitor
    }

    override func responds(to aSelector: Selector!) -> Bool {
        super.responds(to: aSelector) || capacitor?.responds(to: aSelector) == true
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        capacitor?.responds(to: aSelector) == true ? capacitor : nil
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(.deny)
    }

    /// The device's motion and which way up it's held: nothing in Nib reads
    /// either (the audit of 2026-11-29).
    func webView(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(.deny)
    }

    /// `window.open`, which comes here and not past the check every other way
    /// of going somewhere passes (NibWindowPlugin `shouldOverrideLoad`): on to
    /// Capacitor, which hands it to the system, only an address that leaves
    /// Nib as that lets one, and only with Nib in front, its cover down.
    /// Capacitor asks that Nib be in front of a link gone to, not of a window
    /// opened: script that ever got into the page could have opened one with
    /// Nib away or behind Lock Nib (the audit of 2026-11-29). Nib's own, Rate
    /// Nib and a blog post's Open it, are each a tap.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = navigationAction.request.url, NibWindowPlugin.goesOut(url),
              webView.window?.windowScene?.activationState == .foregroundActive,
              !NibLock.shared.locked, !NibLock.shared.covering else { return nil }
        return capacitor?.webView?(webView, createWebViewWith: configuration, for: navigationAction, windowFeatures: windowFeatures)
    }
}

/// Capacitor's view controller, plus the plugins that live in this app rather
/// than in npm packages. Those have to be registered by hand.
class MainViewController: CAPBridgeViewController {
    /// Always the page this build carries. Capacitor would otherwise load one
    /// from Library/NoCloud/ionic_built_snapshots, by a name it keeps in
    /// Library/kvstore, for apps updated over the air; Nib isn't. Script that
    /// ever got into Nib's page could have written both, a copy of Nib with
    /// its own script in, and been what every launch after loaded, Keychain,
    /// Face ID and all, till the next build was installed (the audit of
    /// 25 November, M1). That name is never read now; the gate keeps the page
    /// out of those places too (PageFiles).
    override func instanceDescriptor() -> InstanceDescriptor {
        InstanceDescriptor()
    }

    private var pageAsks: PageAsks?

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(NibStorePlugin())
        bridge?.registerPluginInstance(NibKeychainPlugin())
        bridge?.registerPluginInstance(NibPdfPlugin())
        bridge?.registerPluginInstance(NibBlogPlugin())
        bridge?.registerPluginInstance(NibFolderPlugin())
        bridge?.registerPluginInstance(NibSavePlugin())
        bridge?.registerPluginInstance(NibWindowPlugin())
        bridge?.registerPluginInstance(NibLockPlugin())
        bridge?.registerPluginInstance(NibClipboardPlugin())
        bridge?.registerPluginInstance(NibRemindersPlugin())
        bridge?.registerPluginInstance(NibInboxPlugin())
        bridge?.registerPluginInstance(NibTextPlugin())
        bridge?.registerPluginInstance(NibPicturePlugin())
        bridge?.registerPluginInstance(NibSpeechPlugin())
        bridge?.registerPluginInstance(NibRecorderPlugin())
        bridge?.registerPluginInstance(NibCloudPlugin())
        bridge?.registerPluginInstance(NibPreviewPlugin())
        bridge?.registerPluginInstance(NibMotionPlugin())

        // Every call from the page to a plugin passes the gate below first. Capacitor puts its own handler on the
        // page under the name "bridge"; the gate takes that name, and hands on what it lets through. Done here,
        // before the page loads, as the scripts below are.
        if let capacitor = bridge as? CapacitorBridge, let controller = webView?.configuration.userContentController {
            controller.removeScriptMessageHandler(forName: "bridge")
            controller.add(BridgeGate(to: capacitor.webViewDelegationHandler, page: capacitor.config.serverURL), name: "bridge")
        }
        // And what the web view asks besides, past PageAsks first. Here, after Capacitor has made the web view and
        // given it its own; the web view holds its delegate weakly, so this does.
        if let capacitor = bridge as? CapacitorBridge {
            pageAsks = PageAsks(capacitor.webViewDelegationHandler)
            webView?.uiDelegate = pageAsks
        }

        // On the Mac, tell the page so before any of it runs (`macApp` in
        // src/lib/platform.ts): a Mac has a keyboard and a menu bar, so the
        // desktop rules apply there. Added here rather than in
        // webViewConfiguration(for:), because Capacitor replaces the content
        // controller after that; this runs after, and before the page loads.
        if ProcessInfo.processInfo.isMacCatalystApp {
            webView?.configuration.userContentController.addUserScript(
                WKUserScript(source: "window.nibPlatform = 'mac'", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            )
        }
        // The system's version, for a bug report whose writer chooses to add it
        // (`systemVersion` in src/lib/platform.ts). On the Mac, the macOS one.
        let system = ProcessInfo.processInfo.operatingSystemVersion
        webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: "window.nibOS = '\(system.majorVersion).\(system.minorVersion).\(system.patchVersion)'", injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        // A cold launch with Lock Nib on always locks (NibLock), so the page's
        // loading screen holds its line till the cover is down (index.html).
        if NibLock.shared.enabled {
            webView?.configuration.userContentController.addUserScript(
                WKUserScript(source: "window.nibLaunchedLocked = true", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            )
        }
    }

    /// On the Mac, no inline predictive text in the web view. Its provisional
    /// text fights the editor's own: typing came out garbled, and text deleted
    /// with ⌘A and Delete came back a moment later. The page asks the same of
    /// the editor (`writingsuggestions` in src/editor/Editor.tsx).
    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuration = super.webViewConfiguration(for: instanceConfiguration)
        if ProcessInfo.processInfo.isMacCatalystApp, #available(iOS 17.0, *) {
            configuration.allowsInlinePredictions = false
        }
        return configuration
    }

    /// On iPhone and iPad the keyboard slides over the text, as it does over
    /// any text on iOS, and the formatting bar (src/editor/FormatBar.tsx)
    /// rides up and down on it. The page hears where the keyboard is going
    /// (`nibkeyboard`) and moves the bar itself, in step: when the web view
    /// was made shorter instead, the page jumped to its new size at once, the
    /// bar arrived before the keyboard, and the window showed white between
    /// the two. For a field (search, the vault, the palette) the page still
    /// asks for the web view to end where the keyboard begins
    /// (`fitsKeyboard`, src/lib/keyboard.ts), since those lay themselves out
    /// in what can be seen.
    ///
    /// And the page itself is held still. WKWebView reaches for the line with
    /// the caret when the keyboard comes up and scrolls the whole page up by
    /// the keyboard's height to show it: the bar flew up the screen, and a
    /// drag then moved the page with the bar on it rather than the text.
    /// Nothing in Nib needs the page to scroll, since the text, the lists and
    /// every panel scroll inside it, so it never does.
    override func viewDidLoad() {
        super.viewDidLoad()
        showLaunchFrame()
        // The page loading again, which is what Capacitor does when iOS has
        // ended the web view's process behind a Nib put away for a while
        // (WebViewDelegationHandler): the same frame over it as at launch,
        // till the page has painted its own. Without, Nib came back to a
        // blank web view first. The web view says it's loading the moment
        // it's asked to; the navigation itself is only heard of once a new
        // process is up, most of the blank later.
        reloading = webView?.observe(\.isLoading) { [weak self] webView, _ in
            if webView.isLoading { self?.showLaunchFrame() }
        }
        #if targetEnvironment(macCatalyst)
        let hover = UIHoverGestureRecognizer(target: self, action: #selector(pointed(_:)))
        hover.delegate = self
        view.addGestureRecognizer(hover)
        watchWindow()
        #endif
        guard !ProcessInfo.processInfo.isMacCatalystApp else { return }
        NotificationCenter.default.addObserver(
            self, selector: #selector(keyboardWillChangeFrame(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification, object: nil
        )
        pageHeldStill = webView?.scrollView.observe(\.contentOffset) { scrollView, _ in
            if scrollView.contentOffset != .zero { scrollView.setContentOffset(.zero, animated: false) }
        }
    }

    #if targetEnvironment(macCatalyst)
    /// The page starts at the window's top edge, under the Mac's three buttons,
    /// which it makes room for itself (MacWindow, src/lib/macWindow.ts): the
    /// height of the title bar taken back off what the page is told to keep
    /// clear. Changed only when it differs, as changing it is told here again.
    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        let bar = view.window?.safeAreaInsets.top ?? 0
        if additionalSafeAreaInsets.top != -bar { additionalSafeAreaInsets.top = -bar }
        MacWindow.clear(webView)
    }

    /// The pointer over the top row, or gone from it (MacWindow `hold`). Not
    /// over the window's buttons: the green one offers to move the window.
    @objc private func pointed(_ hover: UIHoverGestureRecognizer) {
        let over = hover.state == .began || hover.state == .changed
        let at = hover.location(in: view)
        let buttons = at.x < 80 && at.y < 40
        MacWindow.hold(over && !buttons && at.y < (view.window?.safeAreaInsets.top ?? 0))
    }

    /// The window no longer in front, and so free to be moved by the Mac
    /// (MacWindow `hold`). And into full screen or out of it, as it begins:
    /// the page keeps no room for buttons that aren't there.
    private func watchWindow() {
        NotificationCenter.default.addObserver(forName: NSNotification.Name("NSWindowDidResignKeyNotification"), object: nil, queue: .main) { _ in
            MacWindow.hold(false)
        }
        NotificationCenter.default.addObserver(forName: NSNotification.Name("NSWindowDidExitFullScreenNotification"), object: nil, queue: .main) { [weak self] _ in
            MacWindow.setToolbar(true, self?.view.window?.windowScene)
        }
        for (name, on) in [("NSWindowWillEnterFullScreenNotification", true), ("NSWindowWillExitFullScreenNotification", false)] {
            NotificationCenter.default.addObserver(forName: NSNotification.Name(name), object: nil, queue: .main) { [weak self] _ in
                // Put back once it's out (below): given back on the way, the window doesn't take it.
                if on { MacWindow.setToolbar(false, self?.view.window?.windowScene) }
                self?.bridge?.triggerWindowJSEvent(eventName: "nibfullscreen", data: "{\"on\":\(on)}")
            }
        }
    }
    #endif

    /// The launch screen's own frame (LaunchScreen.storyboard), paper only,
    /// light or dark as the system is, laid over the web view till its
    /// page has painted that same frame (index.html's loading screen, which
    /// then calls `painted` through NibWindowPlugin). A web view shows white
    /// till its page paints, so the launch screen gave way to white first; on
    /// the Mac the window opened white. Gone after a few seconds regardless,
    /// so it never hides a page that failed to load.
    private var launchFrame: UIView?
    private var reloading: NSKeyValueObservation?

    private func showLaunchFrame() {
        guard let webView, launchFrame == nil else { return }
        let frame = UIView()
        frame.backgroundColor = UIColor {
            $0.userInterfaceStyle == .dark
                ? UIColor(red: 14 / 255, green: 15 / 255, blue: 17 / 255, alpha: 1)
                : UIColor(red: 250 / 255, green: 250 / 255, blue: 248 / 255, alpha: 1)
        }
        frame.translatesAutoresizingMaskIntoConstraints = false
        webView.addSubview(frame)
        NSLayoutConstraint.activate([
            frame.topAnchor.constraint(equalTo: webView.topAnchor),
            frame.bottomAnchor.constraint(equalTo: webView.bottomAnchor),
            frame.leadingAnchor.constraint(equalTo: webView.leadingAnchor),
            frame.trailingAnchor.constraint(equalTo: webView.trailingAnchor),
        ])
        launchFrame = frame
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in self?.painted() }
    }

    /// The page has painted its loading screen, the same frame, under this one.
    func painted() {
        launchFrame?.removeFromSuperview()
        launchFrame = nil
    }

    private var pageHeldStill: NSKeyValueObservation?
    /// How far a docked keyboard reaches up from the bottom of the window. A
    /// floating one on an iPad lies over the page and counts as none.
    private var keyboardHeight: CGFloat = 0
    /// Whether the web view ends at the keyboard; the page decides (NibWindowPlugin).
    var fitsKeyboard = false {
        didSet { fit() }
    }

    @objc private func keyboardWillChangeFrame(_ notification: Notification) {
        guard let container = view.superview, let screen = view.window?.screen,
              let end = (notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
        else { return }
        let keyboard = container.convert(end, from: screen.coordinateSpace)
        // One going away ends below the window.
        let docked = keyboard.maxY >= container.bounds.maxY - 1
        keyboardHeight = docked ? max(0, container.bounds.maxY - keyboard.minY) : 0
        fit()
        let height = Int(keyboardHeight.rounded()), window = Int(container.bounds.height.rounded())
        bridge?.triggerWindowJSEvent(eventName: "nibkeyboard", data: "{\"height\":\(height),\"window\":\(window)}")
    }

    private func fit() {
        guard let container = view.superview else { return }
        // Never below nothing: in a very short Stage Manager or Slide Over
        // window the keyboard can be taller than the window itself.
        let height = max(0, container.bounds.height - (fitsKeyboard ? keyboardHeight : 0))
        view.frame = CGRect(x: 0, y: 0, width: container.bounds.width, height: height)
    }

    /// A choice from the Mac menu bar (AppDelegate.buildMenu), passed to the
    /// page by the id of the command it runs.
    func menu(_ id: String) {
        guard id.allSatisfy({ $0.isLetter || $0 == "-" }) else { return }
        bridge?.triggerWindowJSEvent(eventName: "nibmenu", data: "{\"id\":\"\(id)\"}")
    }
}

#if targetEnvironment(macCatalyst)
extension MainViewController: UIGestureRecognizerDelegate {
    /// The page hears where the pointer is as well as the window (`pointed`).
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
        true
    }
}
#endif

extension CAPPlugin {
    /// Asks the writer, in an alert of the app's own, before a plugin goes to
    /// an address the page gave it (NibPicture, NibBlog). Nothing in the page
    /// can answer it, so script that ever got into the page couldn't use
    /// these to send the writer's words to a server of its own past the page's
    /// content policy (the audit of 25 November). That isn't every way out:
    /// such script could still go to a web address, which the system opens in
    /// the browser with whatever the address carries. Only the web, mail, a
    /// phone, a message and the Mac App Store are handed out, so no other
    /// app's address and no file (NibWindowPlugin `outward`, the audit of
    /// 2026-11-29). `answer` is told on the main thread: no,
    /// when Nib isn't on screen or is asking already, so a page that asks and
    /// asks again gets one question at a time.
    func askWriter(_ title: String, _ message: String, _ yes: String, answer: @escaping (Bool) -> Void) {
        DispatchQueue.main.async {
            guard var presenter = self.bridge?.viewController, presenter.view.window != nil else { return answer(false) }
            // On top of whatever is up already, as the viewer goes (NibPreviewPlugin).
            while let above = presenter.presentedViewController { presenter = above }
            guard !(presenter is UIAlertController) else { return answer(false) }
            let alert = UIAlertController(title: title, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in answer(false) })
            let go = UIAlertAction(title: yes, style: .default) { _ in answer(true) }
            alert.addAction(go)
            alert.preferredAction = go
            presenter.present(alert, animated: true)
        }
    }
}

// MARK: - Where the page's files may go

/// The Filesystem plugin's calls that the gate lets through: Nib's own files,
/// in Nib's own places, and nowhere else in the app's container. Not
/// Library/kvstore, nor the folder a launch could load a page from (see
/// `instanceDescriptor`), nor the Keychain's or WebKit's. The places, from
/// src/lib: attachments in Library/files (files.ts), exports in
/// Caches/exports and attachments being opened in Caches/opened (files.ts,
/// exportFile.ts, and NibPdfPlugin's PDFs), and the library's mirror in
/// Documents (mirror.ts). Worked out as the plugin works it out
/// (FilesystemLocationResolver): a `directory` and a path in it, or with
/// none a path or a file URL, which Nib only gives as one the plugin or
/// NibPdf handed back.
enum PageFiles {
    struct Folders {
        let documents: URL, library: URL, caches: URL

        static var app: Folders {
            let at = { (directory: FileManager.SearchPathDirectory) in FileManager.default.urls(for: directory, in: .userDomainMask)[0] }
            return Folders(documents: at(.documentDirectory), library: at(.libraryDirectory), caches: at(.cachesDirectory))
        }

        var nibs: [String] {
            [documents, library.appendingPathComponent("files"), caches.appendingPathComponent("exports"), caches.appendingPathComponent("opened")].map(PageFiles.decoded)
        }
    }

    private static let methods: Set<String> = [
        "readFile", "writeFile", "appendFile", "deleteFile", "mkdir", "rmdir", "readdir", "getUri", "stat", "rename", "copy",
        "checkPermissions", "requestPermissions",
    ]

    /// What sweepExports deletes from Caches itself (LOOSE in src/lib/exportFile.ts), by its ending.
    private static let looseExports: Set<String> = ["md", "json", "html", "docx", "pdf"]

    static func allows(_ method: String, _ options: [String: Any], in folders: Folders = .app) -> Bool {
        guard methods.contains(method) else { return false }
        if method == "checkPermissions" || method == "requestPermissions" { return true }
        let directory = options["directory"] as? String ?? ""
        if method == "rename" || method == "copy" {
            // As the plugin has it: no `toDirectory`, the same as `directory`.
            let toDirectory = (options["toDirectory"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? directory
            guard let from = place(options["from"], directory, folders), let to = place(options["to"], toDirectory, folders) else { return false }
            return nibs(from, folders) && nibs(to, folders)
        }
        guard let path = place(options["path"], directory, folders) else { return false }
        if nibs(path, folders) { return true }
        // Caches itself, only to list it and delete an export lying loose in it, as earlier versions left them (sweepExports).
        let caches = decoded(folders.caches), file = path as NSString
        if method == "readdir" { return path == caches }
        return method == "deleteFile" && file.deletingLastPathComponent == caches && looseExports.contains(file.pathExtension.lowercased())
    }

    /// Where `path` would land, as the plugin will read it, or nil for anything Nib never asks for: another
    /// `directory`, a URL that isn't a file's, or a way up out of a folder, however it's spelled.
    private static func place(_ path: Any?, _ directory: String, _ folders: Folders) -> String? {
        guard let path = path as? String else { return nil }
        let url: URL
        switch directory {
        case "":
            guard !path.isEmpty else { return nil }
            url = URL(string: path).flatMap { $0.scheme == nil ? nil : $0 } ?? URL(fileURLWithPath: path)
            guard url.isFileURL else { return nil }
        case "DOCUMENTS": url = path.isEmpty ? folders.documents : folders.documents.appendingPathComponent(path)
        case "LIBRARY": url = path.isEmpty ? folders.library : folders.library.appendingPathComponent(path)
        case "CACHE": url = path.isEmpty ? folders.caches : folders.caches.appendingPathComponent(path)
        default: return nil
        }
        let place = decoded(url)
        return place.split(separator: "/").contains("..") ? nil : place
    }

    /// A URL's path decoded, as the plugin's file library takes it (`urlPath` in IONFilesystemLib), where `%2F`
    /// is a slash: so `exports/..%2F..%2Fkvstore`, a single name to the URL, is two ways up to the file system.
    /// Without a closing slash, which a folder's URL has from FileManager and a file's from the plugin hasn't.
    static func decoded(_ url: URL) -> String {
        var path: String
        if #available(iOS 16.0, *) { path = url.path(percentEncoded: false) } else { path = url.path.removingPercentEncoding ?? url.path }
        while path.count > 1, path.hasSuffix("/") { path.removeLast() }
        return path
    }

    private static func nibs(_ path: String, _ folders: Folders) -> Bool {
        folders.nibs.contains { path == $0 || path.hasPrefix($0 + "/") }
    }
}
