import UIKit
import CoreLocation
import UserNotifications

/// Location reminders at her places ("Remind me at my shops").
///
/// How it works (iOS 15 and later, the app's deployment target):
/// - Core Location region monitoring (`startMonitoring(for:)` with `CLCircularRegion`). iOS watches the regions itself and wakes or
///   relaunches the app when one is entered or left, so this needs "Always" location and precise location (Apple: with
///   approximate location an app can't use region monitoring). At most 20 regions per app: `regions` in bear-core.js picks the
///   actionable and nearest places, plus one wide "you've moved" region so the choice is refreshed as she travels.
/// - On an arrival the app does NOT trust the boundary blindly: Load Bear's visit rules (bear-core.js, the same code the server is
///   tested with) decide whether this is a new visit, whether there is anything actionable there, whether it's quiet hours or
///   inside the cooldown, and group everything at that place into one notification.
/// - Visit history and "Not this visit" stay on the phone (App Group file `native/visits.json`); only "Turn off for this place"
///   goes back to Load Bear (through the web app, next time it is open).
/// - Revoked permission, approximate location or Location Services off: monitoring stops; the lists work exactly as before.
final class PlaceMonitor: NSObject, CLLocationManagerDelegate {
    static let shared = PlaceMonitor()
    static let notThisVisit = "BEAR_NOT_THIS_VISIT"
    static let turnOff = "BEAR_TURN_OFF_PLACE"
    static let visitCategory = "BEAR_VISIT"
    static let refreshRegion = "bear-refresh"
    private static let stateFile = "visits.json"
    private static let askedAlwaysKey = "bear.askedAlwaysLocation"

    private let manager = CLLocationManager()
    private var authWaiters: [() -> Void] = []
    private var locationWaiters: [(CLLocation?) -> Void] = []
    private(set) var watchingCount = 0
    private var started = false

    /// At launch, including when iOS relaunches the app in the background for a region event.
    func start() {
        guard !started else { return }
        started = true
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
        let notThis = UNNotificationAction(identifier: Self.notThisVisit, title: "Not this visit", options: [])
        let off = UNNotificationAction(identifier: Self.turnOff, title: "Turn off for this place", options: [.destructive])
        UNUserNotificationCenter.current().setNotificationCategories([
            UNNotificationCategory(identifier: Self.visitCategory, actions: [notThis, off], intentIdentifiers: [], options: []),
        ])
        NotificationCenter.default.addObserver(self, selector: #selector(becameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        refreshRegions()
    }

    private var canMonitor: Bool {
        manager.authorizationStatus == .authorizedAlways && manager.accuracyAuthorization == .fullAccuracy
            && CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self)
    }

    // MARK: - Permission

