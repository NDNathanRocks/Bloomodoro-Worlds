// Small sums behind the Home screen and the timer bar, kept apart from the page so
// they can be tested on their own.

// Round lengths offered on Home. The preview runs short rounds, so things visibly grow.
export const LENGTHS = { live: [15, 25, 50], demo: [2, 15, 25] };
// The break that goes with a round length, matching the presets in the timer settings.
export const breaksFor = min => min >= 50 ? { shortMin: 10, longMin: 20 } : min >= 20 ? { shortMin: 5, longMin: 15 } : min >= 10 ? { shortMin: 3, longMin: 10 } : { shortMin: 1, longMin: 2 };

// Today as a flower bed: one spot per round of the daily goal, 1 for a finished round,
// a fraction for one that is part way, and never so many that they get tiny.
export function flowerBed(todayMin, goalMin, len) {
  const spots = Math.max(1, Math.min(6, Math.round(goalMin / Math.max(1, len)))), each = goalMin / spots;
  return Array.from({ length: spots }, (_, i) => Math.max(0, Math.min(1, (todayMin - i * each) / each)));
}

// What a link asks for: a world to join, or a person to befriend.
export function readLink(href) {
  let u; try { u = new URL(href); } catch { return { room: '', friend: '' }; }
  const room = u.pathname.match(/\/r\/([^/]+)$/)?.[1] || u.searchParams.get('room') || '';
  return { room: /^[A-Za-z0-9]{4,12}$/.test(room) ? room.toLowerCase() : '', friend: (u.searchParams.get('friend') || '').slice(0, 80) };
}

// Friends in a world right now: the ones focusing first, and the longest rounds before the ones nearly over.
export function focusingNow(friends, now) {
  return friends.filter(f => f.online && f.roomId)
    .map(f => ({ ...f, left: f.focusing ? Math.max(1, Math.ceil((f.endsAt - now) / 60000)) : 0 }))
    .sort((a, b) => b.left - a.left)
    .map(f => ({ ...f, text: f.left ? `${f.left} min left in ${f.roomName || 'their world'}` : `In ${f.roomName || 'a world'}` }));
}

export const hoursMin = min => { const m = Math.round(min), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };

// The piece of the screen next to a panel that is left for the world. A panel along
// the bottom leaves the space above it, and one at the side leaves the space beside it.
export function spaceBeside({ w, h }, panels, top = 0) {
  const s = { l: 0, t: top, r: w, b: h };
  for (const p of panels) {
    if (!p || p.right <= p.left || p.bottom <= p.top) continue;
    const across = p.right - p.left;
    if (w > h && across < w * 0.7) { if (p.left + across / 2 < w / 2) s.l = Math.max(s.l, p.right); else s.r = Math.min(s.r, p.left); }
    else s.b = Math.min(s.b, p.top);
  }
  // Something always has to be left to look at.
  if (s.r - s.l < 120) { s.l = 0; s.r = w; }
  if (s.b - s.t < 120) { s.t = 0; s.b = Math.max(s.b, 160); }
  return s;
}

// What the round button does and says, for whoever is looking at it.
export function mainAction({ phase, paused, isHost, official, hostName = 'the host', pausedBy = '' }) {
  if (official) return { icon: '', label: phase === 'break' ? 'Break time' : 'Focusing together', on: false };
  if (isHost) return phase === 'idle' ? { icon: 'play', label: 'Start', text: true, on: true } : paused ? { icon: 'play', label: 'Resume', on: true } : { icon: 'pause', label: 'Pause', on: true };
  if (phase === 'idle') return { icon: '', label: `${hostName} starts the round`, on: false };
  if (paused) return { icon: '', label: `Paused by ${pausedBy || hostName}`, on: false };
  return { icon: 'hand', label: 'Ask to pause', on: true };
}
