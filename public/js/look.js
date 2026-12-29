// Light, dark, or whatever the device uses. Runs before the page is drawn, so the
// right colours are there from the first moment. Light is what everyone starts with.
(() => {
  const root = document.documentElement, night = matchMedia('(prefers-color-scheme: dark)');
  const LOOKS = ['light', 'dark', 'auto'], PAPER = { light: '#fff0f4', dark: '#221830' };
  const choice = () => { let v = null; try { v = localStorage.getItem('fg.look'); } catch {} return LOOKS.includes(v) ? v : 'light'; };
  const isDark = () => choice() === 'dark' || (choice() === 'auto' && night.matches);
  function apply() {
    const look = isDark() ? 'dark' : 'light';
    root.dataset.look = look;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAPER[look]);
    // The clock and battery at the top of the iPhone: light on dark, dark on light.
    const cap = globalThis.Capacitor;
    if (cap?.getPlatform?.() === 'ios') cap.nativePromise?.('SystemBars', 'setStyle', { style: look === 'dark' ? 'DARK' : 'LIGHT' })?.catch?.(() => {});
    dispatchEvent(new Event('bloom:look'));
  }
  night.addEventListener?.('change', apply);
  globalThis.BloomLook = {
    choice, isDark, apply,
    set(v) { try { localStorage.setItem('fg.look', LOOKS.includes(v) ? v : 'light'); } catch {} apply(); },
  };
  apply();
})();
