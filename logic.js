// Regras do plano "Maratona 2027" (sem DOM). Fonte: Plano_treino corrida.pdf
export const PLAN_WEEKS = 24;
export const LIGHT_WEEKS = [4, 8, 12, 16];
export const TEST_WEEKS = [8, 12, 16];
export const OPTIONAL_MP_LONG_WEEKS = [15, 17, 20];
export const DEFAULTS = { planStart: '2026-12-14', raceDate: '2027-05-30', fcMax: 193 };

// [terça, quinta, longão, tipo da quinta, parâmetro, texto da tabela]
const TABLE = [
  [5, 6, 10, '1020', 1, '10-20-30: 1 bloco de 5 ciclos'],
  [6, 6, 12, '1020', 2, '10-20-30: 2 blocos (2 min de trote entre eles)'],
  [6, 7, 14, 'billat', 8, '30/30 Billat: 8x (30 s forte, 30 s leve)'],
  [5, 5, 10, 'leve', 0, 'Leve (semana de descanso)'],
  [6, 8, 14, 'billat', 10, '30/30 Billat: 10x'],
  [7, 8, 16, '4x4', 3, '4x4 norueguês: 3x (4 min forte, 3 min leve)'],
  [7, 9, 18, '1020', 2, '10-20-30: 2 blocos'],
  [6, 6, 12, 'leve', 0, 'Leve (semana de descanso)'],
  [8, 9, 19, 'billat', 12, '30/30 Billat: 12x'],
  [8, 10, 21, '4x4', 4, '4x4 norueguês: 4x'],
  [8, 10, 23, '1020', 3, '10-20-30: 3 blocos'],
  [6, 7, 15, 'leve', 0, 'Leve (semana de descanso)'],
  [8, 10, 24, 'tiros', { reps: 6, dist: 1, rec: 120 }, 'Tiros 6x1 km'],
  [8, 11, 26, 'mp', 7, '7 km em ritmo de prova'],
  [9, 11, 28, 'mp', 8, '8 km em ritmo de prova'],
  [7, 8, 18, 'leve', 0, 'Leve (semana de descanso)'],
  [9, 12, 29, 'mp', 8, '8 km em ritmo de prova'],
  [9, 12, 30, 'tiros', { reps: 5, dist: 1.6, rec: 150 }, 'Tiros 5x1,6 km'],
  [8, 10, 22, 'mp', 6, '6 km em ritmo de prova'],
  [9, 12, 32, 'mp', 9, '9 km em ritmo de prova'],
  [9, 11, 24, 'mp', 8, '8 km em ritmo de prova'],
  [7, 10, 19, 'mp', 6, '6 km em ritmo de prova'],
  [6, 8, 12, 'mp', 4, '4 km em ritmo de prova'],
  [5, 4, 42.2, 'leve', 0, 'Bem leve. No domingo é a prova!'],
];

export const PHASES = {
  base: { nome: 'Base + VO2', curto: 'Base', foco: 'Volume leve crescente e uma sessão de VO2 máx por semana (quinta).', mantem: 'Terça e longão: sempre Leve. Não acelere.', sobe: 'Só a parte forte da quinta, e só se o teste de 5 km mostrar melhora.' },
  especifica: { nome: 'Específica', curto: 'Específica', foco: 'Longões de 24 a 32 km e quinta em ritmo de maratona.', mantem: 'Leve na terça e nos longões.', sobe: 'MP da quinta, recalculado a cada novo P5. Opcional: nos longões das semanas 15, 17 e 20, os últimos 3 a 5 km no MP, só se estiver bem.' },
  polimento: { nome: 'Polimento', curto: 'Polimento', foco: 'Descansar e chegar fresco.', mantem: 'Tudo leve, sem novidade.', sobe: 'Nada. Alguns trechos curtos no MP só para soltar.' },
};

export function phaseOf(n) {
  return n <= 12 ? 'base' : n <= 21 ? 'especifica' : 'polimento';
}