    func info(_ done: @escaping ([String: Any]) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let notifications: String
            switch settings.authorizationStatus {
            case .authorized: notifications = "authorized"
            case .denied: notifications = "denied"
            case .provisional: notifications = "provisional"
            case .ephemeral: notifications = "ephemeral"
            default: notifications = "not_determined"
            }
            // Apple asks for this one off the main thread.
            let servicesOn = CLLocationManager.locationServicesEnabled()
            DispatchQueue.main.async { done(["native": true, "location": self.locationInfo(servicesOn: servicesOn), "notifications": notifications]) }
        }
    }

    private func locationInfo(servicesOn: Bool) -> [String: Any] {
        let status: String
        switch manager.authorizationStatus {
        case .notDetermined: status = "not_determined"
        case .denied: status = "denied"
        case .restricted: status = "restricted"
        case .authorizedWhenInUse: status = "when_in_use"
        case .authorizedAlways: status = "always"
        @unknown default: status = "not_determined"
        }
        return ["status": status, "precise": manager.accuracyAuthorization == .fullAccuracy, "servicesEnabled": servicesOn,
                "monitoringAvailable": CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self), "watching": watchingCount]
    }

    /// Asked only when she turns a place reminder on: notifications, then location while using the app, then Always (iOS shows
    /// each once; after that only Settings can change it).
    func enable(_ done: @escaping ([String: Any]) -> Void) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
            DispatchQueue.main.async { self.askLocation { self.refreshRegions(); self.info(done) } }
        }
    }

    private func askLocation(_ then: @escaping () -> Void) {
        switch manager.authorizationStatus {
        case .notDetermined:
            authWaiters.append { [weak self] in
                if self?.manager.authorizationStatus == .authorizedWhenInUse { self?.askLocation(then) } else { then() }
            }
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse:
            if UserDefaults.standard.bool(forKey: Self.askedAlwaysKey) { then(); return }
            UserDefaults.standard.set(true, forKey: Self.askedAlwaysKey)
            authWaiters.append(then)
            manager.requestAlwaysAuthorization()
        default:
            then()
        }
    }

    // If she keeps "While Using", iOS may not report a change; coming back to the app after the prompt settles it.
    @objc private func becameActive() {
        if !authWaiters.isEmpty {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { self.fireAuthWaiters() }
        }
        refreshRegions()
    }

    private func fireAuthWaiters() {
        let waiting = authWaiters
        authWaiters = []
        waiting.forEach { $0() }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        fireAuthWaiters()
        // Revoked, downgraded to approximate, or turned back on: watch or stop accordingly. Saved places are never touched.
        refreshRegions()
    }

    // MARK: - "What can I do here?": one position, for that answer only

    func oneLocation(_ done: @escaping (CLLocation?) -> Void) {
        switch manager.authorizationStatus {
        case .notDetermined:
            authWaiters.append { [weak self] in
                guard let self = self else { return done(nil) }
                let ok = self.manager.authorizationStatus == .authorizedWhenInUse || self.manager.authorizationStatus == .authorizedAlways
                if ok { self.oneLocation(done) } else { done(nil) }
            }
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse, .authorizedAlways:
            locationWaiters.append(done)
            manager.requestLocation()
            DispatchQueue.main.asyncAfter(deadline: .now() + 10) { self.fireLocation(self.manager.location) }
        default:
            done(nil)
        }
    }

    private func fireLocation(_ l: CLLocation?) {
        let waiting = locationWaiters
        locationWaiters = []
        waiting.forEach { $0(l) }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) { fireLocation(locations.last) }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { fireLocation(nil) }

    // MARK: - Keeping the phone in step with Load Bear

    /// After every sync: cancel prompts that no longer stand (list ticked off, place turned off), reschedule leave-by reminders,
    /// and choose which places to watch.
    func apply() {
        guard let digest = BearSync.digestJSON() else { return }
        let center = UNUserNotificationCenter.current()
        if let r = BearCoreJS.shared.json("reconcile", [BearGroup.read(Self.stateFile) ?? "", digest, BearGroup.isoNow()]) {
            saveState(r["state"])
            let cancel = (r["cancel"] as? [String]) ?? []
            if !cancel.isEmpty {
                center.removeDeliveredNotifications(withIdentifiers: cancel)
                center.removePendingNotificationRequests(withIdentifiers: cancel)
            }
            scheduleTimed((r["timed"] as? [[String: Any]]) ?? [])
        }
        refreshRegions()
    }

    private func scheduleTimed(_ timed: [[String: Any]]) {
        let center = UNUserNotificationCenter.current()
        let wanted = Set(timed.compactMap { $0["id"] as? String })
        center.getPendingNotificationRequests { pending in
            let stale = pending.map { $0.identifier }.filter { $0.hasPrefix("leave-") && !wanted.contains($0) }
            center.removePendingNotificationRequests(withIdentifiers: stale)
        }
        let parse = ISO8601DateFormatter()
        parse.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        for t in timed {
            guard let id = t["id"] as? String, let at = (t["at"] as? String).flatMap({ parse.date(from: $0) }), at > Date() else { continue }
            let content = UNMutableNotificationContent()
            content.title = t["title"] as? String ?? "Load Bear"
            content.body = t["body"] as? String ?? ""
            content.userInfo = ["path": t["url"] as? String ?? "/bear/brain", "kind": "leave"]
            content.interruptionLevel = .active
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: at)
            center.add(UNNotificationRequest(identifier: id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)))
        }
    }

    func refreshRegions() {
        let current = manager.monitoredRegions
        guard canMonitor, let digest = BearSync.digestJSON() else {
            for r in current { manager.stopMonitoring(for: r) }
            watchingCount = 0
            return
        }
        var here = ""
        if let l = manager.location, l.timestamp.timeIntervalSinceNow > -6 * 3600 {
            here = "{\"lat\":\(l.coordinate.latitude),\"lng\":\(l.coordinate.longitude)}"
        }
        let offHere = Set((stateDict()?["offLocal"] as? [String]) ?? [])
        let wanted = BearCoreJS.shared.jsonArray("regions", [digest, here]).filter { !offHere.contains(($0["id"] as? String) ?? "") }
        let ids = Set(wanted.compactMap { $0["id"] as? String })
        for r in current where !ids.contains(r.identifier) { manager.stopMonitoring(for: r) }
        let maxRadius = manager.maximumRegionMonitoringDistance
        for w in wanted {
            guard let id = w["id"] as? String, let lat = w["lat"] as? Double, let lng = w["lng"] as? Double, var radius = w["radiusM"] as? Double else { continue }
            if maxRadius > 0 { radius = min(radius, maxRadius) }
            let center = CLLocationCoordinate2D(latitude: lat, longitude: lng)
            if let existing = current.first(where: { $0.identifier == id }) as? CLCircularRegion,
               abs(existing.radius - radius) < 1, abs(existing.center.latitude - lat) < 0.00001, abs(existing.center.longitude - lng) < 0.00001 { continue }
            let region = CLCircularRegion(center: center, radius: radius, identifier: id)
            region.notifyOnEntry = true
            region.notifyOnExit = true
            manager.startMonitoring(for: region)
        }
        watchingCount = wanted.count
    }

    // MARK: - Arrivals and departures

    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) { boundary(region.identifier, entering: true) }
    func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) { boundary(region.identifier, entering: false) }
    func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
        NSLog("Load Bear: watching %@ failed: %@", region?.identifier ?? "?", error.localizedDescription)
    }

    private func boundary(_ id: String, entering: Bool) {
        // The work below is quick and synchronous; this keeps iOS from suspending the app half-way through writing it down.
        let task = UIApplication.shared.beginBackgroundTask(withName: "bear-visit", expirationHandler: nil)
        defer { if task != .invalid { UIApplication.shared.endBackgroundTask(task) } }
        if id == Self.refreshRegion { refreshRegions(); return }
        guard let digest = BearSync.digestJSON() else { return }
        let state = BearGroup.read(Self.stateFile) ?? ""
        let now = BearGroup.isoNow()
        if entering {
            guard let r = BearCoreJS.shared.json("enter", [state, digest, id, now, ""]) else { return }
            saveState(r["state"])
            if let notice = r["notice"] as? [String: Any] { post(notice) }
        } else if let s = BearCoreJS.shared.call("exit", [state, id, now]) {
            BearGroup.write(Self.stateFile, s)
        }
    }

    /// One notification for the visit. It asks ("Near Woolies?"): a boundary crossing doesn't mean she went in.
    private func post(_ n: [String: Any]) {
        guard let id = n["id"] as? String else { return }
        let content = UNMutableNotificationContent()
        content.title = n["title"] as? String ?? "Near one of your places?"
        content.body = n["body"] as? String ?? ""
        content.categoryIdentifier = Self.visitCategory
        content.threadIdentifier = n["placeId"] as? String ?? "places"
        content.userInfo = ["path": n["url"] as? String ?? "/bear/brain", "placeId": n["placeId"] as? String ?? "", "visitId": n["visitId"] as? String ?? "", "kind": "visit"]
        content.interruptionLevel = (n["level"] as? String) == "active" ? .active : .passive
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
    }

    /// "Not this visit" / "Turn off for this place", tapped on the notification (the app may not even be open).
    func handle(action: String, userInfo: [AnyHashable: Any]) {
        guard let placeId = userInfo["placeId"] as? String, let visitId = userInfo["visitId"] as? String else { return }
        let kind = action == Self.turnOff ? "turn_off" : "not_this_visit"
        let a: [String: Any] = ["action": kind, "placeId": placeId, "visitId": visitId, "at": BearGroup.isoNow()]
        guard let data = try? JSONSerialization.data(withJSONObject: a), let json = String(data: data, encoding: .utf8),
              let s = BearCoreJS.shared.call("action", [BearGroup.read(Self.stateFile) ?? "", json]) else { return }
        BearGroup.write(Self.stateFile, s)
        if kind == "turn_off" { DispatchQueue.main.async { self.refreshRegions() } }
    }

    /// Taps waiting to be saved to Load Bear (handed to the web app, then cleared here).
    func drainOutbox() -> [[String: Any]] {
        guard var s = stateDict() else { return [] }
        let out = (s["outbox"] as? [[String: Any]]) ?? []
        s["outbox"] = []
        saveState(s)
        return out
    }

    private func stateDict() -> [String: Any]? {
        guard let t = BearGroup.read(Self.stateFile), let d = t.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    private func saveState(_ state: Any?) {
        guard let s = state, let d = try? JSONSerialization.data(withJSONObject: s), let t = String(data: d, encoding: .utf8) else { return }
        BearGroup.write(Self.stateFile, t)
    }
}
