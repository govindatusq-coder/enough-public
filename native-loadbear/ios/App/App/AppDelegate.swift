import UIKit
import Capacitor
import UserNotifications

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Location reminders at her places: ready before anything else, because iOS may have relaunched the app in the
        // background just to report a place being entered or left.
        PlaceMonitor.shared.start()
        // Notifications sent from Load Bear's server: ask iOS for this phone's address whenever notifications are allowed.
        PushToken.registerIfAllowed()
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushToken.save(deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // No address this time (no network, or no push entitlement in this build): local notifications carry on as before.
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // She may have allowed notifications in Settings since: pick up the address then.
        PushToken.registerIfAllowed()
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

/// This phone's address for notifications from Load Bear's server (an Apple device token), handed to the web app to save.
enum PushToken {
    private static let key = "bear.apnsToken"

    static func registerIfAllowed() {
        UNUserNotificationCenter.current().getNotificationSettings { s in
            guard [.authorized, .provisional, .ephemeral].contains(s.authorizationStatus) else { return }
            DispatchQueue.main.async { UIApplication.shared.registerForRemoteNotifications() }
        }
    }

    static func save(_ token: Data) {
        UserDefaults.standard.set(token.map { String(format: "%02x", $0) }.joined(), forKey: key)
    }

    /// TestFlight and App Store builds use Apple's production service; builds run from Xcode use the sandbox.
    static var info: [String: Any] {
        #if DEBUG
        let env = "sandbox"
        #else
        let env = "production"
        #endif
        let team = (Bundle.main.object(forInfoDictionaryKey: "BearTeamID") as? String) ?? ""
        return ["token": UserDefaults.standard.string(forKey: key) ?? NSNull(), "env": env,
                "team": team.range(of: "^[A-Z0-9]{10}$", options: .regularExpression) != nil ? team : NSNull()]
    }
}
