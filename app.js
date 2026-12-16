import * as L from './logic.js';

const KEY = 'passada.v2';
const OLD_KEY = 'maratona2027.v1';
const APP_VERSION = '2.1.0';

// ================= estado =================
function freshState() {
  return {
    version: 2,
    profile: { planStart: L.DEFAULTS.planStart, raceDate: L.DEFAULTS.raceDate, fcMax: L.DEFAULTS.fcMax, p5: null, p5TestId: null },
    goal: { nome: 'Maratona do Rio', data: L.DEFAULTS.raceDate, km: 42.195 },
    logs: {}, strength: {}, tests: [], extras: [],
    settings: { som: true, voz: true, vibrar: true, gelMin: 40 },
    lastBackup: null, createdAt: Date.now(),
  };
}
function normalize(s) {
  const f = freshState();
  const out = {
    ...f, ...s, version: 2,
    profile: { ...f.profile, ...(s.profile || {}) },
    settings: { ...f.settings, ...(s.settings || {}) },
    goal: s.goal || { ...f.goal, data: s.profile?.raceDate || f.goal.data },
    logs: s.logs || {}, strength: s.strength || {},
    tests: Array.isArray(s.tests) ? s.tests : [],
    extras: Array.isArray(s.extras) ? s.extras : [],
  };
  delete out.app; delete out.exportedAt;
  return out;
}
function loadState() {
  for (const k of [KEY, OLD_KEY]) {
    try {
      const s = JSON.parse(localStorage.getItem(k));
      if (s && (s.version === 1 || s.version === 2)) return normalize(s);
    } catch { /* ignora dado corrompido */ }
  }
  return freshState();
}
let state = loadState();
let weeks = L.buildWeeks(state.profile);
let saveError = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveError = false; }
  catch { saveError = true; }
}
save();
function rebuild() { weeks = L.buildWeeks(state.profile); }

const debugToday = new URLSearchParams(location.search).get('hoje');
const today = () => (debugToday && /^\d{4}-\d{2}-\d{2}$/.test(debugToday) ? debugToday : L.toISO(new Date()));

// ================= utilidades =================
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const km = (v) => L.fmtKm(v);
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dayMonth = (iso) => { const d = L.parseISO(iso); return `${d.getDate()} de ${MESES[d.getMonth()]}`; };
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let flash = null; // aviso que aparece uma vez no topo da próxima tela
function setFlash(text, kind = 'ok') { flash = { text, kind }; }

function findRun(key) {
  const m = /^w(\d+)-(ter|qui|dom)$/.exec(key || '');
  if (!m) return null;
  const w = weeks[Number(m[1]) - 1];
  if (!w) return null;
  return { w, run: L.weekRuns(w, state.profile).find((r) => r.key === key) };
}
const hasTimer = (run, w) => (run.kind === 'quinta' && w.tipo !== 'leve') || run.kind === 'longao' || run.kind === 'prova';
const runName = (run, w) => (run.kind === 'quinta' && w.tipo !== 'leve' ? w.texto : run.titulo);

function kmOf(n) {
  const w = weeks[n - 1];
  let s = L.weekPlanKm(n, state.logs);
  for (const x of state.extras) if (x.date >= w.start && x.date <= w.end) s += x.km || 0;
  return Math.round(s * 100) / 100;
}
function allRuns() {
  const out = [];
  for (const [key, l] of Object.entries(state.logs)) {
    const f = findRun(key);
    if (!f || l.status !== 'feito') continue;
    const easy = f.run.kind === 'leve' || f.run.kind === 'longao' || (f.run.kind === 'quinta' && f.w.tipo === 'leve');
    out.push({ ...l, key, titulo: runName(f.run, f.w), sem: f.w.n, easy });
  }
  for (const x of state.extras) {
    out.push({ ...x, key: `livre-${x.id}`, titulo: `Corrida livre · ${L.EXTRA_TYPES[x.tipo] || 'Outro'}`, easy: x.tipo === 'leve' || x.tipo === 'longo' });
  }
  return out.sort((a, b) => (a.date === b.date ? (a.savedAt || 0) - (b.savedAt || 0) : a.date < b.date ? -1 : 1));
}
function kmBetween(a, b) {
  return Math.round(allRuns().filter((r) => r.date >= a && r.date <= b).reduce((s, r) => s + (r.km || 0), 0) * 10) / 10;
}
function zoneLine(zone, offset) {
  const z = L.zoneById(zone);
  if (!z) return '';
  let pace;
  if (state.profile.p5) {
    const r = L.paceRange(zone, state.profile.p5);
    if (offset) { r[0] += offset[0]; r[1] += offset[1]; }
    pace = `<span class="pace">${L.fmtPace(r[0])}–${L.fmtPace(r[1])}/km</span>`;
  } else pace = '<span class="muted">ritmo após o teste de 5 km</span>';
  const fc = L.fcText(zone, state.profile.fcMax);
  return `<div class="target">${pace}${fc ? ` · <span class="fc">FC ${fc.replace(' a ', '–')}</span>` : ''}</div><div class="tiny muted">${esc(z.nome)}: ${esc(z.esforco.toLowerCase())}</div>`;
}

// ================= navegação =================
let navCount = 0;
let lastTab = 'hoje';
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  return { name: parts[0] || 'hoje', arg: parts.slice(1) };
}
function goBack(fallback = '#/hoje') {
  if (navCount > 0) history.back();
  else location.replace(fallback);
}
const TITLES = { hoje: 'Passada', plano: 'Plano', ritmos: 'Ritmos', progresso: 'Progresso', mais: 'Mais', treino: 'Treino', registrar: 'Registrar corrida', teste: 'Teste de 5 km' };
const SUB = new Set(['treino', 'registrar', 'teste']);
let currentKey = '';

function render() {
  const r = route();
  const VIEWS = { hoje: viewHoje, plano: viewPlano, ritmos: viewRitmos, progresso: viewProgresso, mais: viewMais, treino: viewTreino, registrar: viewRegistrar, teste: viewTeste };
  if (r.name === 'timer') { showTimerRoute(r.arg[0], r.arg[1]); return; }
  if (T && T.running) { // não deixa sair do cronômetro sem encerrar
    location.hash = T.hash;
    T.msg = 'Para sair, toque em Encerrar.';
    paintMsg();
    return;
  }
  closeTimerScreen();
  const name = VIEWS[r.name] ? r.name : 'hoje';
  const key = location.hash;
  const same = key === currentKey;
  const y = window.scrollY;
  currentKey = key;
  if (!SUB.has(name)) lastTab = name;
  $('#title').textContent = TITLES[name];
  $('#back').hidden = !SUB.has(name);
  document.title = name === 'hoje' ? 'Passada' : `${TITLES[name]} · Passada`;
  const g = state.goal;
  const d = g?.data ? L.diffDays(today(), g.data) : -1;
  $('#goal').innerHTML = name !== 'hoje' && d >= 0 ? (d === 0 ? '<b>hoje</b> é a prova' : `<b>${d}</b> ${d === 1 ? 'dia' : 'dias'}`) : '';
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === lastTab));
  let html = '';
  if (saveError) html += '<div class="notice">Não foi possível salvar no aparelho. Faça um backup em Mais.</div>';
  if (flash) { html += `<div class="notice ${flash.kind}" role="status">${flash.text}</div>`; flash = null; }
  $('#view').innerHTML = html + VIEWS[name](...r.arg);
  window.scrollTo(0, same ? y : 0);
  AFTER[name]?.(r.arg);
}
window.addEventListener('hashchange', () => { navCount++; render(); });

// ================= HOJE =================
function panelHtml(t, n) {
  const g = state.goal;
  const d = g?.data ? L.diffDays(t, g.data) : null;
  const goalLine = g?.nome ? `${esc(g.nome)} · ${g.data ? dayMonth(g.data) : ''}` : 'Sem prova-alvo';
  let count;
  if (d > 0) count = `<div class="num">${d}</div><span>${d === 1 ? 'dia' : 'dias'} para a prova</span>`;
  else if (d === 0) count = '<div class="num">Hoje</div><span>é dia de prova</span>';
  else count = '<div class="num">—</div><span><a href="#/mais" style="color:#fff">definir a próxima meta</a></span>';
  let facts;
  if (n >= 1 && n <= L.PLAN_WEEKS) {
    const w = weeks[n - 1];
    const done = kmOf(n);
    const pct = Math.min(100, Math.round((done / w.total) * 100));
    const sess = Object.entries(state.logs).filter(([k, l]) => l.status === 'feito' && findRun(k)).length;
    const leve = state.profile.p5 ? L.paceRange('leve', state.profile.p5) : null;
    facts = `
      <div class="fact"><div class="l">Semana</div><div class="v num">${n}<small> de 24</small></div><div class="s">${L.PHASES[w.fase].nome}${w.leve ? ', semana leve' : ''}</div></div>
      <div class="fact"><div class="l">Km na semana</div><div class="v num">${km(done)}<small> de ${km(w.total)}</small></div><div class="meter"><i style="width:${pct}%"></i></div></div>
      <div class="fact"><div class="l">Ritmo leve</div><div class="v num">${leve ? `${L.fmtPace(leve[0])}–${L.fmtPace(leve[1])}` : '—'}</div><div class="s">${leve ? 'min/km' : 'falta o teste de 5 km'}</div></div>
      <div class="fact"><div class="l">Plano</div><div class="v num">${sess}<small> de 72</small></div><div class="s">corridas feitas</div></div>`;
  } else {
    const last = allRuns().filter((r) => r.date <= t).pop();
    const best = L.bestTestP5(state.tests);
    facts = `
      <div class="fact"><div class="l">Km nesta semana</div><div class="v num">${km(kmBetween(L.mondayOf(t), t))}</div></div>
      <div class="fact"><div class="l">Km em 30 dias</div><div class="v num">${km(kmBetween(L.addDays(t, -29), t))}</div></div>
      <div class="fact"><div class="l">Última corrida</div><div class="v num">${last ? `${km(last.km)}<small> km</small>` : '—'}</div><div class="s">${last ? L.fmtDate(last.date) : ''}</div></div>
      <div class="fact"><div class="l">Melhor 5 km</div><div class="v num">${best ? L.fmtDuration(best * 5) : '—'}</div></div>`;
  }
  let next = '';
  const nx = nextRun(t, true);
  if (nx) {
    const when = nx.r.date === t ? 'Hoje' : nx.r.date < t ? 'Pendente' : `${L.WEEKDAY_NAMES[nx.r.dia]}, ${L.fmtDate(nx.r.date)}`;
    next = `<div class="next"><span>${when}: <b>${esc(runName(nx.r, nx.w))}</b>, ${km(nx.r.km)} km</span><a href="#/treino/${nx.r.key}">Abrir</a></div>`;
  }
  return `<section class="panel"><div class="goal-line">${goalLine}</div><div class="countdown">${count}</div><div class="facts">${facts}</div>${next}</section>`;
}

