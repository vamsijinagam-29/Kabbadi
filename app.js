const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let pin = '', teams = [], scanner;

async function api(action, data = {}) {
  const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, pin, ...data }) });
  const j = await r.json();
  if (!r.ok) { alert(j.error); throw new Error(j.error); }
  return j;
}
async function login() {
  pin = $('pin').value;
  await load();
  $('login').hidden = true; $('app').hidden = false;
}
async function load() { teams = (await api('list')).teams; draw(); }
async function show(tab) {
  if (scanner) { await scanner.stop().catch(() => {}); scanner = null; }
  ['reg', 'list', 'scan'].forEach(x => $(x).hidden = x !== tab);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('detail').innerHTML = '';
  if (tab === 'list') load();
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => show(b.dataset.tab));

$('reg').onsubmit = async e => {
  e.preventDefault();
  const btn = e.target.querySelector('button'), d = Object.fromEntries(new FormData(e.target));
  d.players = d.players.split('\n');
  btn.disabled = true;
  try { const { team } = await api('register', d); e.target.reset(); ticket(team); }
  finally { btn.disabled = false; }
};
function ticket(t) {
  const link = `${location.origin}/ticket.html#${t.id}.${t.token}`;
  const msg = `${t.team} (${t.id}) is registered. Show this QR on 14/01/2027: ${link}`;
  $('detail').innerHTML = `<div class="ticket"><h2>${esc(t.team)}</h2><p>${t.id}</p><div id="qr"></div>
    <a href="https://wa.me/91${t.phone}?text=${encodeURIComponent(msg)}" target="_blank">Send ticket on WhatsApp</a></div>`;
  new QRCode($('qr'), { text: `${t.id}.${t.token}`, width: 240, height: 240 });
  $('detail').scrollIntoView();
}
function draw() {
  const q = $('search').value.toLowerCase();
  $('stats').textContent = `${teams.length} teams, ₹${teams.reduce((s, t) => s + t.amount, 0)} collected, ${teams.filter(t => t.checkedIn).length} checked in`;
  $('teams').innerHTML = teams.filter(t => `${t.team} ${t.id} ${t.phone}`.toLowerCase().includes(q)).map(t =>
    `<div class="team ${t.checkedIn ? 'in' : ''}"><b>${esc(t.team)}</b> (${t.id})<br>${esc(t.captain)}, ${t.phone}, ${t.mode}
    <button class="alt" onclick="openTeam('${t.id}')">Check-in details</button>
    <button class="alt" onclick="ticket(teams.find(x=>x.id==='${t.id}'))">Show QR</button>
    <button class="alt" onclick="remove('${t.id}')">Delete</button></div>`).join('') || '<p>No teams found.</p>';
}
async function remove(id) {
  if (!confirm(`Delete ${id}? This cannot be undone.`)) return;
  await api('delete', { id }); load();
}
async function openTeam(id, token) { detail((await api('scan', { id, token })).team); }
function detail(t) {
  const done = t.players.filter(p => p.verified).length;
  $('detail').innerHTML = `<div class="team ${t.checkedIn ? 'in' : ''}"><h2>${esc(t.team)}</h2><p>${t.id}, captain ${esc(t.captain)}</p>
    ${t.checkedIn ? `<p class="ok">Checked in at ${new Date(t.checkedIn).toLocaleString('en-IN')}</p>` : `<button onclick="checkin('${t.id}')">Confirm check-in</button>`}
    <p class="${done >= 7 ? 'ok' : 'bad'}">${done} of ${t.players.length} players verified (7 needed)</p>
    ${t.players.map((p, i) => `<label class="p"><input type="checkbox" ${p.verified ? 'checked' : ''} onchange="verify('${t.id}',${i},this.checked)">${esc(p.name)}</label>`).join('')}</div>`;
  $('detail').scrollIntoView();
}
async function checkin(id) { detail((await api('checkin', { id })).team); }
async function verify(id, index, value) { detail((await api('verify', { id, index, value })).team); }
async function startScan() {
  if (scanner) return;
  scanner = new Html5Qrcode('reader');
  try {
    await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, async text => {
      if (!scanner) return;
      const s = scanner; scanner = null;
      await s.stop();
      const [id, token] = text.split('.');
      if (!token) return alert('This is not a tournament QR code');
      openTeam(id, token);
    });
  } catch { scanner = null; alert('Camera did not start. Allow camera access, or type the team ID.'); }
}
function csv() {
  const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['ID', 'Team', 'Captain', 'Phone', 'Mode', 'Reference', 'Players', 'Verified', 'Checked in'],
    ...teams.map(t => [t.id, t.team, t.captain, t.phone, t.mode, t.ref, t.players.map(p => p.name).join('; '), t.players.filter(p => p.verified).length, t.checkedIn || ''])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = 'teams.csv'; a.click();
}
