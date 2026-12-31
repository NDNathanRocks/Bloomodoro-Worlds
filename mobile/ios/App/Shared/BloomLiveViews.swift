import SwiftUI
import UIKit

/// The drawings behind the lock screen and the Dynamic Island. They live here, and not
/// only in the extension, so the automated build can turn them into pictures.
typealias LiveState = BloomActivityAttributes.ContentState

enum LiveColor {
    static let night = Color(red: 0.13, green: 0.09, blue: 0.19)
    static let plum = Color(red: 0.20, green: 0.13, blue: 0.25)
    static let paper = Color(red: 1.00, green: 0.94, blue: 0.96)
    static let petal = Color(red: 1.00, green: 0.56, blue: 0.67)
    static let petalSoft = Color(red: 1.00, green: 0.72, blue: 0.79)
    static let honey = Color(red: 1.00, green: 0.78, blue: 0.24)
    static let leaf = Color(red: 0.44, green: 0.77, blue: 0.58)
}

extension BloomActivityAttributes.ContentState {
    func title(done: Bool) -> String {
        if done { return phase == .rest ? "Break over" : style == .walk ? "You made it" : "Round done" }
        if pausedLeft != nil { return "Paused" }
        return phase == .focus ? "Focusing" : "Break"
    }

    var subtitle: String { people > 1 ? "\(worldName), \(people) together" : worldName }

    /// Petals that are open, out of twelve.
    func petals(done: Bool) -> Int { done ? 12 : stage }
    /// Which of the five drawings of the garden to show.
    var scene: Int { min(4, stage * 5 / 12) }
}

struct Art: View {
    let name: String

    var body: some View {
        if let picture = Art.load(name) { Image(uiImage: picture).resizable() } else { Color.clear }
    }

    static func load(_ name: String) -> UIImage? {
        // The pictures belong to the extension. The app looks inside it when it draws previews.
        for folder in ["/Art/", "/PlugIns/BloomLive.appex/Art/"] {
            if let picture = UIImage(contentsOfFile: Bundle.main.bundlePath + folder + name) { return picture }
        }
        return nil
    }
}

/// The phone keeps this counting by itself, even with the app closed or offline.
struct Countdown: View {
    let state: LiveState
    let done: Bool

    var body: some View {
        if done {
            Image(systemName: "checkmark").accessibilityLabel("Finished")
        } else if let left = state.pausedLeft {
            Text(Duration.seconds(left.rounded(.up)).formatted(.time(pattern: .minuteSecond))).monospacedDigit().lineLimit(1)
        } else {
            Text(timerInterval: state.startsAt...state.endsAt, countsDown: true).monospacedDigit().lineLimit(1)
        }
    }
}

/// Twelve petals that open one after another, so the round can be read at a glance.
struct PetalFlower: View {
    let open: Int
    var closed = Color.white.opacity(0.2)

    var body: some View {
        GeometryReader { geo in
            let size = min(geo.size.width, geo.size.height)
            ZStack {
                ForEach(0..<12, id: \.self) { i in
                    Ellipse()
                        .fill(i < open ? (i.isMultiple(of: 2) ? LiveColor.petal : LiveColor.petalSoft) : closed)
                        .frame(width: size * 0.20, height: size * 0.34)
                        .offset(y: -size * 0.32)
                        .rotationEffect(.degrees(Double(i) * 30))
                }
                Circle().fill(LiveColor.honey).frame(width: size * 0.26)
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .accessibilityElement()
        .accessibilityLabel("\(open) of 12 petals open")
    }
}

/// Everyone strolls along the hill to the same campfire.
struct Walk: View {
    let state: LiveState
    let done: Bool

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let far = done ? 1 : Double(state.stage) / 12
            let ground = h * 0.80
            ZStack {
                Ellipse().fill(Color(red: 0.25, green: 0.47, blue: 0.37)).frame(width: w * 1.5, height: h * 1.0).position(x: w * 0.62, y: h * 1.16)
                Ellipse().fill(Color(red: 0.33, green: 0.59, blue: 0.44)).frame(width: w * 1.7, height: h * 0.8).position(x: w * 0.40, y: h * 1.16)
                Campfire(lit: done).frame(width: 36, height: 42).position(x: w - 38, y: ground - 10)
                if state.people > 2 { walker("milo.png", at: 0.02 + far * 0.36, w, ground) }
                if state.people > 1 { walker("juniper.png", at: 0.12 + far * 0.42, w, ground) }
                Art(name: "chick.png").frame(width: 24, height: 24).position(x: 24 + (w - 110) * (0.12 + far * 0.62), y: ground + 4)
                walker("sam.png", at: 0.22 + far * 0.70, w, ground)
            }
        }
        .accessibilityHidden(true)
    }

