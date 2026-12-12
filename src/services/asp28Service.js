import { supabase, isSupabaseAtivo } from './supabaseClient';
import {
  ASP28_ROSTER_INICIAL,
  formatarRe,
  normalizarReDigits
} from '../data/asp28Roster';
import { extrairPendenciasProvasDeNotas } from '../utils/boletimHelpers';

const ROSTER_LOCAL_KEY = 'asp28_roster_oficial';
const CONFERENCIAS_LOCAL_KEY = 'asp28_conferencias_log';
const RES_REMOVIDOS_TURMA = new Set(['2500485']);

function cadeteKey(re, sufixo) {
  const digits = normalizarReDigits(re) || 'anon';
  return `asp28_${digits}_${sufixo}`;
}

function parseNotaNum(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = parseFloat(String(val).replace(',', '.').trim());
  return isNaN(n) ? null : n;
}

/**
 * Obtém o roster local (mesclando lista inicial do código + lista importada pelo Admin no navegador)
 */
export function obterRosterLocal() {
  const mapa = new Map();
  ASP28_ROSTER_INICIAL.forEach(c => {
    const key = normalizarReDigits(c.re);
    if (key) mapa.set(key, { ...c, re: formatarRe(c.re) });
  });

  try {
    const raw = localStorage.getItem(ROSTER_LOCAL_KEY);
    if (raw) {
      const lista = JSON.parse(raw);
      if (Array.isArray(lista)) {
        lista.forEach(c => {
          const key = normalizarReDigits(c.re);
          if (key) {
            mapa.set(key, {
              ...(mapa.get(key) || {}),
              ...c,
              re: formatarRe(c.re)
            });
          }
        });
      }
    }
  } catch (e) {}

  return Array.from(mapa.values()).filter(c => !RES_REMOVIDOS_TURMA.has(normalizarReDigits(c.re)));
}

/**
 * Busca um cadete pelo RE no Supabase (se ativo) e no roster local.
 */
export async function buscarCadetePorRe(reInput) {
  const digits = normalizarReDigits(reInput);
  if (!digits) return null;
  const reFormatado = formatarRe(digits);

  // 1. Tentar no Supabase primeiro
  if (isSupabaseAtivo()) {
    try {
      const { data, error } = await supabase
        .from('cadetes_asp28')
        .select('*')
        .or(`re.eq.${reFormatado},re.eq.${digits}`)
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        return {
          re: formatarRe(data.re),
          qra: data.qra || '',
          nome: data.nome_completo,
          cia: data.cia || '2º CFO · Asp 28',
          nota1Cfo: data.nota_1cfo !== null && data.nota_1cfo !== undefined ? Number(data.nota_1cfo).toFixed(3).replace('.', ',') : null,
          pos1Cfo: data.classificacao_1cfo ?? null,
          notaAdmin2Cfo: data.nota_admin_2cfo !== null && data.nota_admin_2cfo !== undefined ? Number(data.nota_admin_2cfo).toFixed(3).replace('.', ',') : null,
          posAdmin2Cfo: data.classificacao_admin_2cfo ?? null,
          origem: 'supabase'
        };
      }
    } catch (e) {
      console.warn('[Asp28Service] Fallback para lista local na busca de RE:', e.message);
    }
  }

  // 2. Buscar na lista local (exato por 7 caracteres, ou prefixo único se digitar 6 números)
  const listaLocal = obterRosterLocal();
  let encontrado = listaLocal.find(c => normalizarReDigits(c.re) === digits);
  if (!encontrado && digits.length === 6) {
    const matchesPrefixo = listaLocal.filter(c => normalizarReDigits(c.re).startsWith(digits));
    if (matchesPrefixo.length === 1) {
      encontrado = matchesPrefixo[0];
    }
  }
  return encontrado ? { ...encontrado, origem: 'local' } : null;
}

/**
 * Carrega notas das disciplinas, condutas e nota admin informada para o RE específico.
 * Sempre retorna estado limpo ({}, Array(12).fill('')) se for o primeiro acesso daquele RE.
 */
