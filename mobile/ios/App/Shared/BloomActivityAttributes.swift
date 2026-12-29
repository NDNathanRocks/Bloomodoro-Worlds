import ActivityKit
import Foundation

/// What a round looks like outside the app. Shared by the app, which starts and
/// updates it, and the widget extension, which draws it.
struct BloomActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        enum Phase: String, Codable { case focus, rest }

        var phase: Phase
        /// The phone counts between these two times by itself, with no updates needed.
        var startsAt: Date
        var endsAt: Date
        /// Seconds left while paused. Nil when the timer is running.
        var pausedLeft: TimeInterval?
        var worldName: String
        var theme: String
        /// Everyone in the round, including you.
        var people: Int
    }

    var roomId: String
}