// ---------- datas (sempre 'AAAA-MM-DD', hora local) ----------
const pad = (n) => String(n).padStart(2, '0');
export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function toISO(dt) {
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}
export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
export function diffDays(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}
export function mondayOf(iso) {
  const dow = (parseISO(iso).getDay() + 6) % 7;
  return addDays(iso, -dow);
}
export function planStartFromRace(raceIso) {
  return addDays(mondayOf(raceIso), -(PLAN_WEEKS - 1) * 7);
}
export const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
export const WEEKDAY_NAMES = { seg: 'Segunda', ter: 'Terça', qua: 'Quarta', qui: 'Quinta', sex: 'Sexta', sab: 'Sábado', dom: 'Domingo' };
export function weekdayOf(iso) {
  return WEEKDAYS[parseISO(iso).getDay()];
}
export function fmtDate(iso) {
  const d = parseISO(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}
export function fmtDateLong(iso) {
  const d = parseISO(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// ---------- tempo e ritmo ----------
export function fmtPace(sec) {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
export function fmtDuration(sec) {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
// aceita "25:00", "1:05:30", "25" (minutos), "25.5"
export function parseDuration(txt) {
  if (txt == null) return null;
  const t = String(txt).trim().replace(',', '.');
  if (!t) return null;
  if (!t.includes(':')) {
    const v = Number(t);
    return Number.isFinite(v) && v > 0 ? Math.round(v * 60) : null;
  }
  const parts = t.split(':').map(Number);
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) return null;
  let sec = 0;
  for (const p of parts) sec = sec * 60 + p;
  return sec > 0 ? Math.round(sec) : null;
}
export function parseKm(txt) {
  const v = Number(String(txt ?? '').trim().replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}
export function fmtKm(km) {
  return (Math.round(km * 10) / 10).toLocaleString('pt-BR');
}

// ---------- zonas (seção 3 e 10.3) ----------
export const ZONES = [
  { id: 'leve', nome: 'Leve (E)', min: 70, max: 110, fc: [65, 75], esforco: 'Consegue conversar.', onde: 'Terça, longão, aquecimento, trote entre tiros' },
  { id: 'mp', nome: 'Ritmo de maratona (MP)', min: 30, max: 45, fc: [75, 82], esforco: 'Firme mas controlado.', onde: 'Quinta das semanas 14 a 23; final de alguns longões' },
  { id: 'limiar', nome: 'Limiar ("firme")', min: 15, max: 25, fc: [85, 90], esforco: 'Difícil de falar, ainda sustentável por ~20 min.', onde: 'Treinos "X km em ritmo firme" (se usados)' },
  { id: 'tiros', nome: 'Tiros longos (1 km, 1,6 km)', min: 5, max: 12, fc: [90, 90], esforco: 'Forte, respiração pesada.', onde: 'Semanas 13 e 18' },
  { id: 'vo2', nome: 'VO2 máx', min: 0, max: 5, fc: [90, 95], esforco: 'FC alvo só nos últimos minutos de cada tiro.', onde: '4x4 norueguês' },
  { id: 'rapido', nome: 'Rápido curto', min: -15, max: -8, fc: null, esforco: 'Muito forte, mas solto, sem travar.', onde: '30/30 Billat (parte rápida), tiros de 400 m' },
];
export const zoneById = (id) => ZONES.find((z) => z.id === id);

export function paceRange(zoneId, p5) {
  const z = zoneById(zoneId);
  if (!z || !p5) return null;
  return [p5 + z.min, p5 + z.max];
}
export function paceText(zoneId, p5) {
  const r = paceRange(zoneId, p5);
  return r ? `${fmtPace(r[0])} a ${fmtPace(r[1])}/km` : null;
}
export function fcRange(zoneId, fcMax) {
  const z = zoneById(zoneId);
  if (!z || !z.fc || !fcMax) return null;
  return [Math.round((fcMax * z.fc[0]) / 100), Math.round((fcMax * z.fc[1]) / 100)];
}
export function fcText(zoneId, fcMax) {
  const r = fcRange(zoneId, fcMax);
  if (!r) return null;
  return r[0] === r[1] ? `~${r[0]} bpm` : `${r[0]} a ${r[1]} bpm`;
}

// ---------- semanas e sessões ----------
export function buildWeeks(profile) {
  return TABLE.map((r, i) => {
    const n = i + 1;
    const start = addDays(profile.planStart, i * 7);
    return {
      n, start, end: addDays(start, 6),
      ter: r[0], qui: r[1], longao: r[2],
      total: Math.round((r[0] + r[1] + r[2]) * 10) / 10,
      tipo: r[3], param: r[4], texto: r[5],
      leve: LIGHT_WEEKS.includes(n), fase: phaseOf(n), race: n === PLAN_WEEKS,
    };
  });
}

export const QUINTA_TITLES = { '1020': '10-20-30', billat: '30/30 da Billat', '4x4': '4x4 norueguês', tiros: 'Tiros longos', mp: 'Ritmo de prova', leve: 'Corrida leve' };

export function weekRuns(w, profile) {
  return [
    { key: `w${w.n}-ter`, week: w.n, dia: 'ter', kind: 'leve', km: w.ter, titulo: 'Corrida leve', date: addDays(w.start, 1) },
    { key: `w${w.n}-qui`, week: w.n, dia: 'qui', kind: 'quinta', tipo: w.tipo, km: w.qui, titulo: w.tipo === 'leve' ? (w.race ? 'Corrida bem leve' : 'Corrida leve') : QUINTA_TITLES[w.tipo], date: addDays(w.start, 3) },
    w.race
      ? { key: `w${w.n}-dom`, week: w.n, dia: 'dom', kind: 'prova', km: w.longao, titulo: 'MARATONA', date: profile.raceDate }
      : { key: `w${w.n}-dom`, week: w.n, dia: 'dom', kind: 'longao', km: w.longao, titulo: 'Longão', date: addDays(w.start, 6) },
  ];
}
export function weekStrength(w) {
  return [
    { key: `w${w.n}-seg`, week: w.n, dia: 'seg', titulo: 'Musculação (peito e parte superior)', obs: 'Não afeta a corrida.', date: w.start },
    { key: `w${w.n}-qua`, week: w.n, dia: 'qua', titulo: 'Musculação ou descanso', obs: 'Se treinar perna, mais leve; nunca pesado perto da quinta.', date: addDays(w.start, 2) },
  ];
}
export const REST_DAYS = {
  sex: { titulo: 'Descanso', obs: 'Descanso ou mobilidade/musculação leve superior.' },
  sab: { titulo: 'Descanso', obs: 'Ou musculação leve, sem perna pesada. Durma bem: amanhã é o longão.' },
};

export function weekIndexFor(iso, profile) {
  const d = diffDays(profile.planStart, iso);
  if (d < 0) return 0;
  const n = Math.floor(d / 7) + 1;
  if (n > PLAN_WEEKS) return iso <= profile.raceDate ? PLAN_WEEKS : PLAN_WEEKS + 1;
  return n;
}

// ---------- texto e estrutura de cada treino (seção 4) ----------
export const TEXTS = {
  leve: {
    como: 'Ritmo da zona Leve, com conversa. Quando você melhorar, não acelere a corrida leve: o ritmo cai sozinho para a mesma frequência cardíaca.',
    para: 'Constrói a base aeróbia e a resistência sem cansar para a quinta e o longão. Correr leve rápido demais é o erro mais comum.',
  },
  longao: {
    como: 'Sempre no ritmo leve. A partir de uns 90 minutos correndo, treine alimentação: 30 a 60 g de carboidrato por hora (gel ou isotônico) e água, tudo testado nos longões, nada novo no dia da prova. Alinhe os números com o nutricionista.',
    para: 'Tempo em pé, adaptação de tendões, ossos e metabolismo de gordura. É o treino mais importante do plano.',
  },
  '1020': {
    como: 'Depois do aquecimento, corra ciclos de 1 minuto: 30 s bem leve, 20 s moderado, 10 s o mais forte que conseguir. 5 ciclos seguidos formam 1 bloco de 5 minutos. Entre blocos, 2 min de trote. Termine com trote.',
    para: 'Eleva o VO2 máx e a capacidade de acelerar sem exigir tiros longos.',
  },
  billat: {
    como: '30 s rápido (zona Rápido curto) e 30 s leve de trote, repetidos sem parar. Se não aguentar manter o rápido até a última repetição, o ritmo começou rápido demais.',
    para: 'Acumula muitos minutos perto do VO2 máx, mais do que num esforço contínuo.',
  },
  '4x4': {
    como: '4 minutos fortes (90-95% da FC máx) e 3 minutos de trote leve. A FC só chega ao alvo nos últimos minutos de cada tiro, então comece controlado.',
    para: 'É o treino clássico de VO2 máx.',
  },
  tiros: {
    como: 'Aquecimento de 2 km, então repetições no ritmo de Tiros longos, com 2 min de trote entre elas (2 a 3 min nos 1,6 km).',
    para: 'Mantém o estímulo de velocidade dentro da fase específica sem perder o foco na maratona.',
  },
  mp: {
    como: '2 km de aquecimento, depois o bloco indicado no ritmo de maratona (MP), e trote leve até fechar a distância da tabela.',
    para: 'Ensina o corpo e a cabeça a segurar o ritmo do dia da prova. Deve parecer controlado, não um treino "de matar".',
  },
  semanaLeve: {
    como: 'Tudo no ritmo Leve, com conversa.',
    para: 'O volume cai de propósito para o corpo absorver os treinos. Não é preguiça: é onde a evolução acontece.',
  },
  prova: {
    como: 'Primeiros 5 km um pouco mais lentos que o MP (cerca de 5 a 10 s/km), depois segurar o MP até o km 30. Do km 30 em diante: manter e, se estiver bem, acelerar só no final. Não largue rápido. Hidratação a cada posto, gel a cada uns 40 a 45 min, como treinado.',
    para: 'Na semana da prova: nada de tênis, gel ou comida nova.',
  },
};

// Partes do treino com a zona-alvo de cada uma (para a tela "Hoje")
export function sessionParts(run, w) {
  const trote = (km) => ({ txt: `Trote leve até fechar ${fmtKm(km)} km`, zone: 'leve' });
  const aq = { txt: '2 km de aquecimento', zone: 'leve' };
  if (run.kind === 'leve') return [{ txt: `${fmtKm(run.km)} km contínuos`, zone: 'leve' }];
  if (run.kind === 'longao') {
    const parts = [{ txt: `${fmtKm(run.km)} km contínuos, devagar`, zone: 'leve' }];
    if (OPTIONAL_MP_LONG_WEEKS.includes(w.n)) parts.push({ txt: 'Opcional, só se estiver bem: últimos 3 a 5 km no ritmo de maratona', zone: 'mp' });
    return parts;
  }
  if (run.kind === 'prova') {
    return [
      { txt: 'Km 0 a 5: 5 a 10 s/km mais lento que o MP', zone: 'mp', offset: [5, 10] },
      { txt: 'Km 5 a 30: segurar o MP', zone: 'mp' },
      { txt: 'Km 30 em diante: manter; se estiver bem, acelerar só no final', zone: 'mp' },
    ];
  }
  const t = w.tipo, p = w.param;
  switch (t) {
    case '1020':
      return [aq,
        { txt: `${p} ${p > 1 ? 'blocos' : 'bloco'} de 5 ciclos (30 s bem leve, 20 s moderado, 10 s máximo)${p > 1 ? ', 2 min de trote entre blocos' : ''}`, zone: null, effort: 'Os 10 s são no máximo que conseguir; os 30 s são bem leves.' },
        trote(run.km)];
    case 'billat':
      return [aq, { txt: `${p}x (30 s rápido + 30 s trote leve), sem parar`, zone: 'rapido' }, trote(run.km)];
    case '4x4':
      return [aq, { txt: `${p}x (4 min forte + 3 min trote leve)`, zone: 'vo2' }, trote(run.km)];
    case 'tiros':
      return [aq, { txt: `${p.reps}x ${fmtKm(p.dist)} km, com ${p.rec >= 150 ? '2 a 3' : '2'} min de trote entre eles`, zone: 'tiros' }, trote(run.km)];
    case 'mp':
      return [aq, { txt: `${p} km em ritmo de maratona`, zone: 'mp' }, trote(run.km)];
    default:
      return [{ txt: `${fmtKm(run.km)} km contínuos${w.race ? ', bem leve, só para soltar as pernas' : ''}`, zone: 'leve' }];
  }
}

export function sessionTexts(run, w) {
  if (run.kind === 'longao') return TEXTS.longao;
  if (run.kind === 'prova') return TEXTS.prova;
  if (run.kind === 'leve') return w.leve ? TEXTS.semanaLeve : TEXTS.leve;
  if (w.tipo === 'leve') return TEXTS.semanaLeve;
  return TEXTS[w.tipo];
}

// ---------- passos do cronômetro ----------
// ---------- frases da voz ----------
// Cada id vira um arquivo audio/<id>.mp3 (gerado no ElevenLabs). Sem o arquivo, o app usa a voz do celular.
export const VOICE = {
  bem_leve: 'Bem leve.',
  moderado: 'Moderado.',
  maximo: 'Máximo! Tudo o que tiver!',
  rapido: 'Rápido!',
  forte: 'Forte!',
  trote: 'Trote leve.',
  trote_blocos: 'Trote. Dois minutos até o próximo bloco.',
  ultimo: 'Último!',
  aquecimento_2km: 'Aquecimento: dois quilômetros leves. Toque em próximo quando terminar.',
  trote_final: 'Agora, trote leve até fechar a distância do treino.',
  ritmo_prova: 'Bloco em ritmo de maratona. Firme, mas controlado.',
  continuo: 'Corrida leve. Ritmo de conversa.',
  longao: 'Longão. Devagar, ritmo de conversa.',
  prova: 'Boa prova! Largue devagar nos primeiros cinco quilômetros.',
  tiro_1: 'Tiro um.', tiro_2: 'Tiro dois.', tiro_3: 'Tiro três.', tiro_4: 'Tiro quatro.', tiro_5: 'Tiro cinco.', tiro_6: 'Tiro seis.',
  aceleracoes: 'Agora, corra os dois quilômetros de aquecimento e faça as acelerações.',
  gel: 'Hora da água e do gel.',
  troque_perna: 'Troque de perna.',
  fim_treino: 'Treino concluído. Mandou bem!',
  fim_aquecimento: 'Aquecimento concluído. Bom treino!',
  fim_alongamento: 'Alongamento concluído.',
};

// ---------- passos do cronômetro ----------
// dur em segundos; dur null = passo manual (toque em "Próximo" ao terminar)
export function timerSteps(run, w) {
  const S = [];
  const add = (label, sub, dur, zone, kind, voice) => S.push({ label, sub, dur, zone, kind, voice });
  const aq = () => add('Aquecimento', '2 km leves', null, 'leve', 'aquecimento', ['aquecimento_2km']);
  const fim = () => add('Trote final', `até fechar ${fmtKm(run.km)} km`, null, 'leve', 'trote', ['trote_final']);
  if (run.kind !== 'quinta' || w.tipo === 'leve') {
    const v = run.kind === 'prova' ? 'prova' : run.kind === 'longao' ? 'longao' : 'continuo';
    add(run.kind === 'prova' ? 'Maratona' : run.titulo, `${fmtKm(run.km)} km`, null, run.kind === 'prova' ? 'mp' : 'leve', 'continuo', [v]);
    return S;
  }
  const p = w.param;
  if (w.tipo === '1020') {
    aq();
    for (let b = 1; b <= p; b++) {
      for (let c = 1; c <= 5; c++) {
        const sub = `bloco ${b} de ${p} · ciclo ${c} de 5`;
        add('Bem leve', sub, 30, 'leve', 'leve', ['bem_leve']);
        add('Moderado', sub, 20, null, 'moderado', ['moderado']);
        add('Máximo', sub, 10, null, 'forte', b === p && c === 5 ? ['ultimo', 'maximo'] : ['maximo']);
      }
      if (b < p) add('Trote', `entre blocos (${b} de ${p - 1})`, 120, 'leve', 'trote', ['trote_blocos']);
    }
    fim();
  } else if (w.tipo === 'billat') {
    aq();
    for (let i = 1; i <= p; i++) {
      add('Rápido', `${i} de ${p}`, 30, 'rapido', 'forte', i === p ? ['ultimo', 'rapido'] : ['rapido']);
      if (i < p) add('Trote leve', `${i} de ${p - 1}`, 30, 'leve', 'leve', ['trote']);
    }
    fim();
  } else if (w.tipo === '4x4') {
    aq();
    for (let i = 1; i <= p; i++) {
      add('Forte', `${i} de ${p} · 4 minutos`, 240, 'vo2', 'forte', i === p ? ['ultimo', 'forte'] : ['forte']);
      if (i < p) add('Trote leve', `${i} de ${p - 1} · 3 minutos`, 180, 'leve', 'leve', ['trote']);
    }
    fim();
  } else if (w.tipo === 'tiros') {
    aq();
    for (let i = 1; i <= p.reps; i++) {
      add(`Tiro ${i}`, `de ${p.reps} · ${fmtKm(p.dist)} km`, null, 'tiros', 'forte', i === p.reps ? ['ultimo', `tiro_${i}`] : [`tiro_${i}`]);
      if (i < p.reps) add('Trote', `${i} de ${p.reps - 1}`, p.rec, 'leve', 'leve', ['trote']);
    }
    fim();
  } else if (w.tipo === 'mp') {
    aq();
    add('Ritmo de maratona', `${p} km`, null, 'mp', 'moderado', ['ritmo_prova']);
    fim();
  }
  return S;
}

// ---------- estatísticas e alertas ----------
// kmOf(n) = km feitos na semana n (plano + corridas livres); runs = lista unificada de corridas feitas
const RUN_DAYS = ['ter', 'qui', 'dom'];
export function weekPlanKm(n, logs) {
  let s = 0;
  for (const d of RUN_DAYS) {
    const l = logs[`w${n}-${d}`];
    if (l && l.status === 'feito' && l.km) s += l.km;
  }
  return Math.round(s * 100) / 100;
}
export function weekDoneCount(n, logs) {
  return RUN_DAYS.filter((d) => logs[`w${n}-${d}`]?.status === 'feito').length;
}

// Regra do volume: até ~10% sobre a última semana normal (não leve).
// Para não acusar o próprio plano, o limite é o maior entre +10% e o salto planejado (+2% de folga de GPS).
export function volumeAlert(n, weeks, kmOf) {
  const actual = kmOf(n);
  if (!actual) return null;
  for (let m = n - 1; m >= 1; m--) {
    if (weeks[m - 1].leve) continue;
    const prev = kmOf(m);
    if (!prev) continue;
    const plannedRatio = weeks[n - 1].total / weeks[m - 1].total;
    const limit = prev * Math.max(1.1, plannedRatio) * 1.02;
    if (actual > limit) return { n, m, actual, prev, pct: Math.round((actual / prev - 1) * 100) };
    return null;
  }
  return null;
}

export function effortAlert(runs, todayIso) {
  const done = runs.filter((r) => r.date <= todayIso);
  if (done.length < 2) return null;
  const [a, b] = done.slice(-2);
  if ((a.effort ?? 0) >= 8 && (b.effort ?? 0) >= 8 && diffDays(b.date, todayIso) <= 3) return { a, b };
  return null;
}

export function easyPaceAlert(runs, profile, todayIso) {
  const easy = runs.filter((r) => r.easy && r.date <= todayIso);
  const out = [];
  const timed = easy.filter((r) => r.km && r.timeSec).slice(-3);
  if (profile.p5 && timed.length === 3 && diffDays(timed[2].date, todayIso) <= 10) {
    const fastEdge = profile.p5 + 75; // perto do limite mais rápido da zona Leve (P5+70)
    if (timed.every((r) => r.timeSec / r.km < fastEdge)) out.push('pace');
  }
  const withFc = easy.filter((r) => r.fc).slice(-2);
  if (withFc.length === 2 && diffDays(withFc[1].date, todayIso) <= 10) {
    const top = Math.round((profile.fcMax * 75) / 100);
    if (withFc.every((r) => r.fc > top)) out.push('fc');
  }
  return out.length ? out : null;
}

export function missedWeek(n, weeks, kmOf, todayIso) {
  const prev = n - 1;
  if (prev < 1 || prev > PLAN_WEEKS) return null;
  if (todayIso <= weeks[prev - 1].end) return null;
  return kmOf(prev) === 0 ? prev : null;
}

export function testDueWeek(n) {
  return TEST_WEEKS.includes(n);
}

export function bestTestP5(tests) {
  return tests.length ? Math.min(...tests.map((t) => t.p5)) : null;
}

// ---------- corridas livres ----------
export const EXTRA_TYPES = { leve: 'Leve', longo: 'Longo', intervalado: 'Intervalado', prova: 'Prova', outro: 'Outro' };

// ---------- aquecimento e alongamento (não vêm do PDF: rotinas genéricas) ----------
// Antes: só exercícios dinâmicos. Depois: alongamento estático, sem forçar até doer.
const EX = {
  trote: { nome: 'Caminhada rápida ou trote no lugar', dur: 60, dica: 'Só para esquentar. Respiração tranquila.' },
  pernaFrente: { nome: 'Balanço de perna frente e trás', dur: 40, dica: 'Apoie a mão numa parede. Troque de perna na metade (bipe).', half: true },
  pernaLado: { nome: 'Balanço de perna para o lado', dur: 40, dica: 'De frente para a parede. Troque de perna na metade.', half: true },
  quadril: { nome: 'Círculos de quadril', dur: 30, dica: 'Mãos na cintura, círculos amplos para os dois lados.' },
  afundo: { nome: 'Afundo alternado com rotação do tronco', dur: 45, dica: 'Passo à frente, gire o tronco para o lado da perna da frente. Alterne.' },
  skipping: { nome: 'Elevação de joelhos (skipping)', dur: 30, dica: 'Leve e rápido, sem forçar.' },
  anfersen: { nome: 'Calcanhar no glúteo', dur: 30, dica: 'Passadas curtas e soltas.' },
  pontaPe: { nome: 'Elevação na ponta dos pés', dur: 30, dica: 'Sobe e desce devagar, acorda a panturrilha.' },
  // depois
  panturrilhaD: { nome: 'Panturrilha na parede · perna direita', dur: 30, dica: 'Perna de trás esticada, calcanhar no chão.' },
  panturrilhaE: { nome: 'Panturrilha na parede · perna esquerda', dur: 30, dica: 'Perna de trás esticada, calcanhar no chão.' },
  soleoD: { nome: 'Panturrilha com joelho dobrado · direita', dur: 30, dica: 'Mesma posição, dobre o joelho de trás. Pega o sóleo.' },
  soleoE: { nome: 'Panturrilha com joelho dobrado · esquerda', dur: 30, dica: 'Mesma posição, dobre o joelho de trás.' },
  posteriorD: { nome: 'Posterior de coxa · perna direita', dur: 30, dica: 'Calcanhar num degrau baixo, incline o tronco com as costas retas.' },
  posteriorE: { nome: 'Posterior de coxa · perna esquerda', dur: 30, dica: 'Calcanhar num degrau baixo, costas retas.' },
  quadD: { nome: 'Quadríceps em pé · perna direita', dur: 30, dica: 'Segure o pé atrás, joelhos juntos, quadril para frente.' },
  quadE: { nome: 'Quadríceps em pé · perna esquerda', dur: 30, dica: 'Segure o pé atrás, joelhos juntos.' },
  flexorD: { nome: 'Flexor do quadril · joelho direito no chão', dur: 30, dica: 'Afundo ajoelhado, empurre o quadril para frente.' },
  flexorE: { nome: 'Flexor do quadril · joelho esquerdo no chão', dur: 30, dica: 'Afundo ajoelhado, empurre o quadril para frente.' },
  gluteoD: { nome: 'Glúteo (figura 4) · direito', dur: 30, dica: 'Deitado, tornozelo sobre o joelho oposto, puxe a coxa.' },
  gluteoE: { nome: 'Glúteo (figura 4) · esquerdo', dur: 30, dica: 'Deitado, tornozelo sobre o joelho oposto.' },
  lombar: { nome: 'Joelhos ao peito', dur: 30, dica: 'Deitado, abrace os joelhos e respire fundo.' },
  caminhar: { nome: 'Caminhada leve para soltar', dur: 180, dica: 'Deixe a respiração e a FC baixarem antes de alongar.' },
};


for (const [k, e] of Object.entries(EX)) VOICE[`ex_${k}`] = `${e.nome.replace(' · ', ', ')}.`;

export function warmupRoutine(run, w) {
  const intense = run.kind === 'quinta' && w.tipo !== 'leve';
  if (run.kind === 'prova') {
    return {
      titulo: 'Aquecimento de prova',
      nota: 'Na maratona, o aquecimento de verdade é o início mais lento. Só solte o corpo na largada.',
      passos: ['trote', 'pernaFrente', 'quadril', 'pontaPe'],
      depoisDoAquecimento: null,
    };
  }
  if (intense) {
    return {
      titulo: 'Aquecimento completo',
      nota: 'Antes da sessão forte o corpo precisa chegar bem quente. Faça estes exercícios, corra os 2 km leves e depois as acelerações.',
      passos: ['trote', 'pernaFrente', 'pernaLado', 'quadril', 'afundo', 'skipping', 'anfersen', 'pontaPe'],
      depoisDoAquecimento: '4 acelerações progressivas de 15 a 20 s (começa leve, termina rápido, sem sprint), voltando caminhando.',
    };
  }
  return {
    titulo: 'Aquecimento leve',
    nota: run.kind === 'longao' ? 'O longão já é leve: os primeiros 1 a 2 km bem devagar completam o aquecimento.' : 'Os primeiros minutos de corrida, bem devagar, completam o aquecimento.',
    passos: ['trote', 'pernaFrente', 'pernaLado', 'quadril', 'anfersen'],
    depoisDoAquecimento: null,
  };
}

export function stretchRoutine(run, w) {
  const intense = run.kind === 'quinta' && w.tipo !== 'leve';
  if (run.kind === 'prova') {
    return {
      titulo: 'Depois da maratona',
      nota: 'Caminhe, hidrate e coma antes de qualquer coisa. Alongamento bem suave. Nos próximos dias, só caminhadas.',
      passos: ['caminhar', 'panturrilhaD', 'panturrilhaE', 'quadD', 'quadE', 'lombar'],
    };
  }
  if (run.kind === 'longao' || intense) {
    return {
      titulo: 'Alongamento completo',
      nota: 'Alongue sem dor: tensão leve, respiração lenta. Se algo doer de verdade, pare.',
      passos: ['caminhar', 'panturrilhaD', 'panturrilhaE', 'soleoD', 'soleoE', 'posteriorD', 'posteriorE', 'quadD', 'quadE', 'flexorD', 'flexorE', 'gluteoD', 'gluteoE', 'lombar'],
    };
  }
  return {
    titulo: 'Alongamento curto',
    nota: 'Alongue sem dor: tensão leve, respiração lenta.',
    passos: ['panturrilhaD', 'panturrilhaE', 'posteriorD', 'posteriorE', 'quadD', 'quadE', 'flexorD', 'flexorE'],
  };
}

export const exercise = (k) => EX[k];
export function routineSeconds(r) {
  return r.passos.reduce((s, k) => s + EX[k].dur, 0);
}
export function routineSteps(r, kind) {
  const steps = r.passos.map((k) => {
    const e = EX[k];
    const [label, sub] = e.nome.split(' · ');
    return { label, sub: sub || '', dur: e.dur, zone: null, kind, dica: e.dica, half: !!e.half, voice: [`ex_${k}`] };
  });
  if (r.depoisDoAquecimento) steps.push({ label: 'Corra os 2 km leves', sub: 'e faça as acelerações', dur: null, zone: 'leve', kind, dica: r.depoisDoAquecimento, voice: ['aceleracoes'] });
  return steps;
}
