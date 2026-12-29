// The round on the iPhone's lock screen and Dynamic Island. The phone does the
// counting, so it only needs to hear about changes, not every second.
// Everywhere except the iPhone app this does nothing.

const native = () => globalThis.Capacitor?.nativePromise && globalThis.Capacitor.getPlatform?.() === 'ios' ? globalThis.Capacitor : null;

// What the lock screen should show for a room, or null for nothing.
export function liveRound(state, { left, len }, theme = state?.theme) {
  if (!state || (state.phase !== 'focus' && state.phase !== 'break')) return null;
  return {
    roomId: state.id || 'room', phase: state.phase === 'focus' ? 'focus' : 'rest', paused: !!state.pausedLeft,
    left: Math.max(0, Math.min(left, len)) / 1000, length: len / 1000,
    worldName: state.name, theme, people: Math.max(1, state.members.filter(m => m.online).length),
  };
}

export class LiveRound {
  constructor(call = (method, data) => native()?.nativePromise('BloomLive', method, data)) { this.call = call; this.key = ''; }
  update(state, time) {
    const r = liveRound(state, time);
    if (r && r.left <= 0) return; // the phone shows "done" by itself until the next phase arrives
    const key = r ? [r.roomId, r.phase, state.pausedLeft || state.endsAt, r.length, r.worldName, r.theme, r.people].join('|') : '';
    if (key === this.key) return;
    this.key = key;
    this.call(r ? 'show' : 'end', r || {})?.catch?.(() => {});
  }
}
