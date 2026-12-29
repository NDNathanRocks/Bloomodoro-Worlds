// The round on the iPhone's lock screen and Dynamic Island. The phone does the
// counting, so it only needs to hear about changes, not every second.
// Everywhere except the iPhone app this does nothing.

const native = () => globalThis.Capacitor?.nativePromise && globalThis.Capacitor.getPlatform?.() === 'ios' ? globalThis.Capacitor : null;

// What can grow there: id, name, what it does, icon.
export const LIVE_STYLES = [
  ['garden', 'Your garden', 'A little scene of your world that fills in as you go.', '🏡'],
  ['flower', 'One flower', 'Twelve petals that open one by one.', '🌸'],
  ['walk', 'The walk', 'Your group strolls to a campfire and gets there as the round ends.', '🏕️'],
];

// How far the round is, in twelfths: one for each petal of the flower.
const stage = (left, len) => Math.max(0, Math.min(11, Math.floor((1 - left / len) * 12)));

// What the lock screen should show for a room, or null for nothing.
export function liveRound(state, { left, len }, style = 'garden') {
  if (!state || (state.phase !== 'focus' && state.phase !== 'break')) return null;
  return {
    roomId: state.id || 'room', phase: state.phase === 'focus' ? 'focus' : 'rest', paused: !!state.pausedLeft,
    left: Math.max(0, Math.min(left, len)) / 1000, length: len / 1000,
    worldName: state.name, theme: state.theme, style, stage: stage(left, len), people: Math.max(1, state.members.filter(m => m.online).length),
  };
}

export class LiveRound {
  constructor(call = (method, data) => native()?.nativePromise('BloomLive', method, data)) { this.call = call; this.key = ''; this.style = LIVE_STYLES[0][0]; }
  update(state, time) {
    const r = liveRound(state, time, this.style);
    if (r && r.left <= 0) return; // the phone shows "done" by itself until the next phase arrives
    const key = r ? [r.roomId, r.phase, state.pausedLeft || state.endsAt, r.length, r.worldName, r.theme, r.people, r.style, r.stage].join('|') : '';
    if (key === this.key) return;
    this.key = key;
    this.call(r ? 'show' : 'end', r || {})?.catch?.(() => {});
  }
}
