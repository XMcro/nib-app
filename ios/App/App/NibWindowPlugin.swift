import Foundation
import Capacitor
import UIKit
import WebKit
#if targetEnvironment(macCatalyst)
import ServiceManagement
#endif

/// Gives Nib's theme to the window, light or dark, so on the Mac its buttons
/// and edge match the page instead of following macOS, and on iPhone and iPad the
/// status bar and keyboard do (see `applyTheme` in src/App.tsx). "system" hands
/// the choice back to the system. The window's style is also the web view's
/// prefers-color-scheme, which is what "system" reads.
@objc(NibWindowPlugin)
public class NibWindowPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NibWindowPlugin"
    public let jsName = "NibWindow"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setTheme", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fitKeyboard", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setIcon", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "icon", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "painted", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCover", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hideEditMenu", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "login", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setLogin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "moveWindow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "fullScreen", returnType: CAPPluginReturnPromise)
    ]

    /// The current choice, for the View → Appearance checkmark (AppDelegate).
    static var theme = "system"

    /// What the window's web view may be taken to (asked of every plugin by
    /// Capacitor, before its own rules): of the app's own address, the one
    /// page Nib is, and in a frame nothing. Left to Capacitor, any file under
    /// that address could be loaded as a page with the bridge, the app's
    /// stored files among them (`/_capacitor_file_/…`, and a file with no
    /// extension, as an attachment is kept, is read as HTML), and so could
    /// anything in a frame. Nib's page never goes anywhere and has no frames
    /// (the red-team review of 2026-11-17). A link out, to the browser or
    /// Mail, is still Capacitor's to hand to the system, if it `goesOut`.
    override public func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        if let frame = navigationAction.targetFrame, !frame.isMainFrame { return true }
        guard let url = navigationAction.request.url, let page = bridge?.config.serverURL else { return nil }
        guard url.scheme == page.scheme else { return Self.goesOut(url) ? nil : true }
        return url.host == page.host && ["", "/", "/index.html"].contains(url.path) ? nil : true
    }

    /// The addresses Nib hands the system, to open in another app: the web,
    /// mail, a phone number or a text message, as a link in a note may be
    /// (src/editor/extensions.ts) and the Terms, privacy, help and report
    /// links are; and on a Mac the App Store's own, for Rate Nib
    /// (src/lib/review.ts). Capacitor handed the system any address at all
    /// that the page went to or opened a window on: script that ever got into
    /// the page could have run a shortcut (`shortcuts://`), driven another
    /// app by its own address, or on a Mac opened an app with a `file:` link
    /// (the audit of 2026-11-29). It could still go to a web address, with the
    /// writer's words in it; that's the browser's to show, not Nib's to stop.
    static let outward: Set<String> = ["http", "https", "mailto", "tel", "sms", "macappstore"]

    static func goesOut(_ url: URL) -> Bool {
        url.scheme.map { outward.contains($0.lowercased()) } ?? false
    }

    @objc func setTheme(_ call: CAPPluginCall) {
        let theme = call.getString("theme") ?? "system"
        // A named theme (src/lib/theme NAMED) says whether it is dark.
        let named = call.getBool("dark")
        let style: UIUserInterfaceStyle = theme == "light" ? .light : theme == "dark" ? .dark
            : named.map { $0 ? .dark : .light } ?? .unspecified
        DispatchQueue.main.async {
            Self.theme = theme
            self.bridge?.viewController?.view.window?.overrideUserInterfaceStyle = style
            call.resolve()
        }
    }

    /// Customize's app icon (Nib Plus), on iPhone and iPad: one of the
    /// alternates in Assets.xcassets (the build's
    /// ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES), or none for the
    /// standard one. iOS tells the writer itself, in an alert.
    @objc func setIcon(_ call: CAPPluginCall) {
        let name = call.getString("name")
        DispatchQueue.main.async {
            guard UIApplication.shared.supportsAlternateIcons else {
                call.reject("This device keeps one icon")
                return
            }
            UIApplication.shared.setAlternateIconName(name) { error in
                if let error { call.reject(error.localizedDescription) } else { call.resolve() }
            }
        }
    }

    /// The alternate icon in use, if any.
    @objc func icon(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let name = UIApplication.shared.alternateIconName { call.resolve(["name": name]) } else { call.resolve([:]) }
        }
    }

    /// On iPhone and iPad: whether the web view ends where the keyboard begins
    /// (true while a field is being typed in) or runs on beneath it (while the
    /// text is, with the formatting bar riding on the keyboard). See
    /// MainViewController and src/lib/keyboard.ts.
    @objc func fitKeyboard(_ call: CAPPluginCall) {
        let fit = call.getBool("fit") ?? false
        DispatchQueue.main.async {
            (self.bridge?.viewController as? MainViewController)?.fitsKeyboard = fit
            call.resolve()
        }
    }

    /// Lock Nib's cover in the page's shell and ink, as #rrggbb; with Inkwell
    /// asleep on it or not, Nib Plus, and Customize's Motion (NibLock).
    @objc func setCover(_ call: CAPPluginCall) {
        guard let shell = call.getString("shell"), let ink = call.getString("ink") else { return call.reject("Expected shell and ink.") }
        let inkwell = call.getBool("inkwell")
        let plus = call.getBool("plus")
        let motion = call.getString("motion")
        DispatchQueue.main.async {
            NibLock.shared.setColors(shell: shell, ink: ink)
            NibLock.shared.setLook(inkwell: inkwell, plus: plus, motion: motion)
            call.resolve()
        }
    }

    /// Puts away the system's Cut, Copy and Paste menu, which sits by the
    /// selection, over the selection toolbar's ••• panel as it opens
    /// (src/editor/SelectionToolbar). The page can't: a selection it sets
    /// again leaves the menu up. A tap in the selection brings it back.
    @objc func hideEditMenu(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if #available(iOS 16, *) {
                var views: [UIView] = self.bridge?.webView.map { [$0] } ?? []
                while let view = views.popLast() {
                    for case let menu as UIEditMenuInteraction in view.interactions { menu.dismissMenu() }
                    views.append(contentsOf: view.subviews)
                }
            } else {
                UIMenuController.shared.hideMenu()
            }
            call.resolve()
        }
    }

    /// "Open Nib at login", on a Mac (Settings): whether macOS has Nib among
    /// its login items. `approval`: asked for, and turned off in System
    /// Settings, where it has to be allowed. Not `available` anywhere else,
    /// nor on a Mac before macOS 13.
    private var loginState: [String: Any] {
        #if targetEnvironment(macCatalyst)
        if #available(macCatalyst 16.0, *) {
            let status = SMAppService.mainApp.status
            return ["available": true, "on": status == .enabled, "approval": status == .requiresApproval]
        }
        #endif
        return ["available": false, "on": false, "approval": false]
    }

    @objc func login(_ call: CAPPluginCall) {
        call.resolve(loginState)
    }

    @objc func setLogin(_ call: CAPPluginCall) {
        guard let on = call.getBool("on") else { return call.reject("Expected on.") }
        #if targetEnvironment(macCatalyst)
        if #available(macCatalyst 16.0, *) {
            do {
                if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
            } catch {
                // Refused because it's turned off in System Settings: that isn't a failure, it's what the state says.
                if SMAppService.mainApp.status != .requiresApproval { return call.reject(error.localizedDescription) }
            }
            return call.resolve(loginState)
        }
        #endif
        call.reject("Not on this device.")
    }

    /// On the Mac, a press on an empty part of the page's top row, which is
    /// the window's top (MacWindow): once moves the window with the pointer,
    /// `twice` does what the Mac does with a title bar pressed twice.
    @objc func moveWindow(_ call: CAPPluginCall) {
        let twice = call.getBool("twice") ?? false
        DispatchQueue.main.async {
            #if targetEnvironment(macCatalyst)
            if twice { MacWindow.pressedTwice() } else { MacWindow.move() }
            #endif
            call.resolve()
        }
    }

    /// Whether the window is in full screen, where a Mac's has no buttons.
    /// Changes are told as they come (`nibfullscreen`, MainViewController).
    @objc func fullScreen(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            #if targetEnvironment(macCatalyst)
            call.resolve(["on": MacWindow.fullScreen])
            #else
            call.resolve(["on": false])
            #endif
        }
    }

    /// The page has painted its loading screen (index.html), so the launch
    /// screen's frame over it can go (MainViewController).
    @objc func painted(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            (self.bridge?.viewController as? MainViewController)?.painted()
            call.resolve()
        }
    }
}

