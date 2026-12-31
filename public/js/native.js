// The iPhone's own features: haptics, round reminders, Apple and Google sign-in, and the
// App Store rating card. On the website these do nothing, apart from vibration where a phone has it.
const cap = () => globalThis.Capacitor?.nativePromise && globalThis.Capacitor.getPlatform?.() === 'ios' ? globalThis.Capacitor : null;
export const hasNative = () => !!cap();
export const native = (method, data = {}) => cap() ? cap().nativePromise('BloomNative', method, data) : Promise.reject(new Error('Only in the iPhone app'));

// A small tap you can feel. `kind` is what the iPhone plays, `pattern` what other phones do.
const saved = k => { try { return localStorage.getItem(k); } catch { return null; } };
export function buzz(kind = 'light', pattern = 30) {
  if (saved('fg.haptics') === 'off') return;
  if (cap()) native('haptic', { kind }).catch(() => {});
  else globalThis.navigator?.vibrate?.(pattern);
}

// What the phone should tell you while the app is closed: when this round ends, and when
// the break after it does. Pure, so it can be tested.
export function remindersFor(state, left) {
  if (!state || state.pausedLeft || !(left > 0) || (state.phase !== 'focus' && state.phase !== 'break')) return [];
  const s = state.settings, name = state.name;
  const over = at => ({ id: 'break', title: 'Break’s over 🌱', body: state.official || s.autoNext ? `The next round is starting in ${name}.` : `Ready for another round in ${name}?`, in: at / 1000 });
  if (state.phase === 'break') return [over(left)];
  const rest = (state.round % s.roundsBeforeLong === 0 ? s.longMin : s.shortMin) * 60000;
  return [{ id: 'focus', title: 'Round done 🌸', body: `You grew ${name}. Time for a ${Math.round(rest / 60000)} minute break.`, in: left / 1000 }, over(left + rest)];
}
// "Your egg is ready", kept apart from the round's reminders.
export class EggReminder {
  constructor(call = data => native('remind', data)) { this.call = call; this.key = ''; }
  update(egg, ready, now, on = true) {
    const left = (ready - now) / 1000, due = on && egg && left > 1 && isFinite(left), key = due ? egg.id : '';
    if (key === this.key) return;
    this.key = key;
    this.call({ owns: ['egg'], alerts: due ? [{ id: 'egg', title: 'Your egg is hatching 🥚', body: 'Someone new is waiting to meet you.', in: left }] : [] })?.catch?.(() => {});
  }
}
// Whether the app was left because the phone was locked. The iPhone app knows; elsewhere the answer is no.
export async function wasLocked() { try { return !!(await native('awayInfo')).locked; } catch { return false; } }
export class Reminders {
  constructor(call = data => native('remind', data)) { this.call = call; this.key = ''; }
  update(state, left, on = true) {
    const list = on ? remindersFor(state, left) : [];
    const key = list.length ? [state.id, state.phase, state.endsAt, state.name].join('|') : '';
    if (key === this.key) return;
    this.key = key; this.call({ owns: ['focus', 'break'], alerts: list })?.catch?.(() => {});
  }
}
