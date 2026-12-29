import ActivityKit
import SwiftUI
import WidgetKit

@main
struct BloomWidgets: WidgetBundle {
    var body: some Widget { BloomLiveWidget() }
}

/// The round on the lock screen and in the Dynamic Island, in the style picked in the app.
struct BloomLiveWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: BloomActivityAttributes.self) { context in
            LockScreenView(state: context.state, done: context.isStale)
                .activityBackgroundTint(LiveColor.night)
                .activitySystemActionForegroundColor(LiveColor.petal)
        } dynamicIsland: { context in
            let state = context.state, done = context.isStale
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    VStack(alignment: .leading, spacing: 0) {
                        if done {
                            Text(state.title(done: true)).font(.system(size: 22, weight: .bold, design: .rounded))
                        } else {
                            Countdown(state: state, done: false).font(.system(size: 34, weight: .heavy, design: .rounded))
                        }
                    }
                    .foregroundStyle(.white).padding(.leading, 8)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if state.style == .flower {
                        PetalFlower(open: state.petals(done: done)).frame(width: 52, height: 52).padding(.trailing, 6)
                    } else if state.people > 1 {
                        Label("\(state.people)", systemImage: "person.2.fill").font(.system(size: 15, weight: .bold, design: .rounded)).foregroundStyle(LiveColor.petalSoft).padding(.trailing, 8).padding(.top, 8)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    switch state.style {
                    case .garden: GardenScene(state: state, done: done).frame(height: 84).clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                    case .flower: Text(state.subtitle).font(.system(size: 14, weight: .semibold, design: .rounded)).foregroundStyle(.white.opacity(0.8)).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading).padding(.leading, 8)
                    case .walk: Walk(state: state, done: done).frame(height: 84).clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                    }
                }
            } compactLeading: {
                SmallMark(state: state, done: done).frame(width: 24, height: 24)
            } compactTrailing: {
                // A set width: a counting text otherwise asks for the whole island and vanishes.
                Countdown(state: state, done: done)
                    .font(.system(size: 14, weight: .bold, design: .rounded))
                    .foregroundStyle(LiveColor.petalSoft)
                    .frame(width: 46, alignment: .trailing)
                    .multilineTextAlignment(.trailing)
            } minimal: {
                SmallMark(state: state, done: done).frame(width: 22, height: 22)
            }
            .keylineTint(LiveColor.petal)
        }
    }
}

private struct SmallMark: View {
    let state: LiveState
    let done: Bool

    var body: some View {
        switch state.style {
        case .garden:
            // The bud is drawn small inside its picture, so it is enlarged until it opens.
            let step = done ? 4 : state.scene
            Art(name: "bloom-\(step).png").scaleEffect([2.6, 2.2, 1.8, 1.5, 1.4][step])
        case .flower: PetalFlower(open: state.petals(done: done), closed: .white.opacity(0.28))
        case .walk: if done { Campfire(lit: false) } else { Art(name: "chick.png") }
        }
    }
}
