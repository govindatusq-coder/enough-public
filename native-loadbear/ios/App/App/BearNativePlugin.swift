import UIKit
import Capacitor
import CoreLocation
import UserNotifications

/// The Load Bear screen: Capacitor's web view, plus Load Bear's own native features registered with it.
class BearViewController: CAPBridgeViewController {
    static weak var current: BearViewController?

    override func capacitorDidLoad() {
        BearViewController.current = self
        bridge?.registerPluginInstance(BearNativePlugin())
        // Taps on Load Bear's own notifications (location reminders, leave-by reminders, "Saved to Load Bear").
        bridge?.notificationRouter.localNotificationHandler = NotificationTaps.shared
        // And taps on the ones Load Bear's server sends (same buttons, same pages).
        bridge?.notificationRouter.pushNotificationHandler = NotificationTaps.shared
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if let path = NotificationTaps.shared.pendingPath { NotificationTaps.shared.pendingPath = nil; open(path: path) }
    }

    /// Opens a Load Bear page (a path like /bear/brain?open=woolies) on the live site.
    func open(path: String) {
        guard path.hasPrefix("/bear"), let url = URL(string: BearGroup.server + path) else { return }
        if let web = webView { web.load(URLRequest(url: url)) } else { NotificationTaps.shared.pendingPath = path }
    }
}

/// Where a notification tap goes. A tap only opens a page: it never ticks anything off.
final class NotificationTaps: NSObject, NotificationHandlerProtocol {
    static let shared = NotificationTaps()
    var pendingPath: String?

    func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    func didReceive(response: UNNotificationResponse) {
        let info = response.notification.request.content.userInfo
        let path = info["path"] as? String
        switch response.actionIdentifier {
        case PlaceMonitor.notThisVisit, PlaceMonitor.turnOff:
            PlaceMonitor.shared.handle(action: response.actionIdentifier, userInfo: info)
        case PlaceMonitor.snoozeHour, PlaceMonitor.snoozeTomorrow:
            PlaceMonitor.shared.snooze(action: response.actionIdentifier, content: response.notification.request.content)
        case PlaceMonitor.moveDue:
            // Opens the task with the due-date picker showing.
            let p = (path ?? "/bear/brain").replacingOccurrences(of: "remind=1", with: "remind=due")
            DispatchQueue.main.async {
                if let vc = BearViewController.current { vc.open(path: p) } else { self.pendingPath = p }
            }
        case PlaceMonitor.markDone:
            guard let taskId = info["taskId"] as? String, !taskId.isEmpty else { return }
            let p = "/bear/brain/\(taskId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? taskId)?done=1"
            DispatchQueue.main.async {
                if let vc = BearViewController.current { vc.open(path: p) } else { self.pendingPath = p }
            }
        case UNNotificationDismissActionIdentifier:
            break
        default:
            guard let p = path else { return }
            DispatchQueue.main.async {
                if let vc = BearViewController.current { vc.open(path: p) } else { self.pendingPath = p }
            }
        }
    }
}

/// What the web app can ask of the iPhone app: `window.Capacitor.nativePromise('LoadBear', method, options)`.
@objc(BearNativePlugin)
public class BearNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BearNativePlugin"
    public let jsName = "LoadBear"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickPlace", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "enablePlaceReminders", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "currentLocation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drainEvents", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "captureDone", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "enableNotifications", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "redeliver", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pushToken", returnType: CAPPluginReturnPromise),
    ]

    @objc func info(_ call: CAPPluginCall) {
        PlaceMonitor.shared.info { call.resolve($0) }
    }

    /// The latest digest of her places and lists from the server: saved for the share sheet and for arrivals, then the watched
    /// regions, shown prompts and leave-by reminders are reconciled against it.
    @objc func sync(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { return call.reject("Nothing to sync") }
        if let server = call.getString("server"), server.hasPrefix("https://") { BearGroup.write("server.txt", server) }
        BearGroup.write("sync.json", json)
        DispatchQueue.main.async {
            PlaceMonitor.shared.apply()
            call.resolve(["watching": PlaceMonitor.shared.watchingCount])
        }
    }

    @objc func pickPlace(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else { return call.reject("Not ready") }
            var near: CLLocationCoordinate2D?
            if let lat = call.getDouble("lat"), let lng = call.getDouble("lng") { near = CLLocationCoordinate2D(latitude: lat, longitude: lng) }
            let picker = PlacePickerController(near: near) { result in
                if let r = result { call.resolve(r) } else { call.resolve(["cancelled": true]) }
            }
            presenter.present(UINavigationController(rootViewController: picker), animated: true)
        }
    }

    @objc func enablePlaceReminders(_ call: CAPPluginCall) {
        DispatchQueue.main.async { PlaceMonitor.shared.enable { call.resolve($0) } }
    }

    /// Turning on a deadline reminder: iOS asks once for notifications (no location needed).
    @objc func enableNotifications(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
            PushToken.registerIfAllowed()
            PlaceMonitor.shared.info { call.resolve($0) }
        }
    }

    /// This phone's address for notifications from Load Bear's server, if iOS has given one (null until notifications are allowed).
    @objc func pushToken(_ call: CAPPluginCall) {
        PushToken.registerIfAllowed()
        call.resolve(PushToken.info)
    }

    @objc func currentLocation(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            PlaceMonitor.shared.oneLocation { loc in
                guard let l = loc else { return call.reject("Location isn't available", "unavailable") }
                call.resolve(["lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "accuracyM": l.horizontalAccuracy])
            }
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }

    /// What she tapped on notifications since the app last asked ("Turn off for this place"), for the web app to save.
    @objc func drainEvents(_ call: CAPPluginCall) {
        call.resolve(["events": PlaceMonitor.shared.drainOutbox()])
    }

    /// The confirmation page is waiting for a share: offer what's on the phone again now (a reload may have cut the last one off).
    @objc func redeliver(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            ShareInbox.redeliver(from: self.bridge?.viewController?.view.window)
            call.resolve()
        }
    }

    /// The web app saved a shared capture (by its id): the phone's copy can go.
    @objc func captureDone(_ call: CAPPluginCall) {
        if let id = call.getString("id") { SharedInbox.remove(id); ShareInbox.forget(id) }
        call.resolve()
    }
}