function alertsHtml(n, t) {
  const a = [];
  const w = weeks[n - 1];
  const add = (kind, title, text, btn = '') => a.push(`<div class="alert ${kind}"><h3>${title}</h3><p>${text}</p>${btn}</div>`);
  if (!state.profile.p5 && n <= L.PLAN_WEEKS) {
    add('info', 'Primeiro passo: teste de 5 km', 'Corra 5 km no máximo que aguentar (prova ou teste) e registre o tempo. Ele define todos os seus ritmos. O plano sugere fazer antes da semana 2; até lá, use a FC e a sensação de esforço.', '<a class="btn primary sm" href="#/teste">Registrar teste de 5 km</a>');
  }
  if (w && L.testDueWeek(n) && !state.tests.some((x) => x.date >= w.start && x.date <= w.end)) {
    add('info', 'Semana de teste de 5 km', `Faça no sábado, ${dayMonth(L.addDays(w.start, 5))}, bem descansado. Se o tempo melhorar, o app recalcula as zonas.`, '<a class="btn sm" href="#/teste">Registrar teste</a>');
  }
  if (w) {
    const va = L.volumeAlert(n, weeks, kmOf);
    if (va) add('danger', 'Volume subiu demais', `Esta semana já tem ${km(va.actual)} km, ${va.pct}% acima da semana ${va.m} (${km(va.prev)} km). O plano evita saltos maiores que uns 10% sobre a última semana normal. Segure os próximos treinos no que está na tabela, ou menos.`);
  }
  const runs = allRuns();
  if (L.effortAlert(runs, t)) add('warn', 'Cansaço acumulado', 'Seus 2 últimos treinos tiveram esforço 8 ou mais. Se o cansaço estiver fora do normal, tire um dia de descanso extra.');
  const pa = L.easyPaceAlert(runs, state.profile, t);
  if (pa) add('warn', 'Corrida leve rápida demais', `${pa.includes('pace') ? 'Suas últimas corridas leves ficaram no limite mais rápido da zona Leve.' : 'Sua FC média nas últimas corridas leves ficou acima da zona Leve.'} Volte para o meio da zona.`);
  if (w) {
    const mw = L.missedWeek(n, weeks, kmOf, t);
    if (mw) add('warn', `Semana ${mw} sem corridas`, 'Perdeu uma semana: não compense dobrando. Retome de onde estava, com calma.');
  }
  const hasData = Object.keys(state.logs).length + state.tests.length + state.extras.length > 0;
  if (hasData && Date.now() - (state.lastBackup || state.createdAt) > 7 * 864e5) {
    add('info', 'Hora do backup semanal', 'Os dados ficam só neste celular. Salve uma cópia no Drive ou no WhatsApp.', '<button class="btn sm" data-action="export-json">Fazer backup agora</button>');
  }
  return a.length ? `<div class="alerts">${a.join('')}</div>` : '';
}

function sessionBlock(run, w, opts = {}) {
  const t = today();
  const log = state.logs[run.key];
  const parts = L.sessionParts(run, w);
  const notes = [];
  const pending = !log && run.date < t;
  if (pending) {
    notes.push('Ficou para trás? Pode fazer hoje. Não compense dobrando: uma corrida por dia.');
    if (run.kind === 'quinta' && w.tipo !== 'leve' && ['sab', 'dom'].includes(L.weekdayOf(t))) {
      notes.push('<b>Atenção:</b> a sessão forte colada no longão cansa as pernas. Melhor fazer só os km em ritmo Leve, ou pular a sessão.');
    }
  }
  if (run.kind === 'longao' && run.date === '2027-01-10') notes.push('Se você correr o Treinão Bossa (10 km, 10/01), ele pode ser o longão desta semana, mas sem forçar: é semana leve.');
  if (run.kind === 'longao' && run.km >= 16) notes.push('Mais de ~90 min correndo: treine a alimentação (30 a 60 g de carboidrato por hora, gel ou isotônico, e água). Nada novo no dia da prova.');

  let status = '';
  if (log?.status === 'feito') status = '<div class="status done">Feito</div>';
  else if (log) status = '<div class="status skip">Marcado como não feito</div>';
  else if (pending) status = '<div class="status pend">Pendente</div>';

  let result = '';
  if (log?.status === 'feito') {
    const pace = log.km && log.timeSec ? `${L.fmtPace(log.timeSec / log.km)}/km` : '';
    result = `<div class="result"><div class="num">${km(log.km || 0)} km${log.timeSec ? ` · ${L.fmtDuration(log.timeSec)}` : ''}</div>
      <p class="small muted" style="margin-top:6px">${[L.fmtDate(log.date), pace && `ritmo ${pace}`, log.fc && `FC ${log.fc}`, log.effort && `esforço ${log.effort}/10`, log.aq && 'aqueceu', log.al && 'alongou'].filter(Boolean).join(' · ')}</p>
      ${log.notes ? `<p class="small" style="margin-top:6px">${esc(log.notes)}</p>` : ''}</div>`;
  }

  let actions;
  if (log?.status === 'feito') {
    actions = `<div class="actions"><a class="btn" href="#/timer/alongamento/${run.key}">Alongamento guiado</a><a class="btn" href="#/registrar/${run.key}">Editar registro</a></div>`;
  } else if (log) {
    actions = `<div class="actions"><button class="btn full" data-action="unskip" data-key="${run.key}">Desfazer</button></div>`;
  } else if (hasTimer(run, w)) {
    actions = `<div class="actions"><a class="btn primary full" href="#/timer/treino/${run.key}">Iniciar cronômetro</a>
      <a class="btn" href="#/registrar/${run.key}">Registrar feito</a><a class="btn" href="#/timer/aquecimento/${run.key}">Aquecimento guiado</a></div>`;
  } else {
    actions = `<div class="actions"><a class="btn primary full" href="#/registrar/${run.key}">Registrar treino feito</a>
      <a class="btn" href="#/timer/aquecimento/${run.key}">Aquecimento guiado</a><a class="btn" href="#/timer/alongamento/${run.key}">Alongamento guiado</a></div>`;
  }
  const links = [];
  if (!opts.detail) links.push(`<a class="link" href="#/treino/${run.key}">Como fazer, aquecimento e alongamento</a>`);
  if (!log) links.push(`<button class="link danger" data-action="skip" data-key="${run.key}" data-confirm="Confirmar: não fiz">Não fiz</button>`);

  return `<section class="block session">
    <div class="head"><div><div class="day">${L.WEEKDAY_NAMES[run.dia]}, ${L.fmtDate(run.date)} · semana ${w.n}</div><h2>${esc(runName(run, w))}</h2></div>
      <div class="km num">${km(run.km)}<small> km</small></div></div>
    ${status}
    <ul class="parts">${parts.map((p) => `<li><div class="t">${esc(p.txt)}</div>${p.zone ? zoneLine(p.zone, p.offset) : ''}${p.effort ? `<div class="tiny muted">${esc(p.effort)}</div>` : ''}</li>`).join('')}</ul>
    ${notes.map((x) => `<p class="note">${x}</p>`).join('')}
    ${result}${actions}
    ${links.length ? `<div class="links">${links.join('')}</div>` : ''}
  </section>`;
}

function strengthBlock(s) {
  const on = !!state.strength[s.key];
  return `<section class="block"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center">
    <div><div class="muted small">${L.WEEKDAY_NAMES[s.dia]}, ${L.fmtDate(s.date)}</div><h2>${esc(s.titulo)}</h2><p class="small muted" style="margin-top:4px">${esc(s.obs)}</p></div>
    <button class="check ${on ? 'on' : ''}" data-action="str" data-key="${s.key}" aria-pressed="${on}" aria-label="Musculação feita">${on ? CHECK : ''}</button></div></section>`;
}

