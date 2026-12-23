import Foundation
import Capacitor
import CoreMotion
import UIKit

/// How the iPhone or iPad is held and moved, for the ribbon on a new note (src/lib/deviceMotion.ts) to lie on the page and
/// slide as cloth does: which way is down across the screen, and the device's own movement, 30 times a second while the
/// ribbon is out and never otherwise. These sensors ask no permission, and nothing of them is kept. A Mac has none.
/// Given to the page no finer than the cloth needs, in steps of a fiftieth of a g, and never while Nib is in the
/// background: any script on the page has what's given, and finer readings, as often, say more of the device and its
/// holder than a ribbon needs (the break test of 14 December, L5; as WebKit's own was refused, the audit of 2026-11-29).
@objc(NibMotionPlugin)
public class NibMotionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NibMotionPlugin"
    public let jsName = "NibMotion"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]
    private let sensors = CMMotionManager()
    /// Started by the page and not yet stopped: begun again as Nib comes back from the background.
    private var wanted = false
    /// What the page was last given. The same again isn't sent: a device lying still gave the page the same reading 30
    /// times a second for as long as the ribbon hung (the audit of 15 December).
    private var given: [Double] = []

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(away), name: UIApplication.didEnterBackgroundNotification, object: nil)
        // Once active, not as it's about to come forward: then it's still in the background, and `begin` would not begin.
        NotificationCenter.default.addObserver(self, selector: #selector(back), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.sensors.isDeviceMotionAvailable else { return call.resolve(["available": false]) }
            self.wanted = true
            // The one now watching has had nothing yet.
            self.given = []
            self.begin()
            call.resolve(["available": true])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.wanted = false
            self.sensors.stopDeviceMotionUpdates()
            call.resolve()
        }
    }

    private func begin() {
        guard !sensors.isDeviceMotionActive, UIApplication.shared.applicationState != .background else { return }
        sensors.deviceMotionUpdateInterval = 1.0 / 30
        sensors.startDeviceMotionUpdates(to: .main) { [weak self] motion, _ in
            guard let self, let motion else { return }
            // The page that asked has gone without stopping them (its process ended, and Nib loaded it again): the
            // sensors ran on for no one, and began again each time Nib came back (the audit of 15 December).
            guard self.hasListeners("motion") else {
                self.wanted = false
                self.sensors.stopDeviceMotionUpdates()
                return
            }
            let down = self.onScreen(motion.gravity.x, motion.gravity.y)
            let moved = self.onScreen(motion.userAcceleration.x, motion.userAcceleration.y)
            let now = [self.coarse(down.x), self.coarse(down.y), self.coarse(moved.x), self.coarse(moved.y)]
            guard now != self.given else { return }
            self.given = now
            self.notifyListeners("motion", data: ["gx": now[0], "gy": now[1], "ax": now[2], "ay": now[3]])
        }
    }

    @objc private func away() {
        DispatchQueue.main.async { self.sensors.stopDeviceMotionUpdates() }
    }

    @objc private func back() {
        DispatchQueue.main.async { if self.wanted { self.begin() } }
    }

    /// In steps of a fiftieth of a g: friction holds the cloth still for less (src/lib/ribbonCloth.ts).
    private func coarse(_ value: Double) -> Double {
        (value * 50).rounded() / 50
    }

    /// From the device's own axes, in g (x to its right edge, y to its top, as it's held upright), to the screen's as it's
    /// drawn now (x to the right, y down), however it's turned.
    private func onScreen(_ x: Double, _ y: Double) -> (x: Double, y: Double) {
        switch bridge?.viewController?.view.window?.windowScene?.interfaceOrientation {
        case .portraitUpsideDown: return (-x, y)
        // The Home button's side on the left: the top of the device is to the right.
        case .landscapeLeft: return (y, x)
        case .landscapeRight: return (-y, -x)
        default: return (x, -y)
        }
    }
}
