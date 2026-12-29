import Capacitor
import os
import UIKit
import WebKit

/// Capacitor's web screen, plus our own native parts.
class BloomViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(BloomLivePlugin())
        #if DEBUG
        if ProcessInfo.processInfo.environment["BLOOM_SELFTEST"] == "1" { runSelfTest() }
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
          (await wait(shown('createForm'))).requestSubmit();
          const start = await wait(shown('mainBtn'));
          await new Promise(r => setTimeout(r, 2000));
          document.getElementById('dlg').close();
          if (!/Pause/.test(start.textContent)) start.click();
          return 'round started';
        """
        let log = Logger(subsystem: "com.bloomodoro.worlds", category: "selftest")
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            self?.webView?.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                switch result {
                case .success(let value): log.notice("Self-test: \(String(describing: value), privacy: .public)")
                case .failure(let error): log.error("Self-test failed: \(String(describing: error), privacy: .public)")
                }
            }
        }
    }
    #endif
}