    private func walker(_ name: String, at place: Double, _ w: Double, _ ground: Double) -> some View {
        Art(name: name).frame(width: 45, height: 60).position(x: 24 + (w - 110) * place, y: ground - 14)
    }
}

struct Campfire: View {
    let lit: Bool

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            ZStack {
                if lit { Circle().fill(LiveColor.honey.opacity(0.28)).frame(width: w * 2, height: w * 2).position(x: w / 2, y: h * 0.5) }
                Flame().fill(Color(red: 1, green: 0.48, blue: 0.30)).frame(width: w * (lit ? 0.72 : 0.5), height: h * (lit ? 0.78 : 0.5)).position(x: w / 2, y: h * (lit ? 0.42 : 0.56))
                Flame().fill(LiveColor.honey).frame(width: w * 0.32, height: h * 0.38).position(x: w / 2, y: h * 0.62)
                ForEach([-14.0, 14.0], id: \.self) { tilt in
                    Capsule().fill(Color(red: 0.47, green: 0.30, blue: 0.20)).frame(width: w, height: h * 0.15).rotationEffect(.degrees(tilt)).position(x: w / 2, y: h * 0.86)
                }
            }
        }
    }
}

struct Flame: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.midX, y: r.minY))
        p.addQuadCurve(to: CGPoint(x: r.midX, y: r.maxY), control: CGPoint(x: r.maxX + r.width * 0.45, y: r.maxY))
        p.addQuadCurve(to: CGPoint(x: r.midX, y: r.minY), control: CGPoint(x: r.minX - r.width * 0.45, y: r.maxY))
        return p
    }
}

struct LockScreenView: View {
    let state: LiveState
    let done: Bool

    var body: some View {
        switch state.style {
        case .garden:
            words(clock: 40)
                .padding(18)
                .frame(maxWidth: .infinity, minHeight: 150, maxHeight: 150, alignment: .topLeading)
                .background { GardenScene(state: state, done: done) }
        case .flower:
            HStack(spacing: 18) {
                PetalFlower(open: state.petals(done: done)).frame(width: 104, height: 104)
                words(clock: 48)
                Spacer(minLength: 0)
            }
            .padding(18)
            .background(LiveColor.plum)
        case .walk:
            words(clock: 38)
                .padding(.horizontal, 18).padding(.top, 14)
                .frame(maxWidth: .infinity, minHeight: 156, maxHeight: 156, alignment: .topLeading)
                .background { Walk(state: state, done: done).background(LiveColor.plum) }
        }
    }

    private func words(clock: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            if done {
                Text(state.title(done: true)).font(.system(size: 28, weight: .bold, design: .rounded)).lineLimit(1)
            } else {
                Countdown(state: state, done: false).font(.system(size: clock, weight: .heavy, design: .rounded)).minimumScaleFactor(0.7)
            }
            Text(done ? state.subtitle : "\(state.title(done: false)) in \(state.subtitle)").font(.system(size: 14, weight: .semibold, design: .rounded)).lineLimit(1).minimumScaleFactor(0.8)
        }
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(state.style == .garden ? 0.45 : 0), radius: 6, y: 1)
    }
}

/// Your garden, a little further along each time.
struct GardenScene: View {
    let state: LiveState
    let done: Bool

    var body: some View {
        GeometryReader { geo in
            Art(name: done ? "scene-done.jpg" : "scene-\(state.scene).jpg")
                .aspectRatio(contentMode: .fill)
                .frame(width: geo.size.width, height: geo.size.height, alignment: .trailing)
                .clipped()
        }
        .accessibilityHidden(true)
    }
}
