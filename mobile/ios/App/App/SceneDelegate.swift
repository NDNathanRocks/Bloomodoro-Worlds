import UIKit
import Capacitor

/// An invite or friend link that opened the app, kept until the pages ask for it.
enum BloomLinks {
  static let arrived = Notification.Name("BloomLinkArrived")
  static var waiting: URL?
  static func open(_ activity: NSUserActivity) {
    guard activity.activityType == NSUserActivityTypeBrowsingWeb, let url = activity.webpageURL else { return }
    waiting = url
    NotificationCenter.default.post(name: arrived, object: nil)
  }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = BloomViewController()
        window?.makeKeyAndVisible()
        connectionOptions.userActivities.forEach(BloomLinks.open)

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        BloomLinks.open(userActivity)
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
