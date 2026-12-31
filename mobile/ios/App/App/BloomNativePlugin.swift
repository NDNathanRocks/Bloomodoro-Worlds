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
        CAPPluginMethod(name: "review", returnType: CAPPluginReturnPromise)
    ]

    private let log = Logger(subsystem: "com.bloomodoro.worlds", category: "native")
    /// The sign-in that is on screen, if any. Kept here so it isn't let go too early.
    private var appleCall: CAPPluginCall?
    private var appleNonce = ""
    private var googleSession: ASWebAuthenticationSession?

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

    /// Replaces every waiting reminder, so there are never old ones left over.
    @objc func remind(_ call: CAPPluginCall) {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        let alerts = (call.getArray("alerts") ?? []).compactMap { $0 as? [String: Any] }
        for alert in alerts.prefix(4) {
            guard let id = alert["id"] as? String, let title = alert["title"] as? String,
                  let seconds = (alert["in"] as? NSNumber)?.doubleValue, seconds.isFinite, seconds >= 1, seconds < 86400 else { continue }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = alert["body"] as? String ?? ""
            content.sound = .default
            content.threadIdentifier = "round"
            center.add(UNNotificationRequest(identifier: id, content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)))
        }
        call.resolve()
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
