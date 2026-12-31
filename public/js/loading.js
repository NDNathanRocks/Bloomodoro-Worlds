// The loading screen: a little garden that keeps you company while the app starts or the
// server wakes up. Loads before everything else, so it is moving from the first moment.
(() => {
  const box = document.getElementById('loading'), line = document.getElementById('loadLine'), more = document.getElementById('loadMore');
  if (!box) return;
  const LINES = ['Planting your garden…', 'Waking up the chicks…', 'Watering the tulips…', 'Fluffing the clouds…', 'Warming up the sunshine…', 'Counting the petals…', 'Finding you a cozy spot…'];
  let i = 0, slow = false, planted = 0;
  const say = t => { line.classList.add('swap'); setTimeout(() => { line.textContent = t; line.classList.remove('swap'); }, 220); };
  const turn = setInterval(() => { if (box.classList.contains('gone')) return clearInterval(turn); if (!document.hidden) say(LINES[++i % LINES.length]); }, 2600);

  // Tap anywhere to plant a flower while you wait.
  const COLORS = ['#ff8fab', '#ffc83d', '#a48be0', '#ff9d7a', '#6db4ea'];
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || box.classList.contains('gone')) return;
    const c = COLORS[planted % COLORS.length], el = document.createElement('i'), ground = innerHeight * 0.66;
    el.className = 'planted';
    el.style.left = e.clientX + 'px'; el.style.top = Math.min(innerHeight - 14, Math.max(ground, e.clientY)) + 'px';
    el.innerHTML = `<svg viewBox="0 0 40 60" aria-hidden="true"><path d="M20 60V24" stroke="#3b9566" stroke-width="4" stroke-linecap="round"/><path d="M20 48c-10 0-12-6-12-10 7 0 12 4 12 10z" fill="#4da374"/>${[0, 72, 144, 216, 288].map(a => `<ellipse cx="20" cy="9" rx="6.500" ry="8.500" fill="${c}" transform="rotate(${a} 20 18)"/>`).join('')}<circle cx="20" cy="18" r="5" fill="${c === '#ffc83d' ? '#8a5a2b' : '#ffe08a'}"/></svg>`;
    box.appendChild(el);
    if (++planted > 40) box.querySelector('.planted').remove();
    const cap = globalThis.Capacitor;
    if (cap?.getPlatform?.() === 'ios') cap.nativePromise?.('BloomNative', 'haptic', { kind: 'light' })?.catch?.(() => {});
  });

  const button = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn primary'; b.textContent = label; b.onclick = fn; return b; };
  globalThis.BloomLoading = {
    // The server is asleep: say so, and offer to start right away without it.
    slow(startOffline) {
      if (slow) return; slow = true;
      const p = document.createElement('p'); p.textContent = 'The garden was napping. It can take up to a minute to wake. Tap the grass to plant some flowers while you wait.';
      more.replaceChildren(p, button('Start focusing now', e => { e.target.disabled = true; startOffline(); }));
      more.hidden = false;
    },
    fail(text, label, fn) {
      clearInterval(turn); say(text);
      more.replaceChildren(button(label, fn)); more.hidden = false;
    },
    done() { box.classList.add('gone'); clearInterval(turn); setTimeout(() => box.querySelectorAll('.planted').forEach(x => x.remove()), 900); },
  };
})();
