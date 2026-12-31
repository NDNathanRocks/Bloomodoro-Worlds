// The owner's list of reports. The key is only kept until this tab is closed.
const $ = id => document.getElementById(id), msg = t => { $('msg').textContent = t; };
let key = sessionStorage.getItem('bloom.admin') || '';
async function api(body) {
  const r = await fetch('/api/admin/reports', { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'That didn’t work.'); return d;
}
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
async function load() {
  try {
    const { reports } = await api(); sessionStorage.setItem('bloom.admin', key); $('f').hidden = true; $('f').style.display = 'none';
    msg(reports.length ? `${reports.length} waiting, newest first.` : 'Nothing waiting. All clear.');
    $('list').replaceChildren(...reports.map(r => {
      const a = el('article'), acts = el('div', '', 'acts');
      a.append(el('b', `${r.name || 'Someone'} · ${r.kind === 'post' ? 'board post' : r.why || 'reported'}`), document.createElement('br'), el('small', new Date(r.at).toLocaleString()), el('pre', r.text || 'No recent messages.'));
      const act = (label, action, ask, cls) => { const b = el('button', label, cls); b.onclick = async () => { if (ask && !confirm(ask)) return; b.disabled = true; try { await api({ id: r.id, action }); await load(); } catch (e) { msg(e.message); b.disabled = false; } }; acts.append(b); };
      act('It’s fine', 'dismiss');
      if (r.post) act('Remove the post', 'remove');
      act('Close their account', 'ban', `Close ${r.name || 'this'} account for good and delete everything in it?`, 'bad');
      a.append(acts); return a;
    }));
  } catch (e) { sessionStorage.removeItem('bloom.admin'); $('f').hidden = false; $('f').style.display = ''; msg(e.message); }
}
$('f').onsubmit = e => { e.preventDefault(); key = $('k').value.trim(); load(); };
if (key) load();
