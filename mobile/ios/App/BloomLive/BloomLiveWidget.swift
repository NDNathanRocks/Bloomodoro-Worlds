import ActivityKit
import SwiftUI
import WidgetKit

@main
struct BloomWidgets: WidgetBundle {
    var body: some Widget { BloomLiveWidget() }
}

/// A basic first version, to prove the pieces work. The final look comes from the
/// mockup that gets picked.
struct BloomLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: BloomActivityAttributes.self) { context in
            LockScreenView(state: context.state, done: context.isStale)
                .activityBackgroundTint(Palette.night)
                .activitySystemActionForegroundColor(Palette.petal)
        } dynamicIsland: { context in
            let state = context.state, done = context.isStale
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Bloom(open: done ? 1 : 0.55).frame(width: 44, height: 44).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Countdown(state: state, done: done).font(.title2.weight(.semibold)).frame(maxWidth: 90, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(state.title(done: done)).font(.headline).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        RoundBar(state: state, done: done)
                        Text(state.subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Bloom(open: done ? 1 : 0.55).frame(width: 22, height: 22)
            } compactTrailing: {
                Countdown(state: state, done: done).font(.caption.weight(.semibold)).frame(maxWidth: 48)
            } minimal: {
                Bloom(open: done ? 1 : 0.55).frame(width: 20, height: 20)
            }
            .keylineTint(Palette.petal)
        }
    }
}

private struct LockScreenView: View {
    let state: BloomActivityAttributes.ContentState
    let done: Bool

    var body: some View {
        HStack(spacing: 14) {
            Bloom(open: done ? 1 : 0.55).frame(width: 58, height: 58)
            VStack(alignment: .leading, spacing: 6) {
                HStack(alignment: .firstTextBaseline) {
                    Text(state.title(done: done)).font(.headline).lineLimit(1)
                    Spacer(minLength: 8)
                    Countdown(state: state, done: done).font(.title2.weight(.semibold)).frame(maxWidth: 96, alignment: .trailing)
                }
                RoundBar(state: state, done: done)
                Text(state.subtitle).font(.caption).opacity(0.75).lineLimit(1)
            }
        }
        .foregroundStyle(.white)
        .padding(16)
    }
}

/// The phone keeps this counting by itself, even with the app closed or offline.
private struct Countdown: View {
    let state: BloomActivityAttributes.ContentState
    let done: Bool

    var body: some View {
        Group {
            if done {
                Image(systemName: "checkmark").accessibilityLabel("Finished")
            } else if let left = state.pausedLeft {
                Text(Duration.seconds(left.rounded(.up)).formatted(.time(pattern: .minuteSecond)))
            } else {
                Text(timerInterval: state.startsAt...state.endsAt, countsDown: true)
            }
        }
        .monospacedDigit()
        .multilineTextAlignment(.trailing)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
}

private struct RoundBar: View {
    let state: BloomActivityAttributes.ContentState
    let done: Bool

    var body: some View {
        Group {
            if done {
                ProgressView(value: 1)
            } else if let left = state.pausedLeft {
                let length = state.endsAt.timeIntervalSince(state.startsAt)
                ProgressView(value: max(0, min(1, 1 - left / max(1, length))))
            } else {
                ProgressView(timerInterval: state.startsAt...state.endsAt, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
            }
        }
        .tint(state.phase == .focus ? Palette.petal : Palette.leaf)
        .accessibilityHidden(true)
    }
}

private extension BloomActivityAttributes.ContentState {
    func title(done: Bool) -> String {
        if done { return phase == .focus ? "Round done" : "Break over" }
        if pausedLeft != nil { return "Paused" }
        return phase == .focus ? "Focusing" : "Break"
    }

    var subtitle: String { people > 1 ? "\(worldName) · \(people) together" : worldName }
}

private enum Palette {
    static let night = Color(red: 0.17, green: 0.14, blue: 0.13)
    static let petal = Color(red: 0.96, green: 0.62, blue: 0.69)
    static let petalDeep = Color(red: 0.82, green: 0.40, blue: 0.45)
    static let honey = Color(red: 0.95, green: 0.75, blue: 0.35)
    static let leaf = Color(red: 0.55, green: 0.75, blue: 0.48)
}

/// A flower that is a closed bud at 0 and fully open at 1.
private struct Bloom: View {
    let open: Double

    var body: some View {
        GeometryReader { geo in
            let size = min(geo.size.width, geo.size.height)
            ZStack {
                ForEach(0..<8, id: \.self) { i in
                    Capsule()
                        .fill(i.isMultiple(of: 2) ? Palette.petal : Palette.petalDeep)
                        .frame(width: size * 0.26, height: size * (0.24 + 0.24 * open))
                        .offset(y: -size * (0.10 + 0.16 * open))
                        .rotationEffect(.degrees(Double(i) * 45))
                }
                Circle().fill(Palette.honey).frame(width: size * 0.28)
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .accessibilityHidden(true)
    }
}
