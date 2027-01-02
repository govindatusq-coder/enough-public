import UIKit
import Capacitor
import WebKit
import UserNotifications

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = BearViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        // Opened from the widget: go straight to the page it shows.
        for context in connectionOptions.urlContexts { openFromWidget(context.url) }

        // Lets the Share Extension tell you "Given to Bear" and lets Bear's reminders reach you. Asked once.
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
        // loadbear://open?path=/bear/... is what the widget uses: Drop Bear, or the job she tapped.
        for context in URLContexts { openFromWidget(context.url) }
        // loadbear://share is what the Share Extension uses to bring the app to the front.
        ShareInbox.deliver(from: window)
    }

    private func openFromWidget(_ url: URL) {
        guard url.scheme == "loadbear", url.host == "open",
              let path = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "path" })?.value,
              path.hasPrefix("/bear") else { return }
        (window?.rootViewController as? BearViewController)?.open(path: path)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    // Whenever Load Bear comes to the front, hand anything shared to it over to the web app.
    func sceneDidBecomeActive(_ scene: UIScene) {
        ShareInbox.deliver(from: window)
    }
}

/// Picks up what the Share Extension saved in the shared App Group "inbox" and gives it to the web app.
/// Newer shares (with a capture id) stay on the phone until the web app says Load Bear has saved them (captureDone), so an
/// app closed mid-way just offers them again next time, and Load Bear's id check stops them being saved twice. Older-format
/// items are removed as soon as the web app accepts them, as before. The hand-over is retried for up to 20 seconds while the
/// page loads.
enum ShareInbox {
    static let groupID = "group.au.loadbear.app"
    private static var busy = false
    /// Handed over and waiting for "saved": not offered again for two minutes.
    private static var inFlight: [String: Date] = [:]

    static func forget(_ id: String) { inFlight[id] = nil }

    /// The page that was taking a share was replaced (a notification tap opened another page): offer everything again now.
    /// Load Bear's id check makes a second offer harmless.
    static func redeliver(from window: UIWindow?) {
        inFlight.removeAll()
        busy = false
        deliver(from: window)
    }

    static func deliver(from window: UIWindow?, attempt: Int = 0) {
        if attempt == 0 {
            if busy { return }
            busy = true
        }
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupID)?
                .appendingPathComponent("inbox", isDirectory: true),
              let ids = try? FileManager.default.contentsOfDirectory(atPath: root.path)
        else { busy = false; return }

        // Oldest first; an item only counts once its payload.json exists; one already handed over recently waits.
        let ready = ids.sorted().filter {
            FileManager.default.fileExists(atPath: root.appendingPathComponent($0).appendingPathComponent("payload.json").path)
                && (inFlight[$0].map { Date().timeIntervalSince($0) > 120 } ?? true)
        }
        guard let id = ready.first else { busy = false; return }
        let dir = root.appendingPathComponent(id, isDirectory: true)

        guard let raw = try? Data(contentsOf: dir.appendingPathComponent("payload.json")),
              var json = try? JSONSerialization.jsonObject(with: raw) as? [String: Any]
        else { try? FileManager.default.removeItem(at: dir); busy = false; return }
        let newer = json["send"] != nil
        if newer { json["captureId"] = json["id"] }

        var files: [[String: Any]] = []
        for entry in (json["files"] as? [[String: Any]]) ?? [] {
            if let name = entry["name"] as? String, let data = try? Data(contentsOf: dir.appendingPathComponent(name)) {
                files.append(["name": name, "mime": entry["mime"] ?? "application/octet-stream", "b64": data.base64EncodedString()])
            }
        }
        json["files"] = files
        guard let body = try? JSONSerialization.data(withJSONObject: json), let literal = String(data: body, encoding: .utf8) else {
            try? FileManager.default.removeItem(at: dir); busy = false; return
        }

        let script = "(function(){try{return window.__bearShare?window.__bearShare(\(literal)):false;}catch(e){return false;}})()"
        let retry = {
            if attempt < 20 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 1) { deliver(from: window, attempt: attempt + 1) }
            } else { busy = false }
        }
        guard let web = (window?.rootViewController as? CAPBridgeViewController)?.bridge?.webView else { retry(); return }
        web.evaluateJavaScript(script) { result, _ in
            DispatchQueue.main.async {
                if (result as? Bool) == true {
                    if newer { inFlight[id] = Date() } else { try? FileManager.default.removeItem(at: dir) }
                    busy = false
                    deliver(from: window) // any further items waiting
                } else {
                    retry()
                }
            }
        }
    }
}