#if targetEnvironment(macCatalyst)
/// The Mac's window with no title bar (the owner's word, 21 December): Nib's
/// own top row, the library's header or the strip over the writing, is the top
/// of the window, and macOS's three buttons stand in it at the left. The page
/// makes room for them and says when a press is one to move the window by
/// (src/lib/macWindow.ts).
///
/// The title bar is still there, and draws nothing. An empty toolbar makes it
/// the taller kind, which puts the buttons 26 points down, on the line the
/// page's own row is on; in the usual kind they sit 16 down, above it.
///
/// UIKit has no name for a Mac's window itself. It is AppKit's, reached as the
/// Save panel is (NibSavePlugin), by what AppKit makes public.
enum MacWindow {
    private static var app: NSObject? {
        NSClassFromString("NSApplication")?.value(forKey: "sharedApplication") as? NSObject
    }

    /// Nib's window: the one whose page runs under its title bar, as every Mac
    /// Catalyst window's does. A Save panel isn't one, nor is a menu.
    private static var window: NSObject? {
        let titled = 1, underTitleBar = 1 << 15
        return (app?.value(forKey: "windows") as? [NSObject])?.first {
            let style = $0.value(forKey: "styleMask") as? Int ?? 0
            return style & titled != 0 && style & underTitleBar != 0
        }
    }