export async function carregarDadosCadete(re) {
  const reFormatado = formatarRe(re);

  let localNotas = {};
  let localCondutas = Array(12).fill('');
  let localNotaAdminManual = '';
  let localSgeSync = null;

  try {
    const n = localStorage.getItem(cadeteKey(re, 'notas'));
    if (n) localNotas = JSON.parse(n) || {};
  } catch (e) {}

  try {
    const c = localStorage.getItem(cadeteKey(re, 'condutas'));
    if (c) {
      const parsed = JSON.parse(c);
      if (Array.isArray(parsed) && parsed.length === 12) {
        localCondutas = parsed.map(v => (v !== null && v !== undefined ? String(v) : ''));
      }
    }
  } catch (e) {}

  try {
    const adm = localStorage.getItem(cadeteKey(re, 'nota_admin'));
    if (adm !== null) localNotaAdminManual = adm;
  } catch (e) {}

  try {
    const sync = localStorage.getItem(cadeteKey(re, 'sge_sync'));
    if (sync) localSgeSync = sync;
  } catch (e) {}

  let erroRemoto = null;

  if (isSupabaseAtivo()) {
    try {
      const { data, error } = await supabase
        .from('notas_cadete_2cfo')
        .select('*')
        .eq('re', reFormatado)
        .maybeSingle();

      if (error) {
        erroRemoto = error.message || String(error);
        console.warn('[Asp28Service] Erro ao ler do Supabase:', erroRemoto);
      } else if (data) {
        const notasRemotas = data.notas_disciplinas && typeof data.notas_disciplinas === 'object' ? data.notas_disciplinas : localNotas;
        const condutasRemotas =
          Array.isArray(data.condutas_meses) && data.condutas_meses.length === 12
            ? data.condutas_meses.map(v => (v !== null && v !== undefined ? String(v) : ''))
            : localCondutas;
        const adminRemota =
          data.nota_admin_informada !== null && data.nota_admin_informada !== undefined
            ? Number(data.nota_admin_informada).toFixed(3).replace('.', ',')
            : localNotaAdminManual;
        const sgeSyncRemoto = data.ultima_sincronizacao_sge || localSgeSync;

        try {
          localStorage.setItem(cadeteKey(re, 'notas'), JSON.stringify(notasRemotas));
          localStorage.setItem(cadeteKey(re, 'condutas'), JSON.stringify(condutasRemotas));
          if (adminRemota) localStorage.setItem(cadeteKey(re, 'nota_admin'), adminRemota);
          if (sgeSyncRemoto) localStorage.setItem(cadeteKey(re, 'sge_sync'), sgeSyncRemoto);
        } catch (e) {}

        return {
          notas: notasRemotas,
          condutas: condutasRemotas,
          notaAdminManual: adminRemota,
          ultimaSincronizacaoSge: sgeSyncRemoto,
          statusConferencia: data.status_conferencia || 'pendente',
          remoto: true,
          erroRemoto: null
        };
      }
    } catch (e) {
      erroRemoto = e.message || String(e);
      console.warn('[Asp28Service] Usando cache local do cadete:', erroRemoto);
    }
  }

  return {
    notas: localNotas,
    condutas: localCondutas,
    notaAdminManual: localNotaAdminManual,
    ultimaSincronizacaoSge: localSgeSync,
    statusConferencia: 'pendente',
    remoto: false,
    erroRemoto
  };
}

/**
 * Persiste o estado acadêmico do cadete (localStorage imediato + upsert Supabase).
 */
