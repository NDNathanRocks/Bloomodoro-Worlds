// How eggs and the nest look. Only drawing: the rules are in eggs.js.
import { EGG_HOURS, EGG_ODDS, EGG_XP, EGG_MAX, EGG_SURE, eggChance, warming, readyAt } from './eggs.js';
import { RARITY, RARITY_ORDER } from './loot.js';

const SHELL = { common: ['#fff6e3', '#e9c98f', '#8fc79a'], rare: ['#dcefff', '#7fb8e8', '#3f86c9'], epic: ['#efe0ff', '#b792ea', '#7f52c4'], legendary: ['#ffeeb8', '#f7b733', '#d97b12'], mythic: ['#ffd9ec', '#a274e8', '#3aa7d8'] };
const MARKS = {
  common: c => `<circle cx="38" cy="58" r="6" fill="${c}"/><circle cx="63" cy="47" r="4.5" fill="${c}"/><circle cx="60" cy="76" r="7" fill="${c}"/><circle cx="40" cy="84" r="4" fill="${c}"/><circle cx="48" cy="34" r="3.500" fill="${c}"/>`,
  rare: c => `<path d="M17 62q8-9 16 0t16 0 16 0 16 0" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="M20 78q8-9 15 0t15 0 15 0 13 0" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" opacity=".6"/>`,
  epic: c => `<path d="M50 34l7 13 14 2-10 10 2 14-13-6-13 6 2-14-10-10 14-2z" fill="${c}"/>`,
  legendary: c => `<path d="M50 88c-15 0-20-12-14-22 2 6 6 6 6 1 0-10 5-17 11-22-1 9 13 14 13 27 0 10-7 16-16 16z" fill="${c}"/>`,
  mythic: c => `<path d="M60 40a20 20 0 1 0 8 32 17 17 0 0 1-8-32z" fill="${c}"/><circle cx="68" cy="50" r="3" fill="#fff"/><circle cx="33" cy="42" r="2.500" fill="#fff"/><circle cx="66" cy="84" r="2.500" fill="#fff"/>`,
};
// `cracks` goes from 0 to 3 as it hatches.
export function eggSvg(rarity, cracks = 0) {
  const [a, b, c] = SHELL[rarity] || SHELL.common, id = 'eg-' + rarity;
  return `<svg class="egg" viewBox="0 0 100 116" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <path d="M50 6c20 0 37 32 37 60a37 40 0 0 1-74 0C13 38 30 6 50 6z" fill="url(#${id})"/>${(MARKS[rarity] || MARKS.common)(c)}
    <ellipse cx="35" cy="34" rx="6" ry="12" fill="#fff" opacity=".55" transform="rotate(20 35 34)"/>
    <path class="crack" d="${['', 'M44 14l6 12-8 9', 'M44 14l6 12-8 9 13 10-9 12', 'M44 14l6 12-8 9 13 10-9 12M14 60l14-7 10 12 14-9 12 11 12-10 11 6'][cracks]}" fill="none" stroke="#4b3350" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
export const NEST = '<svg class="nestSvg" viewBox="0 0 120 44" aria-hidden="true"><path d="M6 12c10 30 98 30 108 0-8 6-100 6-108 0z" fill="#b5834f"/><path d="M8 14c20 14 84 14 104 0M14 24c18 10 74 10 92 0M28 33c14 6 50 6 64 0" fill="none" stroke="#8a5d33" stroke-width="3" stroke-linecap="round"/></svg>';

// "3 h 12 min", rounded up so it never says 0 before it's ready.
export function untilText(ms) {
  const m = Math.ceil(ms / 60000);
  if (m <= 0) return 'now';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), rest = m % 60;
  return h >= 10 || !rest ? `${rest >= 30 && h >= 10 ? h + 1 : h} h` : `${h} h ${rest} min`;
}
// What the nest is up to right now, in the words the screens use.
export function nestNow(stats, now) {
  const e = warming(stats), eggs = stats?.nest?.eggs || [];
  if (!e) return { state: 'empty', title: 'Your nest is empty', text: stats?.nest?.found ? 'Rounds of 10 minutes or more can bring an egg.' : 'Your first finished round brings an egg.', waiting: 0, pct: 0 };
  const left = readyAt(e) - now, waiting = eggs.length - 1, ready = left <= 0;
  return { state: ready ? 'ready' : 'warming', egg: e, left, waiting, pct: Math.min(1, Math.max(0, 1 - left / (EGG_HOURS[e.rarity] * 3600000))), title: ready ? 'Your egg is ready' : `${RARITY[e.rarity].label} egg`, text: ready ? 'Tap to see who’s inside.' : `Hatches in ${untilText(left)}` };
}
export function nestCard(stats, now) {
  const n = nestNow(stats, now);
  return `<button type="button" class="nestCard nest-${n.state}" id="nestCard"><span class="nestPic">${n.egg ? eggSvg(n.egg.rarity) : ''}${NEST}</span>
    <span class="nestTx"><b>${n.title}</b><small>${n.text}</small>${n.state === 'warming' ? `<span class="nestBar"><i style="width:${(n.pct * 100).toFixed(1)}%"></i></span>` : ''}</span>
    ${n.state === 'ready' ? '<span class="nestGo">Hatch</span>' : n.waiting ? `<span class="nestMore">+${n.waiting}</span>` : ''}</button>`;
}
const pct = x => x >= 0.0995 ? Math.round(x * 100) + '%' : (x * 100).toFixed(1).replace(/\.0$/, '') + '%';
export function nestHtml(stats, now) {
  const n = nestNow(stats, now), wait = (stats?.nest?.eggs || []).filter(e => !e.start);
  return `<h2>Your nest</h2>
    <div class="nestBig nest-${n.state}"><span class="nestPic">${n.egg ? eggSvg(n.egg.rarity) : ''}${NEST}</span><b>${n.title}</b><p>${n.text}</p>
      ${n.state === 'warming' ? `<span class="nestBar"><i style="width:${(n.pct * 100).toFixed(1)}%"></i></span>` : ''}${n.state === 'ready' ? '<button type="button" class="btn primary big" id="hatchBtn">Hatch it</button>' : ''}</div>
    ${wait.length ? `<h3>Waiting for the nest</h3><div class="menuList">${wait.map((e, i) => `<div class="btn listRow eggRow">${eggSvg(e.rarity)}<span>${RARITY[e.rarity].label} egg<small>${EGG_HOURS[e.rarity]} hours in the nest</small></span>${i ? `<button type="button" class="btn small" data-next="${e.id}">Warm next</button>` : '<em>Next</em>'}</div>`).join('')}</div>` : ''}
    <p class="fine">Eggs hatch in real hours, and focusing more doesn’t hurry them. Your nest warms one egg, and ${EGG_MAX - 1} more can wait. When all ${EGG_MAX} places are taken, rounds bring no eggs. Levels and milestones always bring theirs.</p>
    <details class="odds"><summary>See the egg odds</summary>
      <table><tr><th>Round</th><th>Any egg</th></tr>${[[10, '10 to 24 min'], [25, '25 to 49 min'], [50, '50 min or more']].map(([m, l]) => `<tr><th>${l}</th><td>${pct(eggChance(m))}</td></tr>`).join('')}</table>
      <table><tr><th>Egg</th><th>Chance</th><th>Hatches in</th><th>A repeat gives</th></tr>${RARITY_ORDER.map(k => `<tr><th>${RARITY[k].label}</th><td>${pct(EGG_ODDS[k])}</td><td>${EGG_HOURS[k]} h</td><td>${EGG_XP[k]} XP</td></tr>`).join('')}</table>
      <p class="fine">After ${EGG_SURE} rounds of 25 minutes or more without an egg, the next one is certain. You get a repeat only once you have every pet of that kind of egg. Eggs can’t be bought.</p></details>`;
}
