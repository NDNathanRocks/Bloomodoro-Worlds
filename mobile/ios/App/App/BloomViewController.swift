import ActivityKit
import Capacitor
import os
import SwiftUI
import UIKit
import WebKit

/// Capacitor's web screen, plus our own native parts.
class BloomViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(BloomLivePlugin())
        bridge?.registerPluginInstance(BloomNativePlugin())
        #if DEBUG
        if ProcessInfo.processInfo.environment["BLOOM_SELFTEST"] == "1" { runSelfTest() }
        // A round with no music playing, which iOS draws in its wider form.
        if let style = LiveState.Style(rawValue: ProcessInfo.processInfo.environment["BLOOM_ISLAND"] ?? "") {
            Task {
                for old in Activity<BloomActivityAttributes>.activities { await old.end(nil, dismissalPolicy: .immediate) }
                let state = LiveState(phase: .focus, startsAt: .now, endsAt: .now.addingTimeInterval(1500), pausedLeft: nil, worldName: "Test", theme: "meadow", people: 1, style: style, stage: 5)
                _ = try? Activity.request(attributes: BloomActivityAttributes(roomId: "test"), content: .init(state: state, staleDate: state.endsAt), pushType: nil)
            }
        }
        #endif
    }

    #if DEBUG
    /// Used by the automated build: plays through sign-up and starts a round the way
    /// a person would, so the web app, the bridge and the Live Activity are all tested.
    private func runSelfTest() {
        let script = """
          const wait = async (find, ms = 90000) => {
            const until = Date.now() + ms;
            while (Date.now() < until) { const el = find(); if (el) return el; await new Promise(r => setTimeout(r, 250)); }
            throw new Error('not found: ' + find.what);
          };
          const shown = id => Object.assign(() => { const el = document.getElementById(id); return el?.getClientRects().length ? el : null; }, { what: id });
          // Until the loading screen goes, the forms are not connected yet and would reload the page.
          await wait(Object.assign(() => document.querySelector('#loading.gone'), { what: 'end of loading' }));
          (await wait(shown('guestName'))).value = 'Sam';
          document.getElementById('guestForm').requestSubmit();
          (await wait(shown('fullRound'))).click();
          await wait(Object.assign(() => document.getElementById('mainBtn').getAttribute('aria-label') === 'Pause', { what: 'a running round' }));
          document.getElementById('dlg').close();
          return 'round started';
        """
        // A moment later, so drawing the previews never holds up the app opening.
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(4))
            LivePreviews.save()
            Logger(subsystem: "com.bloomodoro.worlds", category: "selftest").notice("Previews saved")
        }
        // Added to the page itself, so it runs once the page is there however slow the Mac is.
        guard let content = webView?.configuration.userContentController else { return }
        content.add(SelfTestLog(), name: "selftest")
        // The simulator draws 3D without a graphics chip, so the test uses the calmer visuals.
        content.addUserScript(WKUserScript(source: "localStorage.setItem('fg.calm', 'on'); localStorage.setItem('fg.calmChecked', '1'); localStorage.setItem('fg.len', '25');", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.addUserScript(WKUserScript(source: """
        (async () => {
        \(script)
        })().then(r => webkit.messageHandlers.selftest.postMessage(r),
                  e => webkit.messageHandlers.selftest.postMessage('failed: ' + e.message));
        """, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
    }
    #endif
}

#if DEBUG
/// Draws every lock screen style to a picture, so the automated build can show them.
@MainActor private enum LivePreviews {
    static func save() {
        let folder = URL.documentsDirectory.appending(path: "live")
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        for style in [BloomActivityAttributes.ContentState.Style.garden, .flower, .walk] {
            for (name, stage, done) in [("start", 1, false), ("middle", 7, false), ("done", 11, true)] {
                let state = BloomActivityAttributes.ContentState(
                    phase: .focus, startsAt: .now, endsAt: .now.addingTimeInterval(1500), pausedLeft: Double(12 - stage) * 125,
                    worldName: "Clover Garden", theme: "meadow", people: 3, style: style, stage: stage)
                let picture = ImageRenderer(content: LockScreenView(state: state, done: done).frame(width: 408).background(LiveColor.night))
                picture.scale = 2
                try? picture.uiImage?.pngData()?.write(to: folder.appending(path: "\(style.rawValue)-\(name).png"))
            }
        }
    }
}

private class SelfTestLog: NSObject, WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        Logger(subsystem: "com.bloomodoro.worlds", category: "selftest")
            .notice("Self-test \(String(describing: message.body), privacy: .public)")
    }
}
#endif