function weekDays(w, t) {
  const runs = L.weekRuns(w, state.profile);
  const str = L.weekStrength(w);
  const byDay = { seg: str[0], ter: runs[0], qua: str[1], qui: runs[1], sex: null, sab: null, dom: runs[2] };
  const rows = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'].map((d, i) => {
    const date = L.addDays(w.start, i);
    const item = byDay[d];
    const cls = date === t ? 'today' : '';
    const dl = `<span class="d"><b>${L.WEEKDAY_NAMES[d].slice(0, 3)}</b>${L.fmtDate(date)}</span>`;
    if (!item) return `<li class="${cls}">${dl}<span class="w muted">Descanso${d === 'sab' && L.testDueWeek(w.n) ? ' · teste de 5 km' : ''}</span></li>`;
    if (item.kind) {
      const log = state.logs[item.key];
      const mark = log ? (log.status === 'feito' ? '<span class="mark done">feito</span>' : '<span class="mark skip">não fez</span>') : date < t ? '<span class="mark pend">pendente</span>' : '';
      return `<li class="${cls}">${dl}<a class="row-link" href="#/treino/${item.key}"><span class="w">${esc(item.kind === 'quinta' && w.tipo !== 'leve' ? L.QUINTA_TITLES[w.tipo] : item.titulo)}, ${km(item.km)} km</span>${mark}</a></li>`;
    }
    const on = !!state.strength[item.key];
    return `<li class="${cls}">${dl}<span class="w">${d === 'seg' ? 'Musculação' : 'Musculação ou descanso'}</span>
      <button class="check ${on ? 'on' : ''}" data-action="str" data-key="${item.key}" aria-pressed="${on}" aria-label="Musculação feita">${on ? CHECK : ''}</button></li>`;
  });
  return `<ul class="days">${rows.join('')}</ul>`;
}

function nextRun(t, includePending = false) {
  const cur = L.weekIndexFor(t, state.profile);
  for (const w of weeks) {
    for (const r of L.weekRuns(w, state.profile)) {
      if (state.logs[r.key]) continue;
      if (r.date >= t || (includePending && w.n === cur)) return { r, w };
    }
  }
  return null;
}

function viewHoje() {
  const t = today();
  const n = L.weekIndexFor(t, state.profile);
  let h = panelHtml(t, n);
  if (n === 0) {
    h += alertsHtml(1, t);
    h += `<section class="block"><h2>O plano começa em ${dayMonth(state.profile.planStart)}</h2><p class="muted" style="margin-top:6px">Aproveite para fazer o teste de 5 km e o check-up médico.</p></section>`;
  } else if (n > L.PLAN_WEEKS) {
    h += alertsHtml(n, t);
    h += `<section class="block"><h2>Plano de 24 semanas concluído</h2><p class="muted" style="margin-top:6px">Continue registrando suas corridas e defina a próxima meta em Mais.</p>
      <div class="actions"><a class="btn primary full" href="#/registrar/livre">Registrar corrida</a><a class="btn" href="#/progresso">Histórico</a><a class="btn" href="#/mais">Nova meta</a></div></section>`;
    return h;
  } else {
    const w = weeks[n - 1];
    const runs = L.weekRuns(w, state.profile);
    const str = L.weekStrength(w);
    h += alertsHtml(n, t);
    const todayRuns = runs.filter((r) => r.date === t);
    const todayStr = str.filter((s) => s.date === t);
    const pend = runs.filter((r) => r.date < t && !state.logs[r.key]);
    todayRuns.forEach((r) => { h += sessionBlock(r, w); });
    todayStr.forEach((s) => { h += strengthBlock(s); });
    if (!todayRuns.length && !todayStr.length) {
      const dow = L.weekdayOf(t);
      const rest = L.REST_DAYS[dow] || { titulo: 'Descanso', obs: '' };
      const test = dow === 'sab' && L.testDueWeek(n) && !state.tests.some((x) => x.date >= w.start && x.date <= w.end)
        ? '<p class="note"><b>Hoje é dia de teste de 5 km.</b> Bem descansado, no máximo que aguentar.</p><div class="actions"><a class="btn primary full" href="#/teste">Registrar teste</a></div>' : '';
      h += `<section class="block"><div class="muted small">Hoje</div><h2>${rest.titulo}</h2><p class="small muted" style="margin-top:4px">${esc(rest.obs)}</p>${test}</section>`;
    }
    pend.forEach((r) => { h += sessionBlock(r, w); });
    if (!todayRuns.some((r) => !state.logs[r.key]) && !pend.length) {
      const nx = nextRun(t);
      if (nx) h += sessionBlock(nx.r, nx.w);
    }
    h += `<section class="block"><h2>Semana ${n}</h2>${weekDays(w, t)}</section>`;
  }
  h += '<section class="block"><a class="btn block" href="#/registrar/livre">Registrar corrida fora do plano</a></section>';
  return h;
}

// ================= TREINO (detalhe) =================
function viewTreino(key) {
  const f = findRun(key);
  if (!f) return '<p class="empty">Treino não encontrado.</p>';
  const { run, w } = f;
  const tx = L.sessionTexts(run, w);
  const warm = L.warmupRoutine(run, w);
  const str = L.stretchRoutine(run, w);
  const list = (r) => `<ol class="plain">${r.passos.map((k) => { const e = L.exercise(k); return `<li><b>${esc(e.nome)}</b>, ${e.dur} s. <span class="muted">${esc(e.dica)}</span></li>`; }).join('')}${r.depoisDoAquecimento ? `<li><b>Depois de correr os 2 km:</b> ${esc(r.depoisDoAquecimento)}</li>` : ''}</ol>`;
  return `${sessionBlock(run, w, { detail: true })}
    <section class="block"><h2>Como fazer</h2><p>${esc(tx.como)}</p><p class="muted" style="margin-top:8px">${esc(tx.para)}</p></section>
    <section class="block"><h2>Antes: ${esc(warm.titulo.toLowerCase())}, ~${Math.round(L.routineSeconds(warm) / 60)} min</h2><p class="small muted">${esc(warm.nota)}</p>${list(warm)}
      <a class="btn block" href="#/timer/aquecimento/${key}">Aquecimento guiado</a></section>
    <section class="block"><h2>Depois: ${esc(str.titulo.toLowerCase())}, ~${Math.round(L.routineSeconds(str) / 60)} min</h2><p class="small muted">${esc(str.nota)}</p>${list(str)}
      <a class="btn block" href="#/timer/alongamento/${key}">Alongamento guiado</a></section>`;
}

// ================= PLANO =================
let openWeek = null;
function viewPlano() {
  const t = today();
  const cur = L.weekIndexFor(t, state.profile);
  if (openWeek === null) openWeek = Math.min(Math.max(cur, 1), L.PLAN_WEEKS);
  let h = `<div class="legend"><span><i class="sw ph-base"></i>Base + VO2, 1 a 12</span><span><i class="sw ph-especifica"></i>Específica, 13 a 21</span><span><i class="sw ph-polimento"></i>Polimento, 22 a 24</span><span>Listrada: semana leve</span></div><ul class="weeks">`;
  for (const w of weeks) {
    const done = kmOf(w.n);
    const isOpen = openWeek === w.n;
    const doneN = L.weekDoneCount(w.n, state.logs);
    h += `<li id="week-${w.n}" class="wk ${w.n === cur ? 'current' : ''} ${w.leve ? 'light' : ''}">
      <button data-action="week-toggle" data-n="${w.n}" aria-expanded="${isOpen}">
        <span class="n num">${w.n}</span>
        <span><span class="t">${esc(w.race ? `Bem leve. Prova em ${L.fmtDate(state.profile.raceDate)}` : w.texto)}</span>
          <span class="sub" style="display:block"><i class="sw ph-${w.fase}"></i>${L.fmtDate(w.start)} a ${L.fmtDate(w.end)}${w.n === cur ? ' · agora' : ''}${L.testDueWeek(w.n) ? ' · teste de 5 km' : ''}${doneN ? ` · ${doneN} de 3 feitas` : ''}</span></span>
        <span class="tot"><span class="num">${km(w.total)}</span><span>${done ? `${km(done)} feitos` : 'km'}</span></span>
      </button>
      ${isOpen ? weekDetail(w, t) : ''}</li>`;
  }
  return `${h}</ul>`;
}
function weekDetail(w, t) {
  return `<div class="detail"><div class="kms"><span><b>${km(w.ter)}</b>terça</span><span><b>${km(w.qui)}</b>quinta</span><span><b>${km(w.longao)}</b>${w.race ? 'prova' : 'longão'}</span></div>
    ${weekDays(w, t)}<p class="tiny muted" style="margin-top:8px">${esc(L.PHASES[w.fase].foco)} Mantém: ${esc(L.PHASES[w.fase].mantem.toLowerCase())}</p></div>`;
}