export async function salvarDadosCadete(re, dados = {}) {
  const reFormatado = formatarRe(re);

  try {
    if (dados.notas !== undefined) {
      localStorage.setItem(cadeteKey(re, 'notas'), JSON.stringify(dados.notas));
    }
    if (dados.condutas !== undefined) {
      localStorage.setItem(cadeteKey(re, 'condutas'), JSON.stringify(dados.condutas));
    }
    if (dados.notaAdminManual !== undefined) {
      localStorage.setItem(cadeteKey(re, 'nota_admin'), String(dados.notaAdminManual));
    }
    if (dados.ultimaSincronizacaoSge) {
      localStorage.setItem(cadeteKey(re, 'sge_sync'), dados.ultimaSincronizacaoSge);
    }

    // Salva resumo leve local (sem notas individuais por disciplina) para consulta do Admin offline
    const resumoAtualRaw = localStorage.getItem(cadeteKey(re, 'resumo'));
    const resumoAtual = resumoAtualRaw ? JSON.parse(resumoAtualRaw) : {};
    const novoResumo = {
      ...resumoAtual,
      re: reFormatado,
      ...(dados.qra !== undefined ? { qra: dados.qra } : {}),
      ...(dados.nome !== undefined ? { nome_completo: dados.nome } : {}),
      ...(dados.materiasPreenchidas !== undefined ? { materias_preenchidas: dados.materiasPreenchidas } : {}),
      ...(dados.mesesConduta !== undefined ? { meses_conduta: dados.mesesConduta } : {}),
      ...(dados.notaP2 !== undefined ? { nota_calculada_p2: parseNotaNum(dados.notaP2) } : {}),
      ...(dados.notaP1 !== undefined ? { nota_calculada_p1: parseNotaNum(dados.notaP1) } : {}),
      ...(dados.notaCalculada2Cfo !== undefined ? { nota_calculada_2cfo: parseNotaNum(dados.notaCalculada2Cfo) } : {}),
      ...(dados.notaAdminManual !== undefined ? { nota_admin_informada: parseNotaNum(dados.notaAdminManual) } : {}),
      ...(dados.diferenca !== undefined ? { diferenca: parseNotaNum(dados.diferenca) } : {}),
      ...(dados.statusConferencia !== undefined ? { status_conferencia: dados.statusConferencia } : {}),
      ...(dados.notas !== undefined ? { provas_pendentes: extrairPendenciasProvasDeNotas(dados.notas) } : {}),
      atualizado_em: new Date().toISOString()
    };
    localStorage.setItem(cadeteKey(re, 'resumo'), JSON.stringify(novoResumo));
  } catch (e) {}

  if (!isSupabaseAtivo()) {
    return { sucesso: true, remoto: false };
  }

  try {
    const payload = {
      re: reFormatado,
      atualizado_em: new Date().toISOString()
    };

    if (dados.qra !== undefined) payload.qra = dados.qra;
    if (dados.nome) payload.nome_completo = dados.nome;
    if (dados.notas !== undefined) payload.notas_disciplinas = dados.notas;
    if (dados.condutas !== undefined) payload.condutas_meses = dados.condutas;
    if (dados.materiasPreenchidas !== undefined) payload.materias_preenchidas = Number(dados.materiasPreenchidas);
    if (dados.mesesConduta !== undefined) payload.meses_conduta = Number(dados.mesesConduta);
    if (dados.notaAdminManual !== undefined) payload.nota_admin_informada = parseNotaNum(dados.notaAdminManual);
    if (dados.notaP2 !== undefined) payload.nota_calculada_p2 = parseNotaNum(dados.notaP2);
    if (dados.notaP1 !== undefined) payload.nota_calculada_p1 = parseNotaNum(dados.notaP1);
    if (dados.notaCalculada2Cfo !== undefined) payload.nota_calculada_2cfo = parseNotaNum(dados.notaCalculada2Cfo);
    if (dados.diferenca !== undefined) payload.diferenca = parseNotaNum(dados.diferenca);
    if (dados.statusConferencia !== undefined) payload.status_conferencia = dados.statusConferencia;
    if (dados.ultimaSincronizacaoSge !== undefined) payload.ultima_sincronizacao_sge = dados.ultimaSincronizacaoSge;

    const { error } = await supabase
      .from('notas_cadete_2cfo')
      .upsert(payload, { onConflict: 're' });

    if (error) throw error;
    return { sucesso: true, remoto: true, erro: null };
  } catch (e) {
    console.warn('[Asp28Service] Falha ao sincronizar no Supabase (mantido localmente):', e.message);
    return { sucesso: false, remoto: false, erro: e.message || String(e), code: e.code || null };
  }
}

/**
 * Registra uma conferência OK ou apontamento de divergência contra a nota da Administração.
 */
