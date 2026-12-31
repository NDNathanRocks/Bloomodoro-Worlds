{
  const $ = id => document.getElementById(id);
  const TOTAL = 25 * 60, clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const pause = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
  const head = (n, css = '') => `<i class="head" style="background-image:url(art/face-${n}.png);${css}"></i>`;
  const bits = (x, y, tint) => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 6.283; return `<i class="bit" style="left:${x}px;top:${y}px;background:${tint[i % tint.length]};--x:${Math.round(Math.cos(a) * (70 + i % 4 * 28))}px;--y:${Math.round(Math.sin(a) * 60 + 30)}px;--r:${i * 47}deg;--d:${(i % 5) * 0.02}s"></i>`; }).join('');
  const hold = (p, css) => p >= 1 ? '' : btn(pause, css, 'pz'); // nothing left to pause once a round is over
  const btn = (label, css, cls = '') => `<span class="btn ${cls}" style="${css}">${label}</span>`;

  // Garden: five pictures of the real 3D world, from bud to open flower.
  const step = p => Math.min(4, Math.floor(p * 5)), pic = p => `art/scene-${p >= 1 ? 'done' : step(p)}.jpg`;
  const garden = {
    name: 'Your garden', about: 'A window into the world you are in. The bud opens in five steps while you focus.',
    lock: (p, t) => `<div class="la g"><img class="full" src="${pic(p)}" alt="Your character beside the flower"><b class="t abs" style="left:18px;top:20px">${t}</b><span class="s abs" style="left:18px;top:70px;width:150px">Finish chapter 4</span>${btn(pause, 'left:16px;bottom:14px', 'pz')}</div>`,
    small: (p, t) => `<img src="art/bloom-${step(p)}.png" alt="" style="width:${[74, 62, 50, 42, 38][step(p)]}px;margin:0 ${-[22, 16, 10, 6, 4][step(p)]}px"><span>${t}</span>`,
    big: (p, t) => `<img class="full" src="${pic(p)}" alt=""><b class="t abs" style="left:26px;top:26px">${t}</b><span class="s abs" style="left:26px;top:76px">Finish chapter 4</span>${hold(p, 'left:24px;bottom:16px')}${head('juniper', 'left:78px;bottom:21px')}${head('milo', 'left:106px;bottom:21px')}`,
    done: () => `<div class="la g"><img class="full" src="art/scene-done.jpg" alt="The flower fully open, petals in the air"><b class="t abs" style="left:18px;top:20px;font-size:28px">Round done</b><span class="s abs" style="left:18px;top:56px;width:150px">A new tulip grew</span>${btn('Take a break', 'left:16px;bottom:16px')}${bits(262, 34, ['#ffd1dc', '#fff', '#ffb3c7'])}</div>`,
  };
  // Flower: drawn by the phone itself, one petal for every twelfth of the round.
  const flower = (p, css, small) => { const n = Math.floor(p * 12 + 1e-6); return `<svg class="flower ${p >= 1 ? 'pop' : ''}" style="${css}" viewBox="-50 -50 100 100" role="img" aria-label="${n} of 12 petals open">${Array.from({ length: 12 }, (_, i) => `<ellipse cx="0" cy="-32" rx="${i % 2 ? 9.5 : 10.5}" ry="17" fill="${i < n ? (i % 2 ? '#ff6f93' : '#ff8fab') : small ? '#4b4050' : '#fff'}" transform="rotate(${i * 30})"/>`).join('')}<circle r="15" fill="#ffc83d"/></svg>`; };
  const one = {
    name: 'One flower', about: 'The quietest one. Twelve petals fill in one by one, so you can read the round at a glance.',
    lock: (p, t) => `<div class="la f"><b class="t abs" style="left:20px;top:18px;font-size:54px">${t}</b><span class="s abs" style="left:21px;top:76px">Finish chapter 4</span>${btn('Pause', 'left:18px;bottom:12px')}${flower(p, 'width:206px;height:206px;right:-14px;top:-23px')}</div>`,
    small: (p, t) => `${flower(p, '', true)}<span>${t}</span>`,
    big: (p, t) => `${flower(p, 'width:124px;height:124px;left:20px;top:18px', true)}<b class="t abs" style="left:166px;top:34px;font-size:54px">${t}</b><span class="s abs" style="left:168px;top:98px">Finish chapter 4</span>${hold(p, 'right:24px;top:58px')}`,
    done: () => `<div class="la f"><b class="t abs" style="left:20px;top:26px;font-size:28px">In full bloom</b><span class="s abs" style="left:21px;top:62px">25 minutes done</span>${btn('Take a break', 'left:18px;bottom:16px')}${flower(1, 'width:206px;height:206px;right:-14px;top:-23px')}${bits(300, 70, ['#ff6f93', '#ffc83d', '#fff'])}</div>`,
  };
  // Walk: everyone in the world heads for the same campfire, each at their own pace.
  const land = black => `<svg class="hill" viewBox="0 0 412 160" preserveAspectRatio="none" aria-hidden="true">${black ? '' : '<circle cx="216" cy="34" r="15" fill="#ffe9b0"/>'}<path d="M0 118C80 78 140 116 220 92S350 74 412 98V160H0Z" fill="${black ? '#2b2240' : '#5a4585'}"/><path d="M0 142C110 128 270 134 412 140V160H0Z" fill="#6aa572"/></svg><svg class="abs" style="right:12px;bottom:10px;width:52px" viewBox="0 0 52 44" aria-hidden="true"><path d="M8 38l36-7M8 31l36 7" stroke="#8a5a3b" stroke-width="6" stroke-linecap="round"/><path d="M26 2c4 10 13 13 10 23-2 7-18 7-20 0-2-8 7-10 10-23z" fill="#ff9a3d"/><path d="M26 15c2 6 6 7 5 12-2 4-9 4-10 0 0-5 4-6 5-12z" fill="#ffe08a"/></svg>`;
  const who = (n, x, extra = '', cls = '') => `<img class="who ${cls}" src="art/${n}.png" alt="" style="left:${x}%;${extra}">`;
  const walkers = p => who('milo-walk', 20 + p * 16) + who('juniper-walk', 35 + p * 46) + who('chick-walk', 3 + p * 66, '', 'pet') + who('sam-walk', 10 + p * 62);
  const walk = {
    name: 'The walk', about: 'You and your friends walk to the same campfire. Their steps are their own rounds, so you see who is close.',
    lock: (p, t) => `<div class="la w">${land()}<b class="t abs" style="left:20px;top:16px;font-size:42px">${t}</b><span class="s abs" style="left:21px;top:60px">Finish chapter 4</span>${btn(pause, 'right:14px;top:14px', 'pz')}${walkers(p)}</div>`,
    small: (p, t) => `${head('sam')}<span>${t}</span>`,
    big: (p, t) => `${land(true)}<b class="t abs" style="left:28px;top:20px;font-size:40px">${t}</b>${hold(p, 'right:22px;top:18px')}${walkers(p)}`,
    done: () => `<div class="la w">${land()}<b class="t abs" style="left:20px;top:16px;font-size:26px">You made it</b><span class="s abs" style="left:21px;top:46px">Juniper is here too</span>${btn('Take a break', 'right:14px;top:14px')}${who('milo-walk', 42)}${who('chick-walk', 57, '', 'pet')}${who('sam', 66, '', 'hop')}${who('juniper', 79, '', 'hop')}${bits(368, 100, ['#ffc83d', '#ff9a3d', '#ffe08a'])}</div>`,
  };

  const styles = [garden, one, walk], icons = `<div class="icons">${'<i></i>'.repeat(8)}</div>`;
  $('styles').innerHTML = styles.map((s, i) => `<section><h2>${s.name}</h2><p>${s.about}</p><div class="shots">${[['lock', 'Lock Screen'], ['done', 'Round finished'], ['small', 'Dynamic Island'], ['big', 'Dynamic Island, held open']].map(([k, label]) => `<figure><div class="ph ${k === 'lock' || k === 'done' ? 'low' : 'top'}" id="${k}${i}"></div><figcaption>${label}</figcaption></figure>`).join('')}</div></section>`).join('');
  let left = 0;
  function draw() {
    const p = Math.min(1, 1 - left / TOTAL), t = clock(Math.ceil(left)); $('left').textContent = t;
    styles.forEach((s, i) => {
      $('lock' + i).innerHTML = `<div class="clock">9:41</div>${p >= 1 ? s.done() : s.lock(p, t)}`;
      $('small' + i).innerHTML = `<div class="is sm">${s.small(p, p >= 1 ? 'Done' : t)}</div>${icons}`;
      $('big' + i).innerHTML = `<div class="is lg">${s.big(p, p >= 1 ? 'Done' : t)}</div>${icons}`;
    });
  }
  function finish() { styles.forEach((s, i) => { const e = $('done' + i); e.classList.remove('play'); e.innerHTML = `<div class="clock">10:06</div>${s.done()}`; void e.offsetWidth; e.classList.add('play'); }); }
  const set = v => { left = TOTAL * (1 - v / 100); draw(); };
  $('at').addEventListener('input', e => set(+e.target.value));
  $('again').addEventListener('click', () => { finish(); document.getElementById('done0').scrollIntoView({ block: 'center' }); });
  setInterval(() => { if (left > 0) { left = Math.max(0, left - 1); draw(); } }, 1000);
  set(58); finish();
}