// ================= RITMOS =================
let calcSec;
let p5Offer = null;
function zonesTable(p5, fcMax) {
  return `<table class="zones"><tbody>${L.ZONES.map((z) => {
    const r = p5 ? L.paceRange(z.id, p5) : null;
    return `<tr><td><b>${esc(z.nome)}</b><span class="tiny muted">${esc(z.esforco)} ${esc(z.onde)}.</span></td>
      <td class="pace">${r ? `${L.fmtPace(r[0])}–${L.fmtPace(r[1])}` : '—'}</td><td class="fc">${esc((L.fcText(z.id, fcMax) || '—').replace(' a ', '–'))}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function zonesOut(sec, fcMax) {
  const p5 = sec ? sec / 5 : null;
  return `${p5 ? `<p class="calc-line" style="margin-top:0">P5 = ${L.fmtDuration(sec)} ÷ 5 = <b>${L.fmtPace(p5)}/km</b></p>` : ''}${zonesTable(p5, fcMax)}
    <p class="tiny muted" style="margin-top:8px">As faixas são aproximações: o esforço percebido manda. Se o ritmo não combina com a sensação descrita, siga a sensação.</p>`;
}
function viewRitmos() {
  const p = state.profile;
  const sorted = [...state.tests].sort((a, b) => (a.date < b.date ? 1 : -1));
  const active = state.tests.find((x) => x.id === p.p5TestId);
  if (calcSec === undefined) calcSec = p.p5 ? Math.round(p.p5 * 5) : null;
  const nextTests = L.TEST_WEEKS.map((n) => weeks[n - 1]).filter((w) => L.addDays(w.start, 5) >= today());
  let offer = '';
  const x = p5Offer && state.tests.find((tt) => tt.id === p5Offer);
  if (x) {
    offer = `<section class="block" style="background:var(--surface)"><h2>Você melhorou ${L.fmtDuration(Math.round((p.p5 - x.p5) * 5))} nos 5 km</h2>
      <p style="margin-top:6px">Novo P5: <b>${L.fmtPace(x.p5)}/km</b> (antes ${L.fmtPace(p.p5)}/km). O plano recomenda recalcular as zonas.</p>
      <div class="actions"><button class="btn primary" data-action="p5-apply" data-id="${x.id}">Atualizar zonas</button><button class="btn" data-action="p5-keep">Manter as atuais</button></div></section>`;
  }
  return `${offer}
  <section class="block">
    <div class="muted small">Seu P5, o ritmo de prova de 5 km</div>
    ${p.p5 ? `<div class="num" style="font-size:64px;margin:6px 0 4px;color:var(--lime)">${L.fmtPace(p.p5)}<span style="font-size:22px;color:var(--muted)"> /km</span></div><p class="muted">5 km em ${L.fmtDuration(p.p5 * 5)}${active ? `, ${active.tipo} de ${L.fmtDate(active.date)}` : ''}</p>`
      : '<h2 style="margin-top:6px">Ainda sem teste</h2><p class="muted" style="margin-top:4px">Corra 5 km no máximo que aguentar e registre. Todos os ritmos partem daí.</p>'}
    <a class="btn primary block" style="margin-top:14px" href="#/teste">Registrar teste de 5 km</a>
  </section>
  <section class="block">
    <h2>Calculadora de zonas</h2>
    <p class="small muted" style="margin:-6px 0 12px">Digite um tempo de 5 km para ver as zonas. É só simulação; para valer, registre como teste.</p>
    <div class="trio">
      <label><input id="calc-m" type="number" inputmode="numeric" min="10" max="60" placeholder="25" value="${calcSec ? Math.floor(calcSec / 60) : ''}" aria-label="Minutos do 5 km"><small>min</small></label>
      <label><input id="calc-s" type="number" inputmode="numeric" min="0" max="59" placeholder="00" value="${calcSec ? calcSec % 60 : ''}" aria-label="Segundos do 5 km"><small>s</small></label>
      <label><input id="fcmax" type="number" inputmode="numeric" min="120" max="230" value="${p.fcMax}" aria-label="FC máxima"><small>FC máx</small></label>
    </div>
    <p class="tiny muted" style="margin:8px 0 14px">FC máx estimada pela fórmula de Tanaka (193 bpm). A real pode variar uns 10 bpm; o ideal é medir no check-up.</p>
    <div id="calc-out">${zonesOut(calcSec, p.fcMax)}</div>
  </section>
  <section class="block">
    <h2>Testes de 5 km</h2>
    ${sorted.length ? `<ul class="list">${sorted.map((tt, i) => {
      const prev = sorted[i + 1];
      const delta = prev ? tt.timeSec - prev.timeSec : null;
      return `<li><div class="row"><div><span class="num">${L.fmtDuration(tt.timeSec)}</span> <span class="muted small">P5 ${L.fmtPace(tt.p5)}/km</span>
        <div class="tiny muted">${L.fmtDateLong(tt.date)}, ${esc(tt.tipo)}${tt.id === p.p5TestId ? ' · zonas atuais' : ''}</div></div>
        <div style="display:flex;gap:12px;align-items:center">${delta !== null ? `<span class="${delta < 0 ? 'good' : delta > 0 ? 'bad' : 'muted'}">${delta < 0 ? '−' : delta > 0 ? '+' : ''}${L.fmtDuration(Math.abs(delta))}</span>` : ''}
        <button class="link danger" data-action="test-del" data-id="${tt.id}" data-confirm="Apagar?">Apagar</button></div></div></li>`;
    }).join('')}</ul>` : '<p class="muted">Nenhum teste ainda.</p>'}
    ${nextTests.length ? `<p class="tiny muted" style="margin-top:10px">Próximos testes: ${nextTests.map((w) => `semana ${w.n} (sábado ${L.fmtDate(L.addDays(w.start, 5))})`).join(', ')}. Melhorou: recalcule as zonas. Não melhorou: mantenha.</p>` : ''}
  </section>`;
}

// ================= PROGRESSO =================
let showAllHistory = false;
function stats(t) {
  let sessDone = 0, kmPlannedToDate = 0, kmDoneToDate = 0;
  for (const w of weeks) {
    for (const r of L.weekRuns(w, state.profile)) {
      const l = state.logs[r.key];
      if (r.date <= t) kmPlannedToDate += r.km;
      if (l?.status === 'feito') { sessDone++; if (r.date <= t) kmDoneToDate += l.km || 0; }
    }
  }
  const runs = allRuns();
  return {
    sessDone, kmPlannedToDate, kmDoneToDate, runs,
    kmTotal: runs.reduce((s, r) => s + (r.km || 0), 0),
    longest: runs.reduce((m, r) => Math.max(m, r.km || 0), 0),
    strengthDone: Object.keys(state.strength).length,
  };
}
function chartSvg(t) {
  const cur = L.weekIndexFor(t, state.profile);
  const W = 380, H = 200, left = 26, bottom = 22, top = 8, maxV = 55;
  const cw = (W - left - 4) / L.PLAN_WEEKS;
  const y = (v) => top + (H - top - bottom) * (1 - Math.min(v, maxV) / maxV);
  let g = '';
  for (const v of [10, 20, 30, 40, 50]) g += `<line x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#36275a"/><text x="${left - 5}" y="${y(v) + 4}" font-size="11" fill="#a89bc9" text-anchor="end">${v}</text>`;
  for (const w of weeks) {
    const x = left + (w.n - 1) * cw;
    const actual = kmOf(w.n);
    if (w.n === cur) g += `<rect x="${x}" y="${top}" width="${cw}" height="${y(0) - top}" fill="#6d4aff" fill-opacity=".22" rx="3"/>`;
    g += `<rect x="${x + cw * 0.12}" y="${y(w.total)}" width="${cw * 0.76}" height="${y(0) - y(w.total)}" rx="2" fill="#2a1c47"/>`;
    if (actual) g += `<rect x="${x + cw * 0.27}" y="${y(actual)}" width="${cw * 0.46}" height="${y(0) - y(actual)}" rx="2" fill="#d9f65c"/>`;
    if ([1, 4, 8, 12, 16, 20, 24].includes(w.n)) g += `<text x="${x + cw / 2}" y="${H - 5}" font-size="11" fill="${w.n === cur ? '#d9f65c' : '#a89bc9'}" text-anchor="middle">${w.n}</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Km por semana: planejado e feito">${g}</svg>`;
}
function viewProgresso() {
  const t = today();
  const s = stats(t);
  const pctSess = Math.round((s.sessDone / 72) * 100);
  const pctKm = s.kmPlannedToDate ? Math.min(100, Math.round((s.kmDoneToDate / s.kmPlannedToDate) * 100)) : 0;
  const best = L.bestTestP5(state.tests);
  const hist = [...s.runs].reverse();
  const shown = showAllHistory ? hist : hist.slice(0, 12);
  return `
  <section class="block"><div class="figs">
    <div class="fig"><div class="num">${pctSess}%</div><div class="l">do plano: ${s.sessDone} de 72 corridas</div><div class="meter"><i style="width:${pctSess}%"></i></div></div>
    <div class="fig"><div class="num">${km(s.kmDoneToDate)}</div><div class="l">km de ${km(s.kmPlannedToDate)} previstos até hoje</div><div class="meter"><i style="width:${pctKm}%"></i></div></div>
    <div class="fig"><div class="num">${s.longest ? km(s.longest) : '—'}</div><div class="l">km na corrida mais longa</div></div>
    <div class="fig"><div class="num">${km(Math.round(s.kmTotal))}</div><div class="l">km no total, com corridas livres</div></div>
    <div class="fig"><div class="num">${best ? L.fmtDuration(best * 5) : '—'}</div><div class="l">melhor 5 km</div></div>
    <div class="fig"><div class="num">${s.strengthDone}</div><div class="l">musculações marcadas</div></div>
  </div></section>
  <section class="block chart"><h2>Km por semana do plano</h2>${chartSvg(t)}
    <div class="key"><span><i class="sw" style="background:#2a1c47"></i>Planejado</span><span><i class="sw" style="background:#d9f65c"></i>Feito</span><span><i class="sw" style="background:#6d4aff;opacity:.5"></i>Semana atual</span></div></section>
  <section class="block"><h2>Histórico</h2>
    ${hist.length ? `<ul class="list">${shown.map((r) => `<li><a href="#/registrar/${r.key}"><div><div>${esc(r.titulo)}</div><div class="tiny muted">${L.fmtDateLong(r.date)}${r.timeSec ? ` · ${L.fmtDuration(r.timeSec)}` : ''}${r.km && r.timeSec ? ` · ${L.fmtPace(r.timeSec / r.km)}/km` : ''}</div></div><span class="num">${km(r.km || 0)}<span class="tiny muted"> km</span></span></a></li>`).join('')}</ul>
      ${hist.length > 12 && !showAllHistory ? `<button class="link" data-action="history-all">Mostrar todas (${hist.length})</button>` : ''}` : '<p class="muted">Nenhuma corrida registrada ainda.</p>'}
    <a class="btn block" style="margin-top:14px" href="#/registrar/livre">Registrar corrida fora do plano</a></section>`;
}

// ================= MAIS =================
let installPrompt = null;
let importPending = null;
let voiceSource = 'verificando';
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (route().name === 'mais') render(); });