export async function registrarConferenciaOuDivergencia(registro) {
  const itemLocal = {
    id: `conf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ...registro,
    re: formatarRe(registro.re),
    criado_em: new Date().toISOString()
  };

  try {
    const raw = localStorage.getItem(CONFERENCIAS_LOCAL_KEY);
    const lista = raw ? JSON.parse(raw) : [];
    lista.unshift(itemLocal);
    localStorage.setItem(CONFERENCIAS_LOCAL_KEY, JSON.stringify(lista.slice(0, 500)));
  } catch (e) {}

  if (!isSupabaseAtivo()) {
    return { sucesso: true, remoto: false, item: itemLocal };
  }

  try {
    const { data, error } = await supabase
      .from('conferencias_divergencias')
      .insert({
        re: formatarRe(registro.re),
        nome_completo: registro.nome_completo,
        nota_admin_2cfo: parseNotaNum(registro.nota_admin_2cfo),
        nota_calculada_2cfo: parseNotaNum(registro.nota_calculada_2cfo),
        nota_p2: parseNotaNum(registro.nota_p2),
        nota_p1: parseNotaNum(registro.nota_p1),
        diferenca: parseNotaNum(registro.diferenca),
        status: registro.status,
        justificativa: registro.justificativa || '',
        codigo_comprovante: registro.codigo_comprovante || ''
      })
      .select()
      .single();

    if (error) throw error;
    return { sucesso: true, remoto: true, item: data || itemLocal };
  } catch (e) {
    console.warn('[Asp28Service] Conferência salva apenas localmente:', e.message);
    return { sucesso: true, remoto: false, item: itemLocal };
  }
}

/**
 * Importa lista da Turma Asp 28 (RE, Nome Completo e opcionalmente Nota Admin 2º CFO) no Admin.
 */
export async function importarListaTurmaAdmin(cadetes = []) {
  const normalizados = cadetes
    .filter(c => normalizarReDigits(c.re) && String(c.nome || '').trim())
    .map(c => ({
      re: formatarRe(c.re),
      qra: c.qra ? String(c.qra).trim().toUpperCase() : '',
      nome: String(c.nome).trim().toUpperCase(),
      cia: c.cia || '2º CFO · Asp 28',
      nota1Cfo: c.nota1Cfo || null,
      pos1Cfo: c.pos1Cfo ?? null,
      notaAdmin2Cfo: c.notaAdmin2Cfo || null,
      posAdmin2Cfo: c.posAdmin2Cfo ?? null
    }));

  // Mesclar com roster local
  const atuais = obterRosterLocal();
  const mapa = new Map(atuais.map(c => [normalizarReDigits(c.re), c]));
  normalizados.forEach(c => {
    const k = normalizarReDigits(c.re);
    mapa.set(k, { ...(mapa.get(k) || {}), ...c });
  });
  const listaFinal = Array.from(mapa.values());

  try {
    localStorage.setItem(ROSTER_LOCAL_KEY, JSON.stringify(listaFinal));
  } catch (e) {}

  if (!isSupabaseAtivo()) {
    return { sucesso: true, remoto: false, total: normalizados.length };
  }

  try {
    const rows = normalizados.map(c => ({
      re: c.re,
      qra: c.qra || null,
      nome_completo: c.nome,
      cia: c.cia,
      nota_admin_2cfo: parseNotaNum(c.notaAdmin2Cfo),
      classificacao_admin_2cfo: c.posAdmin2Cfo ? Number(c.posAdmin2Cfo) : null,
      nota_1cfo: parseNotaNum(c.nota1Cfo),
      classificacao_1cfo: c.pos1Cfo ? Number(c.pos1Cfo) : null,
      atualizado_em: new Date().toISOString()
    }));

    const { error } = await supabase
      .from('cadetes_asp28')
      .upsert(rows, { onConflict: 're' });

    if (error) throw error;
    return { sucesso: true, remoto: true, total: rows.length };
  } catch (e) {
    console.warn('[Asp28Service] Lista salva localmente; erro Supabase:', e.message);
    return { sucesso: true, remoto: false, total: normalizados.length, erro: e.message };
  }
}

/**
 * Carrega todas as conferências/divergências registradas (para o Painel Admin).
 */
export async function listarConferenciasAdmin() {
  let locais = [];
  try {
    const raw = localStorage.getItem(CONFERENCIAS_LOCAL_KEY);
    if (raw) locais = JSON.parse(raw) || [];
  } catch (e) {}

  if (!isSupabaseAtivo()) {
    return { itens: locais, remoto: false };
  }

  try {
    const { data, error } = await supabase
      .from('conferencias_divergencias')
      .select('*')
      .order('criado_em', { ascending: false })
      .limit(500);

    if (error) throw error;
    return { itens: data || locais, remoto: true };
  } catch (e) {
    return { itens: locais, remoto: false };
  }
}

/**
 * Carrega o Ranking Provisório do 2º CFO (APENAS notas finais P2/P1/Média Final e % de preenchimento,
 * sem expor notas individuais por disciplina) e a lista de quem ainda falta preencher.
 */
export async function listarRankingProvisorioAdmin() {
  const rosterBase = obterRosterLocal();
  const mapaRoster = new Map(rosterBase.map(c => [normalizarReDigits(c.re), c]));
  const mapaResumos = new Map();
  let remoto = false;
  let erroRemoto = null;

  // 1. Ler resumos locais disponíveis no navegador
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('asp28_') && k.endsWith('_resumo')) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const reKey = normalizarReDigits(parsed.re);
        if (reKey) mapaResumos.set(reKey, parsed);
      }
    }
  } catch (e) {}

  // 2. Se Supabase estiver ativo, buscar roster + resumos (sem notas_disciplinas!)
  if (isSupabaseAtivo()) {
    try {
      const [{ data: cadetesDb }, { data: notasDb, error: errNotas }] = await Promise.all([
        supabase.from('cadetes_asp28').select('re, qra, nome_completo, nota_admin_2cfo, classificacao_admin_2cfo, nota_1cfo, classificacao_1cfo'),
        supabase
          .from('notas_cadete_2cfo')
          .select('re, qra, nome_completo, materias_preenchidas, meses_conduta, nota_calculada_p2, nota_calculada_p1, nota_calculada_2cfo, nota_admin_informada, diferenca, status_conferencia, atualizado_em, notas_disciplinas')
      ]);

      if (Array.isArray(cadetesDb)) {
        cadetesDb.forEach(c => {
          const key = normalizarReDigits(c.re);
          if (!key || RES_REMOVIDOS_TURMA.has(key)) return;
          mapaRoster.set(key, {
            ...(mapaRoster.get(key) || {}),
            re: formatarRe(c.re),
            qra: c.qra || (mapaRoster.get(key)?.qra || ''),
            nome: c.nome_completo,
            notaAdmin2Cfo: c.nota_admin_2cfo !== null && c.nota_admin_2cfo !== undefined ? Number(c.nota_admin_2cfo).toFixed(3).replace('.', ',') : (mapaRoster.get(key)?.notaAdmin2Cfo || null),
            nota1Cfo: c.nota_1cfo !== null && c.nota_1cfo !== undefined ? Number(c.nota_1cfo).toFixed(3).replace('.', ',') : (mapaRoster.get(key)?.nota1Cfo || null),
            pos1Cfo: c.classificacao_1cfo ?? (mapaRoster.get(key)?.pos1Cfo ?? null)
          });
        });
      }

      if (errNotas) {
        erroRemoto = errNotas.message || String(errNotas);
      } else if (Array.isArray(notasDb)) {
        remoto = true;
        notasDb.forEach(n => {
          const key = normalizarReDigits(n.re);
          if (key) mapaResumos.set(key, n);
        });
      }
    } catch (e) {
      erroRemoto = e.message || String(e);
      console.warn('[Asp28Service] Ranking provisório carregado via cache local:', erroRemoto);
    }
  }

  // 3. Consolidar todos os 198 cadetes com status de preenchimento e notas finais
  const todos = [];
  mapaRoster.forEach((cad, key) => {
    const res = mapaResumos.get(key);
    const matPreenchidas = Number(res?.materias_preenchidas || 0);
    const mesesConduta = Number(res?.meses_conduta || 0);
    const p2 = res?.nota_calculada_p2 !== null && res?.nota_calculada_p2 !== undefined ? Number(res.nota_calculada_p2) : null;
    const p1 = res?.nota_calculada_p1 !== null && res?.nota_calculada_p1 !== undefined ? Number(res.nota_calculada_p1) : null;
    const media2Cfo = res?.nota_calculada_2cfo !== null && res?.nota_calculada_2cfo !== undefined ? Number(res.nota_calculada_2cfo) : null;
    const notaAdmin = res?.nota_admin_informada !== null && res?.nota_admin_informada !== undefined
      ? Number(res.nota_admin_informada)
      : parseNotaNum(cad.notaAdmin2Cfo);
    const dif = notaAdmin !== null && media2Cfo !== null ? (notaAdmin - media2Cfo) : null;

    const temLancamento = matPreenchidas > 0 || mesesConduta > 0;
    const completo = matPreenchidas >= 29 && mesesConduta >= 11;
    const situacaoPreenchimento = completo ? 'completo' : (temLancamento ? 'parcial' : 'pendente');
    const provasPendentes = res?.notas_disciplinas
      ? extrairPendenciasProvasDeNotas(res.notas_disciplinas)
      : (Array.isArray(res?.provas_pendentes) ? res.provas_pendentes : []);

    todos.push({
      re: formatarRe(cad.re),
      qra: cad.qra || res?.qra || '',
      nome: cad.nome || res?.nome_completo || '',
      pos1Cfo: cad.pos1Cfo ?? null,
      nota1Cfo: parseNotaNum(cad.nota1Cfo),
      materiasPreenchidas: matPreenchidas,
      mesesConduta,
      p2,
      p1,
      media2Cfo,
      notaAdmin,
      diferenca: dif,
      statusConferencia: res?.status_conferencia || 'pendente',
      situacaoPreenchimento,
      provasPendentes,
      atualizadoEm: res?.atualizado_em || null
    });
  });

  // Ranking ordenado pela Média Final do 2º CFO (decrescente)
  const ranking = todos
    .filter(c => c.situacaoPreenchimento !== 'pendente' && c.media2Cfo !== null)
    .sort((a, b) => {
      if (Math.abs((b.media2Cfo ?? -1) - (a.media2Cfo ?? -1)) > 0.0001) {
        return (b.media2Cfo ?? -1) - (a.media2Cfo ?? -1);
      }
      if (a.pos1Cfo && b.pos1Cfo) return a.pos1Cfo - b.pos1Cfo;
      return a.nome.localeCompare(b.nome);
    })
    .map((c, idx) => ({ ...c, posProvisoria: idx + 1 }));

  // Lista de quem ainda falta preencher (0/29 ou incompleto)
  const pendentes = todos
    .filter(c => c.situacaoPreenchimento !== 'completo')
    .sort((a, b) => {
      if (a.situacaoPreenchimento !== b.situacaoPreenchimento) {
        return a.situacaoPreenchimento === 'pendente' ? -1 : 1;
      }
      return (a.qra || a.nome).localeCompare(b.qra || b.nome);
    });

  const completos = todos.filter(c => c.situacaoPreenchimento === 'completo').length;
  const parciais = todos.filter(c => c.situacaoPreenchimento === 'parcial').length;
  const naoIniciaram = todos.filter(c => c.situacaoPreenchimento === 'pendente').length;

  return {
    ranking,
    pendentes,
    todos,
    resumo: {
      totalTurma: todos.length,
      completos,
      parciais,
      naoIniciaram,
      comAlgumLancamento: completos + parciais,
      faltamCompletar: parciais + naoIniciaram
    },
    remoto,
    erroRemoto
  };
}

/**
 * Classificação Prévia pública (restrita a cadetes que completaram 29/29 matérias e 11/11 meses de Conduta).
 * Retorna apenas notas finais (P2, P1 e Média 2º CFO), sem notas individuais de disciplinas.
 */
export async function listarClassificacaoPreviaCompletos() {
  const { ranking, resumo, remoto, erroRemoto } = await listarRankingProvisorioAdmin();
  const lista = ranking
    .filter(c => c.situacaoPreenchimento === 'completo' && c.media2Cfo !== null)
    .map((c, idx) => ({
      ...c,
      posPrevia: idx + 1
    }));

  return {
    lista,
    totalCompletos: lista.length,
    totalTurma: resumo.totalTurma,
    remoto,
    erroRemoto
  };
}