    static var fullScreen: Bool {
        (window?.value(forKey: "styleMask") as? Int ?? 0) & 1 << 14 != 0
    }

    static func takeOffTitleBar(_ scene: UIWindowScene) {
        guard let bar = scene.titlebar else { return }
        bar.titleVisibility = .hidden
        bar.separatorStyle = .none
        setToolbar(true, scene)
    }

    /// The empty toolbar that sets the buttons' height, or none, as in full
    /// screen: there a toolbar stays put, a white band over the page's row.
    static func setToolbar(_ on: Bool, _ scene: UIWindowScene?) {
        scene?.titlebar?.toolbar = on ? NSToolbar(identifier: "nib") : nil
        if on { scene?.titlebar?.toolbarStyle = .unified }
    }

    /// Nothing drawn over the page's top row: not the bar's own backing, nor
    /// the blur macOS 26 lays along the top of whatever scrolls under a bar.
    static func clear(_ webView: WKWebView?) {
        window?.setValue(true, forKey: "titlebarAppearsTransparent")
        if #available(macCatalyst 26.0, *) { webView?.scrollView.topEdgeEffect.isHidden = true }
    }

    /// Whether the Mac may move the window by its title bar. Not while the
    /// pointer is over the page's top row, which lies under that bar: a drag
    /// across the words in search, or across a line of the writing scrolled up
    /// there, moved the window, and a word pressed twice made it fill the
    /// screen. Held before the press, since macOS moves a window without
    /// asking the app. Not held for good: a window that can't be moved is left
    /// out of Move & Resize in the Window menu. Nor while another window is in
    /// front, when the page hears of a press only once it's let go: a drag then
    /// is the Mac's, and brings Nib's window forward as it moves it.
    static func hold(_ over: Bool) {
        let still = over && window?.value(forKey: "isKeyWindow") as? Bool == true
        guard let window, window.value(forKey: "movable") as? Bool == still else { return }
        window.setValue(!still, forKey: "movable")
    }

    /// Whether the window is held: if it isn't, the Mac has the press already.
    private static var held: Bool {
        window?.value(forKey: "movable") as? Bool == false
    }

    /// Moves the window with the pointer, till the button is let go.
    static func move() {
        guard held, let window, let press = app?.value(forKey: "currentEvent") as? NSObject,
              let kind = press.value(forKey: "type") as? Int, kind == 1 || kind == 6 else { return } // Pressed, or dragged since: let go already, there's nothing to move with.
        let drag = NSSelectorFromString("performWindowDragWithEvent:")
        typealias Drag = @convention(c) (NSObject, Selector, NSObject) -> Void
        unsafeBitCast(window.method(for: drag), to: Drag.self)(window, drag, press)
    }

    /// As System Settings has it, under Desktop & Dock: fills the screen, or goes to the Dock, or does nothing.
    static func pressedTwice() {
        guard held, let window else { return }
        switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") {
        case "None": return
        case "Minimize": window.perform(NSSelectorFromString("performMiniaturize:"), with: nil)
        default: window.perform(NSSelectorFromString("performZoom:"), with: nil)
        }
    }
}
#endif