function viewMais() {
  const p = state.profile, st = state.settings, g = state.goal || {};
  const standalone = matchMedia('(display-mode: standalone)').matches;
  return `
  ${!standalone ? `<section class="block"><h2>Instalar no celular</h2>
    ${installPrompt ? '<button class="btn primary block" data-action="install">Instalar o Passada</button>'
      : '<p class="small muted">No Chrome do Android: menu ⋮, depois <b>Instalar app</b> (ou "Adicionar à tela inicial"). Instalado, funciona sem internet.</p>'}</section>` : ''}

  <section class="block"><h2>Meta</h2>
    <p class="small muted" style="margin:-6px 0 12px">A prova que aparece no painel. Troque quando tiver uma nova, como a Meia do Rio.</p>
    <label class="field"><span>Nome da prova</span><input id="goal-nome" value="${esc(g.nome || '')}" placeholder="Ex.: Meia do Rio"></label>
    <div class="trio" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)">
      <label class="field"><span>Data</span><input id="goal-data" type="date" value="${g.data || ''}"></label>
      <label class="field"><span>Distância (km)</span><input id="goal-km" inputmode="decimal" value="${g.km ? String(g.km).replace('.', ',') : ''}"></label>
    </div>
    <button class="btn block" data-action="goal-save">Salvar meta</button></section>

  <section class="block"><h2>Plano de 24 semanas</h2>
    <p class="small muted" style="margin:-6px 0 12px">Mudar a data da prova do plano reescala as 24 semanas; as fases continuam iguais e os registros ficam ligados ao número da semana.</p>
    <label class="field"><span>Data da prova do plano</span><input id="race-date" type="date" value="${p.raceDate}"></label>
    <p class="small muted" id="race-preview" style="margin:-4px 0 12px">O plano começa em ${L.fmtDateLong(p.planStart)}.</p>
    <button class="btn block" data-action="reschedule" data-confirm="Toque de novo para reescalar">Reescalar plano</button></section>

  <section class="block"><h2>Cronômetro e voz</h2>
    <label class="toggle"><span>Bipes</span><input type="checkbox" data-setting="som" ${st.som ? 'checked' : ''}></label>
    <label class="toggle"><span>Voz</span><input type="checkbox" data-setting="voz" ${st.voz ? 'checked' : ''}></label>
    <label class="toggle"><span>Vibração</span><input type="checkbox" data-setting="vibrar" ${st.vibrar ? 'checked' : ''}></label>
    <label class="field" style="margin-top:14px"><span>Lembrete de água e gel no longão, em minutos (0 desliga)</span><input id="gel-min" type="number" inputmode="numeric" min="0" max="120" value="${st.gelMin}"></label>
    <p class="small muted">Voz em uso: <b id="voice-src">${esc(voiceSource)}</b>.</p>
    <button class="btn block" style="margin-top:10px" data-action="voice-test">Testar a voz</button>
    <p class="tiny muted" style="margin-top:10px">Durante o treino, deixe o app aberto: a tela fica acesa sozinha. Pode usar o Strava ao mesmo tempo.</p></section>

  <section class="block"><h2>Backup</h2>
    <p class="small muted" style="margin:-6px 0 12px">Tudo fica só neste celular. Último backup: <b>${state.lastBackup ? L.fmtDateLong(L.toISO(new Date(state.lastBackup))) : 'nunca'}</b>.</p>
    ${importPending ? `<div class="alert info" style="margin-bottom:12px"><h3>Restaurar este backup?</h3><p>Substitui todos os dados atuais pelos do backup de ${esc(importPending.when)} (${importPending.count} registros).</p>
      <div class="actions"><button class="btn primary" data-action="import-ok">Restaurar</button><button class="btn" data-action="import-cancel">Cancelar</button></div></div>` : ''}
    <div class="actions" style="margin-top:0"><button class="btn primary full" data-action="export-json">Salvar backup completo</button>
      <button class="btn" data-action="export-csv">Exportar CSV</button><button class="btn" data-action="import">Restaurar backup</button></div>
    <input id="import-file" type="file" accept=".json,application/json" hidden></section>

  <section class="block"><h2>Sobre o plano</h2>
    <details><summary>Aviso importante</summary><div><p>Os ritmos e a progressão são um plano genérico e aproximado, feito sem avaliação presencial. Faça um check-up médico (incluindo coração) antes de aumentar o volume e treinos fortes. <b>Dor que muda a passada: pare.</b> Perdeu uma semana: não compense dobrando, retome de onde estava.</p>
      <p class="muted" style="margin-top:8px">O aquecimento e o alongamento são rotinas genéricas, que não vêm do PDF. Se tiver treinador ou fisioterapeuta, mostre para eles.</p></div></details>
    <details><summary>Estrutura da semana</summary><div><ul class="plain">
      <li><b>Segunda:</b> musculação (peito e parte superior). Não afeta a corrida.</li>
      <li><b>Terça:</b> corrida leve, ritmo de conversa.</li>
      <li><b>Quarta:</b> musculação ou descanso. Perna só leve, nunca pesado perto da quinta.</li>
      <li><b>Quinta:</b> sessão forte. 2 km de aquecimento, sessão e trote até fechar a distância.</li>
      <li><b>Sexta:</b> descanso ou mobilidade/musculação leve superior.</li>
      <li><b>Sábado:</b> descanso, ou musculação leve sem perna. Durma bem.</li>
      <li><b>Domingo:</b> longão, devagar. É o treino mais importante do plano.</li></ul></div></details>
    <details><summary>Fases e ritmos</summary><div>${Object.entries(L.PHASES).map(([k, f]) => `<p style="margin-bottom:10px"><i class="sw ph-${k}"></i><b>${f.nome}.</b> ${esc(f.foco)} Mantém: ${esc(f.mantem.toLowerCase())} Sobe: ${esc(f.sobe.toLowerCase())}</p>`).join('')}</div></details>
    <details><summary>Regras de segurança</summary><div><ul class="plain">
      <li><b>Teste de 5 km:</b> o primeiro define o P5. Repita nas semanas 8, 12 e 16 (sábado, descansado).</li>
      <li><b>Volume:</b> evite subir mais de uns 10% sobre a última semana normal.</li>
      <li><b>Ritmo:</b> corrida leve sempre no limite rápido ou FC alta: volte para o meio da zona.</li>
      <li><b>Cansaço:</b> dois dias seguidos de cansaço fora do normal, tire um dia de descanso.</li></ul></div></details>
    <details><summary>Tênis</summary><div><ul class="plain">
      <li><b>Terça e longões:</b> tênis de rodagem com amortecimento (sugestão: Olympikus Corre 4; alternativa Asics Novablast 5).</li>
      <li><b>Quinta e provas curtas:</b> Fila KR7 Pro.</li>
      <li><b>Dia da maratona:</b> o que passar melhor em 2 ou 3 longões de 25 km ou mais, sem bolha nem dor.</li></ul></div></details>
    <details><summary>Estratégia do dia da prova</summary><div><p>${esc(L.TEXTS.prova.como)}</p><p class="muted" style="margin-top:8px">${esc(L.TEXTS.prova.para)}</p></div></details>
  </section>

  <section class="block"><h2>Apagar dados</h2><p class="small muted" style="margin:-6px 0 12px">Apaga treinos, testes e configurações deste celular. Faça um backup antes.</p>
    <button class="btn danger block" data-action="reset" data-confirm="Toque de novo para apagar tudo">Apagar todos os dados</button></section>
  <p class="foot">Passada ${APP_VERSION} · funciona offline</p>`;
}

