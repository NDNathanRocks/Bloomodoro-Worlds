import AuthenticationServices
import Capacitor
import CryptoKit
import Foundation
import os
import StoreKit
import UIKit
import UserNotifications

/// The iPhone features the web part of the app asks for: haptics, round reminders,
/// Sign in with Apple, Google sign-in and the App Store rating card.
@objc(BloomNativePlugin)
public class BloomNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BloomNativePlugin"
    public let jsName = "BloomNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "askReminders", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remind", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signInApple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signInGoogle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "review", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendingLink", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "strictWatch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "awayInfo", returnType: CAPPluginReturnPromise)
    ]

    private let log = Logger(subsystem: "com.bloomodoro.worlds", category: "native")
    /// The sign-in that is on screen, if any. Kept here so it isn't let go too early.
    private var appleCall: CAPPluginCall?
    private var appleNonce = ""
    private var googleSession: ASWebAuthenticationSession?

    /// The strict round that is running, if there is one.
    private struct Watch { let until: Date; let room: String; let url: URL?; let token: String }
    private var watch: Watch?
    private var awayTask = UIBackgroundTaskIdentifier.invalid
    private var backAt = Date.distantPast
    private var backLocked = false
    private static let lockedKey = "bloom.awayLocked"

    override public func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(wentAway), name: UIApplication.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(phoneLocked), name: UIApplication.protectedDataWillBecomeUnavailableNotification, object: nil)
        center.addObserver(self, selector: #selector(cameBack), name: UIApplication.willEnterForegroundNotification, object: nil)
        center.addObserver(self, selector: #selector(linkArrived), name: BloomLinks.arrived, object: nil)
        // If iOS closed the app while the phone was locked, the note from then is still here.
        cameBack()
    }

    // MARK: Haptics

    @objc func haptic(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? "light"
        DispatchQueue.main.async {
            switch kind {
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
            case "select": UISelectionFeedbackGenerator().selectionChanged()
            case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
            default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
            call.resolve()
        }
    }

    // MARK: Round reminders

    @objc func askReminders(_ call: CAPPluginCall) {
        #if DEBUG
        // The question would cover the screen in the automated pictures.
        if ProcessInfo.processInfo.environment["BLOOM_SELFTEST"] == "1" { call.resolve(["granted": false]); return }
        #endif
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
            call.resolve(["granted": granted])
        }
    }

    /// Replaces the waiting reminders named in `owns`, so there are never old ones left over
    /// and the round's reminders and the egg's don't wipe each other.
    @objc func remind(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        let owns = (call.getArray("owns") ?? []).compactMap { $0 as? String }
        if owns.isEmpty { center.removeAllPendingNotificationRequests() } else { center.removePendingNotificationRequests(withIdentifiers: owns) }
        let alerts = (call.getArray("alerts") ?? []).compactMap { $0 as? [String: Any] }
        for alert in alerts.prefix(4) {
            guard let id = alert["id"] as? String, let title = alert["title"] as? String,
                  let seconds = (alert["in"] as? NSNumber)?.doubleValue, seconds.isFinite, seconds >= 1, seconds < 5 * 86400 else { continue }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = alert["body"] as? String ?? ""
            content.sound = .default
            content.threadIdentifier = id == "egg" ? "egg" : "round"
            center.add(UNNotificationRequest(identifier: id, content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)))
        }
        call.resolve()
    }

    // MARK: Links that open the app

    /// The link the app was opened with, once.
    @objc func pendingLink(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["url": BloomLinks.waiting?.absoluteString ?? ""])
            BloomLinks.waiting = nil
        }
    }

    @objc private func linkArrived() { bridge?.triggerWindowJSEvent(eventName: "bloomLink") }

    // MARK: Strict rounds

    /// The web part says when a strict round starts, changes and ends.
    @objc func strictWatch(_ call: CAPPluginCall) {
        let seconds = call.getDouble("seconds") ?? 0
        let next = call.getBool("on") == true && seconds.isFinite && seconds > 0
            ? Watch(until: Date().addingTimeInterval(min(seconds, 86400)), room: call.getString("room") ?? "", url: URL(string: call.getString("url") ?? ""), token: call.getString("token") ?? "")
            : nil
        DispatchQueue.main.async {
            self.watch = next
            if next == nil { self.dropNudge() }
            call.resolve()
        }
    }

    /// Whether the app has just come back from a locked phone. Other apps count as leaving, a locked phone doesn't.
    @objc func awayInfo(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            // The pages can hear about coming back a moment before this does.
            if UserDefaults.standard.bool(forKey: Self.lockedKey), UIApplication.shared.applicationState != .background { self.cameBack() }
            call.resolve(["locked": self.backLocked && Date().timeIntervalSince(self.backAt) < 20])
        }
    }

    @objc private func wentAway() {
        UserDefaults.standard.set(false, forKey: Self.lockedKey)
        backLocked = false
        guard let round = watch, round.until.timeIntervalSinceNow > 1 else { return }
        // iOS gives about 30 seconds in the background: enough to notice the phone being locked,
        // which shows about 10 seconds after the side button is pressed.
        endAwayTask()
        awayTask = UIApplication.shared.beginBackgroundTask(withName: "strict round") { [weak self] in self?.endAwayTask() }
        guard round.until.timeIntervalSinceNow > 20 else { return }
        let content = UNMutableNotificationContent()
        content.title = "Come back to your round 🌱"
        content.body = "About 15 seconds until your plant wilts."
        content.sound = .default
        content.threadIdentifier = "round"
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "strict", content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: 15, repeats: false)))
    }

    /// Only phones with a passcode send this.
    @objc private func phoneLocked() {
        guard UIApplication.shared.applicationState == .background else { return }
        guard awayTask != .invalid else { return } // left for another app and locked later: that was leaving
        UserDefaults.standard.set(true, forKey: Self.lockedKey)
        dropNudge()
        guard let round = watch, let url = round.url, url.scheme == "https", !round.token.isEmpty,
              let body = try? JSONSerialization.data(withJSONObject: ["room": round.room]) else { endAwayTask(); return }
        var request = URLRequest(url: url, timeoutInterval: 12)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer " + round.token, forHTTPHeaderField: "Authorization")
        request.httpBody = body
        URLSession.shared.dataTask(with: request) { [weak self] _, _, _ in DispatchQueue.main.async { self?.endAwayTask() } }.resume()
    }

    @objc private func cameBack() {
        backLocked = UserDefaults.standard.bool(forKey: Self.lockedKey)
        backAt = Date()
        UserDefaults.standard.set(false, forKey: Self.lockedKey)
        dropNudge()
        endAwayTask()
    }

    private func dropNudge() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: ["strict"])
        center.removeDeliveredNotifications(withIdentifiers: ["strict"])
    }

    private func endAwayTask() {
        guard awayTask != .invalid else { return }
        UIApplication.shared.endBackgroundTask(awayTask)
        awayTask = .invalid
    }

    // MARK: Rating card

    @objc func review(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let scene = self.bridge?.viewController?.view.window?.windowScene { SKStoreReviewController.requestReview(in: scene) }
            call.resolve()
        }
    }

    // MARK: Sign in with Apple

    @objc func signInApple(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.appleCall == nil else { call.reject("Sign-in is already open.", "BUSY"); return }
            self.appleCall = call
            self.appleNonce = Self.random()
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.fullName]
            request.nonce = SHA256.hash(data: Data(self.appleNonce.utf8)).map { String(format: "%02x", $0) }.joined()
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    // MARK: Google

    /// Google's own sign-in page in a system browser sheet, as Google asks apps to do.
    /// The one-time code only works together with a secret that never leaves this phone.
    @objc func signInGoogle(_ call: CAPPluginCall) {
        guard let clientId = call.getString("clientId"), clientId.hasSuffix(".apps.googleusercontent.com") else {
            call.reject("Google sign-in is not set up.")
            return
        }
        let scheme = clientId.split(separator: ".").reversed().joined(separator: ".")
        let redirect = scheme + ":/oauth2redirect", verifier = Self.random(), state = Self.random()
        var page = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")!
        page.queryItems = [
            .init(name: "client_id", value: clientId), .init(name: "redirect_uri", value: redirect),
            .init(name: "response_type", value: "code"), .init(name: "scope", value: "openid profile"),
            .init(name: "code_challenge", value: Self.base64url(Data(SHA256.hash(data: Data(verifier.utf8))))),
            .init(name: "code_challenge_method", value: "S256"), .init(name: "state", value: state)
        ]
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: page.url!, callbackURLScheme: scheme) { [weak self] back, error in
                self?.googleSession = nil
                if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin { call.reject("Cancelled", "CANCELLED"); return }
                let items = back.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false)?.queryItems } ?? []
                guard items.first(where: { $0.name == "state" })?.value == state,
                      let code = items.first(where: { $0.name == "code" })?.value else {
                    if items.contains(where: { $0.name == "error" && $0.value == "access_denied" }) { call.reject("Cancelled", "CANCELLED") } else { call.reject("Google did not finish signing in.") }
                    return
                }
                Task {
                    do { call.resolve(["credential": try await Self.googleToken(clientId: clientId, redirect: redirect, code: code, verifier: verifier)]) } catch { call.reject("Google did not finish signing in.") }
                }
            }
            session.presentationContextProvider = self
            self.googleSession = session
            if !session.start() { self.googleSession = nil; call.reject("Google sign-in could not open.") }
        }
    }

    private static func googleToken(clientId: String, redirect: String, code: String, verifier: String) async throws -> String {
        var form = URLComponents()
        form.queryItems = [
            .init(name: "client_id", value: clientId), .init(name: "code", value: code), .init(name: "code_verifier", value: verifier),
            .init(name: "grant_type", value: "authorization_code"), .init(name: "redirect_uri", value: redirect)
        ]
        var request = URLRequest(url: URL(string: "https://oauth2.googleapis.com/token")!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        // "+" means a space in a form, so a real one has to be written out.
        request.httpBody = Data((form.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8)
        struct Reply: Decodable { let id_token: String }
        let (data, _) = try await URLSession.shared.data(for: request)
        return try JSONDecoder().decode(Reply.self, from: data).id_token
    }

    private static func random() -> String {
        base64url(SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) })
    }
    private static func base64url(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    private var window: ASPresentationAnchor { bridge?.viewController?.view.window ?? ASPresentationAnchor() }
}

extension BloomNativePlugin: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding, ASWebAuthenticationPresentationContextProviding {
    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { window }
    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        let call = appleCall
        appleCall = nil
        guard let person = authorization.credential as? ASAuthorizationAppleIDCredential,
              let token = person.identityToken.flatMap({ String(data: $0, encoding: .utf8) }) else {
            call?.reject("Apple did not finish signing in.")
            return
        }
        call?.resolve([
            "credential": token, "nonce": appleNonce, "name": person.fullName?.givenName ?? "",
            "code": person.authorizationCode.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let call = appleCall
        appleCall = nil
        if (error as? ASAuthorizationError)?.code == .canceled { call?.reject("Cancelled", "CANCELLED"); return }
        log.error("Sign in with Apple failed: \(error.localizedDescription, privacy: .public)")
        call?.reject("Apple did not finish signing in.")
    }
}
