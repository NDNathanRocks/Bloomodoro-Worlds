import ActivityKit
import Capacitor
import Foundation
import os

/// Lets the web part of the app show the current round as a Live Activity.
@objc(BloomLivePlugin)
public class BloomLivePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BloomLivePlugin"
    public let jsName = "BloomLive"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise)
    ]

    private let log = Logger(subsystem: "com.bloomodoro.worlds", category: "live")
    /// Calls run one after another, so two quick updates never start two activities.
    private var queue: Task<Void, Never>?

    @objc func show(_ call: CAPPluginCall) {
        guard let roomId = call.getString("roomId"),
              let phase = BloomActivityAttributes.ContentState.Phase(rawValue: call.getString("phase") ?? ""),
              let left = call.getDouble("left"), let length = call.getDouble("length"),
              left.isFinite, length.isFinite, left >= 0, length > 0, length <= 8 * 3600, left <= length else {
            call.reject("The round details are incomplete.")
            return
        }
        // Times are sent as "seconds from now", so a phone with a wrong clock still counts right.
        let ends = Date().addingTimeInterval(left)
        let state = BloomActivityAttributes.ContentState(
            phase: phase,
            startsAt: ends.addingTimeInterval(-length),
            endsAt: ends,
            pausedLeft: call.getBool("paused") == true ? left : nil,
            worldName: String((call.getString("worldName") ?? "Bloomodoro").prefix(40)),
            theme: call.getString("theme") ?? "meadow",
            people: max(1, call.getInt("people") ?? 1),
            style: .init(rawValue: call.getString("style") ?? "") ?? .garden,
            stage: min(11, max(0, call.getInt("stage") ?? 0))
        )
        enqueue { [log] in
            // While paused there is no end to wait for, so it never goes stale.
            let content = ActivityContent(state: state, staleDate: state.pausedLeft == nil ? ends : nil)
            var current: Activity<BloomActivityAttributes>?
            for activity in Activity<BloomActivityAttributes>.activities {
                let alive = activity.activityState == .active || activity.activityState == .stale
                if current == nil, alive, activity.attributes.roomId == roomId {
                    current = activity
                } else {
                    await activity.end(nil, dismissalPolicy: .immediate)
                }
            }
            if let current {
                await current.update(content)
                log.notice("Live Activity updated")
                call.resolve(["shown": true])
                return
            }
            guard ActivityAuthorizationInfo().areActivitiesEnabled else {
                call.resolve(["shown": false])
                return
            }
            do {
                _ = try Activity.request(attributes: BloomActivityAttributes(roomId: roomId), content: content, pushType: nil)
                log.notice("Live Activity started")
                call.resolve(["shown": true])
            } catch {
                log.error("Live Activity failed: \(error.localizedDescription, privacy: .public)")
                call.reject("The Live Activity could not start.", nil, error)
            }
        }
    }

    @objc func end(_ call: CAPPluginCall) {
        enqueue {
            for activity in Activity<BloomActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            call.resolve()
        }
    }

    private func enqueue(_ work: @escaping () async -> Void) {
        DispatchQueue.main.async {
            let previous = self.queue
            self.queue = Task {
                await previous?.value
                await work()
            }
        }
    }
}