// ================= REGISTRAR =================
let prefill = null; // { key, timeSec } vindo do cronômetro
const pendingFlags = {};
function trio(idp, sec) {
  const h = sec ? Math.floor(sec / 3600) : '', m = sec ? Math.floor((sec % 3600) / 60) : '', s = sec ? sec % 60 : '';
  return `<div class="trio">
    <label><input id="${idp}-h" type="number" inputmode="numeric" min="0" max="9" placeholder="0" value="${h}" aria-label="Horas"><small>h</small></label>
    <label><input id="${idp}-m" type="number" inputmode="numeric" min="0" max="59" placeholder="00" value="${m}" aria-label="Minutos"><small>min</small></label>
    <label><input id="${idp}-s" type="number" inputmode="numeric" min="0" max="59" placeholder="00" value="${s}" aria-label="Segundos"><small>s</small></label></div>`;
}
function readTrio(idp) {
  const v = (id) => Number($(`#${idp}-${id}`)?.value || 0);
  const sec = v('h') * 3600 + v('m') * 60 + v('s');
  return sec > 0 ? sec : null;
}
function viewRegistrar(key) {
  const t = today();
  const plan = findRun(key);
  let log, head, planned = null;
  if (plan) {
    log = state.logs[key]?.status === 'feito' ? state.logs[key] : {};
    planned = plan.run.km;
    head = `<h2>${esc(runName(plan.run, plan.w))}</h2><p class="muted small" style="margin-top:4px">Semana ${plan.w.n} · planejado ${km(plan.run.km)} km para ${L.WEEKDAY_NAMES[plan.run.dia].toLowerCase()}, ${L.fmtDate(plan.run.date)}</p>`;
  } else if (key === 'livre' || key?.startsWith('livre-')) {
    const extra = key === 'livre' ? null : state.extras.find((x) => `livre-${x.id}` === key);
    if (key !== 'livre' && !extra) return '<p class="empty">Registro não encontrado.</p>';
    log = extra || {};
    head = `<h2>${extra ? 'Corrida fora do plano' : 'Nova corrida fora do plano'}</h2><p class="muted small" style="margin-top:4px">Conta no km da semana e no histórico.</p>`;
  } else return '<p class="empty">Treino não encontrado.</p>';
  const flags = pendingFlags[key] || {};
  const timeSec = log.timeSec || (prefill?.key === key ? prefill.timeSec : null);
  const effort = log.effort || 0;
  const exists = !!log.date;
  return `<form class="block" data-form="log" data-key="${esc(key)}">
    ${head}
    <div style="height:16px"></div>
    ${!plan ? `<label class="field"><span>Tipo</span><select name="tipo">${Object.entries(L.EXTRA_TYPES).map(([k, v]) => `<option value="${k}" ${log.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
    <label class="field"><span>Data em que fez</span><input name="date" type="date" value="${log.date || t}" max="${t}" required></label>
    <label class="field"><span>Km reais</span><input name="km" id="log-km" inputmode="decimal" value="${log.km ? String(log.km).replace('.', ',') : planned ? String(planned).replace('.', ',') : ''}" required></label>
    <div class="field"><span>Tempo total</span>${trio('log', timeSec)}</div>
    <p class="calc-line" id="log-pace"></p>
    <label class="field"><span>FC média (opcional)</span><input name="fc" type="number" inputmode="numeric" min="60" max="230" value="${log.fc || ''}" placeholder="bpm"></label>
    <div class="field"><span>Esforço percebido</span>
      <div class="effort" role="radiogroup" aria-label="Esforço de 1 a 10">${Array.from({ length: 10 }, (_, i) => `<button type="button" role="radio" aria-checked="${effort === i + 1}" class="${effort === i + 1 ? 'on' : ''}" data-action="effort" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>
      <div class="scale"><span>1, muito fácil</span><span>10, máximo</span></div>
      <input type="hidden" name="effort" value="${effort || ''}"></div>
    <label class="toggle"><span>Fiz o aquecimento</span><input type="checkbox" name="aq" ${log.aq || flags.aq ? 'checked' : ''}></label>
    <label class="toggle"><span>Fiz o alongamento</span><input type="checkbox" name="al" ${log.al || flags.al ? 'checked' : ''}></label>
    <label class="field" style="margin-top:14px"><span>Observações</span><textarea name="notes" placeholder="Como se sentiu, dores, clima, tênis">${esc(log.notes || '')}</textarea></label>
    <div class="actions"><button class="btn primary full" type="submit">Salvar</button>
      <button class="btn ${exists ? '' : 'full'}" type="button" data-action="back">Cancelar</button>
      ${exists ? `<button class="btn danger" type="button" data-action="log-del" data-key="${esc(key)}" data-confirm="Confirmar">Apagar registro</button>` : ''}</div>
  </form>`;
}
function updatePace() {
  const out = $('#log-pace');
  if (!out) return;
  const k = L.parseKm($('#log-km')?.value);
  const sec = readTrio('log');
  out.innerHTML = k && sec ? `Ritmo médio: <b>${L.fmtPace(sec / k)}/km</b>` : 'O ritmo médio é calculado sozinho.';
}
function saveLog(form) {
  const key = form.dataset.key;
  const fd = new FormData(form);
  const kmv = L.parseKm(fd.get('km'));
  if (!kmv) { $('#log-km').focus(); $('#log-pace').innerHTML = '<b style="color:var(--coral)">Informe os km reais.</b>'; return; }
  const data = {
    date: fd.get('date') || today(), km: kmv, timeSec: readTrio('log'),
    fc: Number(fd.get('fc')) || null, effort: Number(fd.get('effort')) || null,
    aq: fd.get('aq') === 'on', al: fd.get('al') === 'on',
    notes: String(fd.get('notes') || '').trim(), savedAt: Date.now(),
  };
  let weekN = null;
  const plan = findRun(key);
  if (plan) {
    state.logs[key] = { status: 'feito', ...data };
    weekN = plan.w.n;
  } else {
    data.tipo = fd.get('tipo') || 'outro';
    const ex = state.extras.find((x) => `livre-${x.id}` === key);
    if (ex) Object.assign(ex, data);
    else state.extras.push({ id: Date.now().toString(36), ...data });
    const n = L.weekIndexFor(data.date, state.profile);
    weekN = n >= 1 && n <= L.PLAN_WEEKS ? n : null;
  }
  delete pendingFlags[key];
  prefill = null;
  save();
  const va = weekN ? L.volumeAlert(weekN, weeks, kmOf) : null;
  if (key === 'w24-dom') setFlash('<b>Maratona concluída.</b> Parabéns! Defina a próxima meta em Mais quando quiser.');
  else if (va) setFlash(`Treino salvo. <b>Atenção:</b> o volume da semana está ${va.pct}% acima da semana ${va.m}.`, '');
  else setFlash('Treino salvo.');
  goBack();
}

// ================= TESTE =================
function viewTeste() {
  return `<form class="block" data-form="test">
    <p class="muted" style="margin-bottom:16px">No máximo que aguentar. O tempo define o P5 e todas as zonas.</p>
    <label class="field"><span>Data</span><input name="date" type="date" value="${today()}" max="${today()}" required></label>
    <div class="field"><span>Tempo dos 5 km</span>${trio('test', null)}</div>
    <p class="calc-line" id="test-msg"></p>
    <label class="field"><span>Tipo</span><select name="tipo"><option value="teste">Teste, sozinho</option><option value="prova">Prova</option></select></label>
    <div class="actions"><button class="btn primary full" type="submit">Salvar teste</button><button class="btn full" type="button" data-action="back">Cancelar</button></div>
  </form>`;
}
function saveTest(form) {
  const fd = new FormData(form);
  const sec = readTrio('test');
  if (!sec || sec < 600 || sec > 3600) { $('#test-msg').innerHTML = '<b style="color:var(--coral)">Tempo inválido: use entre 10 e 60 minutos.</b>'; return; }
  const test = { id: `t${Date.now()}`, date: fd.get('date') || today(), timeSec: sec, p5: sec / 5, tipo: fd.get('tipo') };
  state.tests.push(test);
  const cur = state.profile.p5;
  calcSec = undefined;
  if (!cur) {
    state.profile.p5 = test.p5; state.profile.p5TestId = test.id;
    setFlash(`P5 definido: <b>${L.fmtPace(test.p5)}/km</b>. Todos os ritmos foram calculados.`);
  } else if (test.p5 < cur) {
    p5Offer = test.id;
  } else {
    setFlash('Tempo não melhorou: as zonas continuam as mesmas, como o plano recomenda.', '');
  }
  save();
  location.replace('#/ritmos');
}

// ================= backup =================
async function shareOrDownload(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  const file = new File([blob], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  return true;
}
async function exportJson() {
  const ok = await shareOrDownload(`passada-backup-${today()}.json`, JSON.stringify({ app: 'passada', exportedAt: new Date().toISOString(), ...state }, null, 1), 'application/json');
  if (ok) { state.lastBackup = Date.now(); save(); setFlash('Backup salvo.'); render(); }
}
async function exportCsv() {
  const n = (v) => (v == null || v === '' ? '' : String(v).replace('.', ','));
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['origem', 'semana', 'dia', 'data_planejada', 'treino', 'km_planejado', 'status', 'data_feito', 'km_real', 'tempo_total', 'ritmo_medio', 'fc_media', 'esforco', 'aquecimento', 'alongamento', 'observacoes'].join(';')];
  const line = (o, l) => [o.origem, o.semana ?? '', o.dia ?? '', o.planned ?? '', q(o.treino), n(o.kmPlan), l.status || 'pendente', l.date || '', n(l.km), l.timeSec ? L.fmtDuration(l.timeSec) : '', l.km && l.timeSec ? L.fmtPace(l.timeSec / l.km) : '', l.fc || '', l.effort || '', l.aq ? 'sim' : '', l.al ? 'sim' : '', q(l.notes || '')].join(';');
  for (const w of weeks) for (const r of L.weekRuns(w, state.profile)) rows.push(line({ origem: 'plano', semana: w.n, dia: r.dia, planned: r.date, treino: r.kind === 'quinta' ? w.texto : r.titulo, kmPlan: r.km }, state.logs[r.key] || {}));
  for (const x of state.extras) rows.push(line({ origem: 'livre', treino: L.EXTRA_TYPES[x.tipo] || 'Outro' }, { ...x, status: 'feito' }));
  rows.push('', 'testes_5km', ['data', 'tipo', 'tempo', 'p5'].join(';'));
  for (const x of state.tests) rows.push([x.date, x.tipo, L.fmtDuration(x.timeSec), L.fmtPace(x.p5)].join(';'));
  await shareOrDownload(`passada-treinos-${today()}.csv`, `﻿${rows.join('\r\n')}`, 'text/csv');
}
function importFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const data = JSON.parse(rd.result);
      if (![1, 2].includes(data.version) || !data.profile || !data.logs) throw new Error('formato');
      importPending = { data, when: data.exportedAt ? L.fmtDateLong(L.toISO(new Date(data.exportedAt))) : 'data desconhecida', count: Object.keys(data.logs).length + (data.extras?.length || 0) };
    } catch {
      setFlash('Arquivo inválido: escolha um backup .json deste app.', '');
    }
    render();
  };
  rd.readAsText(file);
}

// ================= voz =================
let audioCtx = null;
const clips = new Map();
let voiceNodes = [];
function audio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
async function loadClip(id) {
  if (clips.has(id)) return clips.get(id);
  let buf = null;
  if (!(window.AUDIO_FILES || []).includes(`${id}.mp3`)) { clips.set(id, null); return null; }
  try {
    const r = await fetch(`audio/${id}.mp3`);
    if (r.ok) buf = await audio().decodeAudioData(await r.arrayBuffer());
  } catch { buf = null; }
  clips.set(id, buf);
  return buf;
}
function ptVoice() {
  const all = 'speechSynthesis' in window ? speechSynthesis.getVoices() : [];
  const br = all.filter((v) => /^pt[-_]?br/i.test(v.lang));
  for (const re of [/antonio/i, /daniel/i, /google/i, /natural/i]) { const v = br.find((x) => re.test(x.name)); if (v) return v; }
  return br[0] || all.find((v) => /^pt/i.test(v.lang)) || null;
}
function stopVoice() {
  for (const node of voiceNodes) { try { node.stop(); } catch { /* já parou */ } }
  voiceNodes = [];
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
function sayIds(ids, force = false) {
  if ((!state.settings.voz && !force) || !ids?.length) return;
  stopVoice();
  const bufs = ids.map((id) => clips.get(id));
  if (bufs.every(Boolean)) {
    const ctx = audio();
    let at = ctx.currentTime + 0.05;
    for (const b of bufs) {
      const s = ctx.createBufferSource();
      s.buffer = b; s.connect(ctx.destination); s.start(at);
      at += b.duration + 0.08;
      voiceNodes.push(s);
    }
    return;
  }
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(ids.map((id) => L.VOICE[id] || id).join(' '));
  u.lang = 'pt-BR'; u.rate = 1.05;
  const v = ptVoice();
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
async function checkVoiceSource() {
  const b = await loadClip('fim_treino');
  const v = ptVoice();
  voiceSource = b ? 'gravada (ElevenLabs)' : `do celular${v ? ` (${v.name})` : ''}`;
  const el = $('#voice-src');
  if (el) el.textContent = voiceSource;
}

// ================= cronômetro =================
let T = null;
let wakeLock = null;
function beep(freq = 880, ms = 150, vol = 0.35) {
  if (!state.settings.som) return;
  try {
    const ctx = audio();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + ms / 1000 + 0.02);
  } catch { /* sem áudio */ }
}
function vibrate(p) { if (state.settings.vibrar && navigator.vibrate) navigator.vibrate(p); }
async function keepAwake() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch { /* sem wake lock */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && T && T.running) { keepAwake(); tick(); }
});

function showTimerRoute(mode, key) {
  const f = findRun(key);
  if (!f || !['treino', 'aquecimento', 'alongamento'].includes(mode)) { location.replace('#/hoje'); return; }
  document.body.classList.add('timer-mode');
  $('#view').innerHTML = '';
  if (T && T.hash === location.hash) { paintMsg(); return; }
  if (T) clearInterval(T.interval);
  const { run, w } = f;
  let steps, title;
  if (mode === 'aquecimento') { const r = L.warmupRoutine(run, w); steps = L.routineSteps(r, 'aquecimento'); title = r.titulo; }
  else if (mode === 'alongamento') { const r = L.stretchRoutine(run, w); steps = L.routineSteps(r, 'alongamento'); title = r.titulo; }
  else { steps = L.timerSteps(run, w); title = `${runName(run, w)}, ${km(run.km)} km`; }
  const gel = mode === 'treino' && (run.kind === 'prova' || (run.kind === 'longao' && run.km >= 14)) ? Number(state.settings.gelMin) || 0 : 0;
  T = { hash: location.hash, mode, key, run, w, steps, title, idx: 0, running: false, started: false, stepAcc: 0, stepFrom: 0, totAcc: 0, totFrom: 0, cue: null, gel, gelDone: 0, msg: '', interval: null };
  const ids = new Set(['gel', 'troque_perna', 'fim_treino', 'fim_aquecimento', 'fim_alongamento']);
  steps.forEach((s) => (s.voice || []).forEach((id) => ids.add(id)));
  Promise.all([...ids].map(loadClip));
  const timed = steps.filter((s) => s.dur).reduce((a, s) => a + s.dur, 0);
  const manual = steps.filter((s) => !s.dur).length;
  const el = $('#timer');
  el.className = 'timer k-ready';
  el.innerHTML = `<div class="t-top"><span>${esc(title)}</span></div>
    <div class="t-main">
      <div class="t-step">${mode === 'treino' ? 'Cronômetro do treino' : mode === 'aquecimento' ? 'Aquecimento guiado' : 'Alongamento guiado'}</div>
      <div class="t-label">Pronto?</div>
      <p class="t-dica" style="margin-top:10px">${steps.length} passos${timed ? `, ${L.fmtDuration(timed)} cronometrados` : ''}${manual ? `, ${manual} por distância: toque em Próximo quando completar` : ''}.</p>
      ${mode === 'treino' ? '<p class="t-dica">Abra o Strava antes para medir a distância. Deixe este app na tela: ela fica acesa e a voz avisa cada troca.</p>' : '<p class="t-dica">A voz diz cada exercício e um bipe marca a troca.</p>'}
      ${gel ? `<p class="t-dica">Lembrete de água e gel a cada ${gel} min.</p>` : ''}
    </div>
    <div class="t-btns"><button class="btn" data-action="back">Voltar</button><button class="btn go" data-action="t-start" style="grid-column:span 2">Iniciar</button></div>`;
  el.hidden = false;
}
function closeTimerScreen() {
  if (!T && $('#timer').hidden) return;
  if (T) clearInterval(T.interval);
  T = null;
  stopVoice();
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  $('#timer').hidden = true;
  $('#timer').innerHTML = '';
  document.body.classList.remove('timer-mode');
}
function stepElapsed(now = performance.now()) { return T.stepAcc + (T.running ? now - T.stepFrom : 0); }
function totalElapsed(now = performance.now()) { return T.totAcc + (T.running ? now - T.totFrom : 0); }

function timerStart() {
  audio();
  const now = performance.now();
  T.started = true; T.running = true; T.stepFrom = now; T.totFrom = now;
  keepAwake();
  $('#timer').innerHTML = `<div class="t-top"><span>${esc(T.title)}</span><span id="t-total"></span></div>
    <div class="t-main">
      <div class="t-step" id="t-step"></div>
      <div class="t-label" id="t-label"></div>
      <div class="t-sub" id="t-sub"></div>
      <div class="t-clock" id="t-clock"></div>
      <div class="t-target" id="t-target"></div>
      <div class="t-dica" id="t-dica"></div>
      <div class="t-bar"><i id="t-bar"></i></div>
      <div class="t-next" id="t-next"></div>
    </div>
    <div class="t-msg" id="t-msg"></div>
    <div class="t-btns">
      <button class="btn" data-action="t-pause" id="t-pause">Pausar</button>
      <button class="btn go" data-action="t-next">Próximo</button>
      <button class="btn" data-action="t-end" data-confirm="Encerrar?">Encerrar</button>
    </div>`;
  paintStep();
  announce();
  T.interval = setInterval(tick, 200);
}
function paintMsg() {
  const m = $('#t-msg');
  if (m && T) m.textContent = T.msg || '';
}
function paintStep() {
  const s = T.steps[T.idx];
  $('#timer').className = `timer k-${s.kind}${T.running ? '' : ' paused'}`;
  $('#t-step').textContent = `Passo ${T.idx + 1} de ${T.steps.length}`;
  $('#t-label').textContent = s.label;
  $('#t-sub').textContent = s.sub || '';
  const pace = s.zone ? L.paceText(s.zone, state.profile.p5) : null;
  const fc = s.zone ? L.fcText(s.zone, state.profile.fcMax) : null;
  $('#t-target').textContent = s.kind === 'forte' && !s.zone ? 'O mais forte que conseguir' : [pace, fc ? `FC ${fc}` : null].filter(Boolean).join(' · ');
  $('#t-dica').textContent = s.dica || (s.dur ? '' : 'Toque em Próximo quando completar.');
  const nx = T.steps[T.idx + 1];
  $('#t-next').textContent = nx ? `Depois: ${nx.label.toLowerCase()}${nx.sub ? `, ${nx.sub}` : ''}${nx.dur ? ` (${L.fmtDuration(nx.dur)})` : ''}` : 'Último passo';
  $('#t-clock').classList.toggle('manual', !s.dur);
  T.cue = null;
  paintMsg();
  tick(true);
}
function announce() {
  const s = T.steps[T.idx];
  beep(s.kind === 'forte' ? 1100 : 760, 300);
  vibrate(s.kind === 'forte' ? [300, 100, 300] : [400]);
  setTimeout(() => sayIds(s.voice), 250);
}
function tick(paintOnly = false) {
  if (!T || !T.started || !$('#t-clock')) return;
  const now = performance.now();
  const s = T.steps[T.idx];
  if (!paintOnly && T.running && s.dur && stepElapsed(now) >= s.dur * 1000) {
    const over = stepElapsed(now) - s.dur * 1000;
    if (T.idx >= T.steps.length - 1) { finishTimer(); return; }
    T.idx++; T.stepAcc = over; T.stepFrom = now;
    paintStep();
    announce();
    return;
  }
  const el = stepElapsed(now) / 1000;
  if (s.dur) {
    const rem = Math.max(0, s.dur - el);
    const r = Math.ceil(rem);
    $('#t-clock').textContent = L.fmtDuration(r);
    $('#t-bar').style.width = `${Math.min(100, (el / s.dur) * 100)}%`;
    if (T.running && r <= 3 && r >= 1 && s.dur >= 10 && T.cue !== r) { T.cue = r; beep(660, 110, 0.3); }
    if (T.running && s.half && T.cue === null && el >= s.dur / 2) { T.cue = 'half'; beep(990, 200); vibrate([150]); sayIds(['troque_perna']); }
  } else {
    $('#t-clock').textContent = L.fmtDuration(el);
    $('#t-bar').style.width = '100%';
  }
  const tot = totalElapsed(now) / 1000;
  $('#t-total').textContent = L.fmtDuration(tot);
  if (T.gel && T.running && tot >= (T.gelDone + 1) * T.gel * 60) {
    T.gelDone++;
    beep(523, 250); setTimeout(() => beep(784, 350), 280);
    vibrate([200, 100, 200, 100, 400]);
    setTimeout(() => sayIds(['gel']), 700);
    T.msg = `${T.gelDone * T.gel} min: hora da água e do gel.`;
    paintMsg();
  }
}
function timerPause() {
  const now = performance.now();
  if (T.running) {
    T.stepAcc = stepElapsed(now); T.totAcc = totalElapsed(now); T.running = false;
    $('#t-pause').textContent = 'Continuar';
    $('#timer').classList.add('paused');
    stopVoice();
  } else {
    T.running = true; T.stepFrom = now; T.totFrom = now;
    $('#t-pause').textContent = 'Pausar';
    $('#timer').classList.remove('paused');
    keepAwake();
  }
}
function timerNext() {
  if (T.idx >= T.steps.length - 1) { finishTimer(); return; }
  T.idx++; T.stepAcc = 0; T.stepFrom = performance.now();
  if (!T.running) timerPause();
  paintStep();
  announce();
}
function finishTimer() {
  const total = Math.round(totalElapsed() / 1000);
  T.running = false;
  clearInterval(T.interval);
  beep(880, 200); setTimeout(() => beep(1175, 500), 240);
  vibrate([200, 100, 200, 100, 600]);
  const { mode, key, run, w } = T;
  if (mode === 'aquecimento') { (pendingFlags[key] ||= {}).aq = true; sayIds(['fim_aquecimento']); }
  else if (mode === 'alongamento') {
    if (state.logs[key]?.status === 'feito') { state.logs[key].al = true; save(); } else (pendingFlags[key] ||= {}).al = true;
    sayIds(['fim_alongamento']);
  } else sayIds(['fim_treino']);
  T.finalTime = total;
  const btns = [];
  if (mode === 'treino') btns.push('<button class="btn go" data-action="t-log" style="grid-column:1/-1">Registrar treino</button>', '<button class="btn" data-action="t-goto" data-to="alongamento" style="grid-column:span 2">Alongamento guiado</button>', '<button class="btn" data-action="back">Fechar</button>');
  else if (mode === 'aquecimento' && hasTimer(run, w)) btns.push('<button class="btn go" data-action="t-goto" data-to="treino" style="grid-column:1/-1">Iniciar o treino</button>', '<button class="btn" data-action="back" style="grid-column:1/-1">Fechar</button>');
  else btns.push('<button class="btn go" data-action="back" style="grid-column:1/-1">Fechar</button>');
  $('#timer').className = 'timer k-fim';
  $('#timer').innerHTML = `<div class="t-top"><span>${esc(T.title)}</span></div>
    <div class="t-main"><div class="t-step">${mode === 'treino' ? 'Treino concluído' : mode === 'aquecimento' ? 'Aquecido. Bom treino.' : 'Alongamento feito'}</div>
    <div class="t-clock">${L.fmtDuration(total)}</div><div class="t-sub">tempo total</div></div>
    <div class="t-btns">${btns.join('')}</div>`;
}

// ================= ações =================
const ACTIONS = {
  back: () => { if (!(T && T.running)) goBack(); },
  str: (el, key) => {
    if (state.strength[key]) delete state.strength[key];
    else state.strength[key] = { date: today() };
    save(); render();
  },
  skip: (el, key) => { state.logs[key] = { status: 'pulado', date: today(), savedAt: Date.now() }; save(); render(); },
  unskip: (el, key) => { delete state.logs[key]; save(); render(); },
  'log-del': (el, key) => {
    if (key.startsWith('livre-')) state.extras = state.extras.filter((x) => `livre-${x.id}` !== key);
    else delete state.logs[key];
    save(); setFlash('Registro apagado.', ''); goBack();
  },
  effort: (el) => {
    const form = el.closest('form');
    form.querySelectorAll('.effort button').forEach((b) => { b.classList.toggle('on', b === el); b.setAttribute('aria-checked', b === el); });
    form.querySelector('[name=effort]').value = el.dataset.v;
  },
  'week-toggle': (el) => { const n = Number(el.dataset.n); openWeek = openWeek === n ? -1 : n; render(); },
  'test-del': (el) => {
    const id = el.dataset.id;
    state.tests = state.tests.filter((x) => x.id !== id);
    if (state.profile.p5TestId === id) {
      const last = [...state.tests].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      state.profile.p5 = last ? last.p5 : null;
      state.profile.p5TestId = last ? last.id : null;
    }
    if (p5Offer === id) p5Offer = null;
    calcSec = undefined;
    save(); render();
  },
  'p5-apply': (el) => {
    const x = state.tests.find((tt) => tt.id === el.dataset.id);
    if (x) { state.profile.p5 = x.p5; state.profile.p5TestId = x.id; save(); setFlash(`Zonas atualizadas: P5 ${L.fmtPace(x.p5)}/km.`); }
    p5Offer = null; calcSec = undefined; render();
  },
  'p5-keep': () => { p5Offer = null; render(); },
  'history-all': () => { showAllHistory = true; render(); },
  't-start': () => timerStart(),
  't-pause': () => timerPause(),
  't-next': () => timerNext(),
  't-end': () => finishTimer(),
  't-log': () => { prefill = { key: T.key, timeSec: T.finalTime }; location.replace(`#/registrar/${T.key}`); },
  't-goto': (el) => { location.replace(`#/timer/${el.dataset.to}/${T.key}`); },
  'export-json': () => exportJson(),
  'export-csv': () => exportCsv(),
  import: () => $('#import-file').click(),
  'import-ok': () => {
    state = normalize(importPending.data); importPending = null;
    save(); rebuild(); openWeek = null; calcSec = undefined;
    setFlash('Backup restaurado.'); render();
  },
  'import-cancel': () => { importPending = null; render(); },
  'goal-save': () => {
    state.goal = { nome: $('#goal-nome').value.trim(), data: $('#goal-data').value, km: L.parseKm($('#goal-km').value) };
    save(); setFlash('Meta salva.'); render();
  },
  reschedule: () => {
    const d = $('#race-date').value;
    if (!d || d === state.profile.raceDate) return;
    const old = state.profile.raceDate;
    state.profile.raceDate = d;
    state.profile.planStart = L.planStartFromRace(d);
    if (state.goal?.data === old) state.goal.data = d;
    save(); rebuild(); openWeek = null;
    setFlash(`Plano reescalado: começa em ${L.fmtDateLong(state.profile.planStart)}.`); render();
  },
  reset: () => { state = freshState(); save(); rebuild(); openWeek = null; calcSec = undefined; p5Offer = null; setFlash('Dados apagados.', ''); render(); },
  install: async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; render(); },
  'voice-test': async () => {
    audio();
    await loadClip('fim_treino'); await loadClip('maximo');
    sayIds(['maximo', 'fim_treino'], true);
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  if (el.dataset.confirm && !el.classList.contains('armed')) { // confirmação no próprio botão
    el.dataset.text = el.textContent;
    el.textContent = el.dataset.confirm;
    el.classList.add('armed');
    setTimeout(() => { if (el.isConnected) { el.textContent = el.dataset.text; el.classList.remove('armed'); } }, 4000);
    return;
  }
  fn(el, el.dataset.key, e);
});
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  if (f.dataset.form === 'log') saveLog(f);
  if (f.dataset.form === 'test') saveTest(f);
});
document.addEventListener('input', (e) => {
  if (e.target.closest('form[data-form="log"]')) updatePace();
  if (e.target.id === 'race-date' && e.target.value) {
    const p = $('#race-preview');
    if (p) p.textContent = `O plano começaria em ${L.fmtDateLong(L.planStartFromRace(e.target.value))}.`;
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.setting) { state.settings[t.dataset.setting] = t.checked; save(); }
  if (t.id === 'gel-min') { state.settings.gelMin = Math.max(0, Math.min(120, Number(t.value) || 0)); save(); }
  if (t.id === 'import-file' && t.files[0]) { importFile(t.files[0]); t.value = ''; }
});

const AFTER = {
  plano(arg) { if (openWeek > 0 && !arg.length) $(`#week-${openWeek}`)?.scrollIntoView({ block: 'center' }); },
  ritmos() {
    const upd = () => {
      const sec = Number($('#calc-m').value || 0) * 60 + Number($('#calc-s').value || 0);
      calcSec = sec >= 600 ? sec : null;
      $('#calc-out').innerHTML = zonesOut(calcSec, state.profile.fcMax);
    };
    $('#calc-m').addEventListener('input', upd);
    $('#calc-s').addEventListener('input', upd);
    $('#fcmax').addEventListener('change', (e) => {
      const v = Number(e.target.value);
      if (v >= 120 && v <= 230) { state.profile.fcMax = v; save(); upd(); } else e.target.value = state.profile.fcMax;
    });
  },
  registrar() { updatePace(); },
  mais() { checkVoiceSource(); },
};

// ================= início =================
if (!location.hash) history.replaceState(null, '', '#/hoje');
render();
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { if (route().name === 'mais') checkVoiceSource(); };

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading || (T && T.running)) return;
    reloading = true;
    location.reload();
  });
}
navigator.storage?.persist?.().catch(() => {});
