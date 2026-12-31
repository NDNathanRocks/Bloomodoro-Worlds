// Profile pictures and the cute QR cards for adding friends and sharing worlds.
// Pictures are drawn from the character (or an emoji sticker, or the Google
// photo), never uploaded, so nothing unexpected can end up on someone's screen.
import qrcode from './vendor/qrcode.js';

export const PIC_EMOJI = ['🌸', '🌱', '🍵', '🦊', '🐱', '🐻', '🐸', '🦉', '🌙', '⭐', '🔥', '🎧', '💪', '📚', '🎨', '🌈', '🍓', '☕'];
export const PIC_BG = ['#ffd9cc', '#ffe8a8', '#d8f0c8', '#cfe8ff', '#e6dcff', '#ffd6e8', '#2b2440', '#f6efe4'];
export const HAT_ICON = { leaf: '🌱', beanie: '🧶', flower: '🌸', cap: '🧢', cat: '🐱', bunny: '🐰', mushroom: '🍄', beret: '🎨', wizard: '🪄', laurel: '🌿', halo: '😇', crown: '👑' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeColor = c => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#f2a65a';
const okPhoto = u => /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(u || '');

function mix(hex, to, k) {
  const a = parseInt(safeColor(hex).slice(1, 7), 16), b = parseInt(to.slice(1), 16);
  const ch = s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

// A little round face made from the character's colour and expression.
export function faceSvg(avatar, size = 40) {
  avatar = avatar || {};
  const c = safeColor(avatar.color), bg = mix(c, '#ffffff', 0.62), dark = '#2a211c';
  const f = avatar.face || 'happy';
  const eye = x => f === 'sleepy' || (f === 'wink' && x > 50) ? `<path d="M${x - 5} 50 q5 4 10 0" stroke="${dark}" stroke-width="3" fill="none" stroke-linecap="round"/>` : `<ellipse cx="${x}" cy="50" rx="3.6" ry="4.6" fill="${dark}"/>`;
  const whisk = f === 'cat' ? `<path d="M22 58h10M22 63l10-2M78 58H68M78 63l-10-2" stroke="${dark}" stroke-width="2" stroke-linecap="round"/>` : '';
  const hat = HAT_ICON[avatar.hat] ? `<text x="50" y="27" font-size="26" text-anchor="middle">${HAT_ICON[avatar.hat]}</text>` : '';
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="${bg}"/><circle cx="50" cy="64" r="34" fill="${c}"/><ellipse cx="50" cy="74" rx="16" ry="12" fill="${mix(c, '#ffffff', 0.25)}"/>
    <g transform="translate(0 6)">${eye(41)}${eye(59)}<path d="M45 60 q5 4 10 0" stroke="${dark}" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="31" cy="58" r="4.5" fill="#ff8f8f" opacity=".55"/><circle cx="69" cy="58" r="4.5" fill="#ff8f8f" opacity=".55"/>${whisk}</g>${hat}</svg>`;
}

// Someone's picture as HTML: emoji sticker, Google photo or their character.
export function picHtml(p = {}, size = 40) {
  const pic = p.pic || {};
  if (pic.kind === 'emoji' && PIC_EMOJI.includes(pic.emoji)) return `<span class="pic" style="--s:${size}px;background:${PIC_BG.includes(pic.bg) ? pic.bg : PIC_BG[0]}"><span style="font-size:${Math.round(size * 0.55)}px">${pic.emoji}</span></span>`;
  if (pic.kind === 'google' && okPhoto(p.picture)) return `<span class="pic" style="--s:${size}px"><img src="${esc(p.picture)}" alt="" referrerpolicy="no-referrer" loading="lazy"></span>`;
  return `<span class="pic" style="--s:${size}px">${faceSvg(p.avatar, size)}</span>`;
}

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

async function drawPic(g, p, cx, cy, r) {
  const pic = p.pic || {};
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  if (pic.kind === 'emoji' && PIC_EMOJI.includes(pic.emoji)) {
    g.fillStyle = PIC_BG.includes(pic.bg) ? pic.bg : PIC_BG[0]; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.font = `${r * 1.1}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(pic.emoji, cx, cy + r * 0.06);
  } else {
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(faceSvg(p.avatar, r * 2).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
    await img.decode().catch(() => {});
    g.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  }
  g.restore();
}

/**
 * A shareable card with a QR code made of soft dots, rounded corner eyes and
 * the person's picture (or the world's emblem) in the middle.
 */
export async function qrCard({ url, title, sub, color = '#c8674a', accent = '#f3b6a0', person = null, emblem = '🌸', footer = 'Bloomodoro Worlds' }) {
  const W = 720, H = 960, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, mix(color, '#ffffff', 0.55)); bg.addColorStop(1, mix(accent, '#ffffff', 0.25));
  roundRect(g, 0, 0, W, H, 56); g.fillStyle = bg; g.fill();
  // soft confetti dots
  for (let i = 0; i < 26; i++) { g.globalAlpha = 0.18; g.fillStyle = i % 2 ? '#ffffff' : color; g.beginPath(); g.arc((i * 137) % W, (i * 211) % H, 6 + (i % 4) * 5, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
  g.fillStyle = '#2b2420'; g.textAlign = 'center';
  g.font = '600 50px Fraunces, Georgia, serif'; g.fillText(title, W / 2, 112, W - 80);
  g.font = '500 28px Rounded, system-ui, sans-serif'; g.fillStyle = 'rgba(43,36,32,.7)'; g.fillText(sub, W / 2, 160, W - 80);
  // white tile for the code
  const T = 520, tx = (W - T) / 2, ty = 210;
  g.shadowColor = 'rgba(43,36,32,.16)'; g.shadowBlur = 40; g.shadowOffsetY = 12;
  roundRect(g, tx, ty, T, T, 44); g.fillStyle = '#fffdf9'; g.fill();
  g.shadowColor = 'transparent';
  const q = qrcode(0, 'H'); q.addData(url); q.make();
  const n = q.getModuleCount(), pad = 34, cell = (T - pad * 2) / n, ox = tx + pad, oy = ty + pad;
  const ink = mix(color, '#2b2420', 0.55);
  const inEye = (r, cc) => (r < 7 && cc < 7) || (r < 7 && cc >= n - 7) || (r >= n - 7 && cc < 7);
  const mid = n / 2, hole = Math.ceil(n * 0.13);
  g.fillStyle = ink;
  for (let r = 0; r < n; r++) for (let cc = 0; cc < n; cc++) {
    if (!q.isDark(r, cc) || inEye(r, cc)) continue;
    if (Math.abs(r + 0.5 - mid) < hole && Math.abs(cc + 0.5 - mid) < hole) continue; // room for the picture
    g.beginPath(); g.arc(ox + (cc + 0.5) * cell, oy + (r + 0.5) * cell, cell * 0.42, 0, Math.PI * 2); g.fill();
  }
  for (const [r, cc] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    const x = ox + cc * cell, y = oy + r * cell;
    roundRect(g, x, y, cell * 7, cell * 7, cell * 2.2); g.fillStyle = color; g.fill();
    roundRect(g, x + cell, y + cell, cell * 5, cell * 5, cell * 1.6); g.fillStyle = '#fffdf9'; g.fill();
    roundRect(g, x + cell * 2, y + cell * 2, cell * 3, cell * 3, cell * 1.1); g.fillStyle = ink; g.fill();
  }
  // the picture in the middle
  const cx = W / 2, cy = ty + T / 2, rr = hole * cell * 0.95;
  g.beginPath(); g.arc(cx, cy, rr + 10, 0, Math.PI * 2); g.fillStyle = '#fffdf9'; g.fill();
  if (person) await drawPic(g, person, cx, cy, rr);
  else { g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fillStyle = mix(color, '#ffffff', 0.6); g.fill(); g.font = `${rr * 1.2}px system-ui, "Apple Color Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emblem, cx, cy + rr * 0.08); g.textBaseline = 'alphabetic'; }
  g.font = '500 26px Rounded, system-ui, sans-serif'; g.fillStyle = 'rgba(43,36,32,.65)'; g.fillText('Point your phone camera at the code', W / 2, ty + T + 64);
  g.font = '600 30px Fraunces, Georgia, serif'; g.fillStyle = mix(color, '#2b2420', 0.4); g.fillText('🌸 ' + footer, W / 2, H - 70);
  return c;
}

export async function shareCanvas(canvas, name, text, url) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text, url }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
