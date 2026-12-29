import Capacitor
import UIKit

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
        (async () => {
          const wait = async (find, ms = 30000) => {
            const until = Date.now() + ms;
            while (Date.now() < until) { const el = find(); if (el) return el; await new Promise(r => setTimeout(r, 250)); }
            throw new Error('not found: ' + find);
          };
          const shown = id => () => { const el = document.getElementById(id); return el && el.offsetParent ? el : null; };
          (await wait(shown('guestName'))).value = 'Sam';
          document.getElementById('guestForm').requestSubmit();
          (await wait(shown('createForm'))).requestSubmit();
          const start = await wait(shown('mainBtn'));
          await new Promise(r => setTimeout(r, 2000));
          document.getElementById('dlg').close();
          if (!/Pause/.test(start.textContent)) start.click();
        })().catch(e => console.error('SELFTEST ' + e.message));
        """
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
            self?.webView?.evaluateJavaScript(script + "; null")
        }
    }
    #endif
}
