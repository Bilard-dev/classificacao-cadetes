import { supabase, isSupabaseAtivo } from './supabaseClient';
import {
  ASP28_ROSTER_INICIAL,
  formatarRe,
  normalizarReDigits
} from '../data/asp28Roster';

const ROSTER_LOCAL_KEY = 'asp28_roster_oficial';
const CONFERENCIAS_LOCAL_KEY = 'asp28_conferencias_log';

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

  return Array.from(mapa.values());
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

  if (isSupabaseAtivo()) {
    try {
      const { data, error } = await supabase
        .from('notas_cadete_2cfo')
        .select('*')
        .eq('re', reFormatado)
        .maybeSingle();

      if (!error && data) {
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
          remoto: true
        };
      }
    } catch (e) {
      console.warn('[Asp28Service] Usando cache local do cadete:', e.message);
    }
  }

  return {
    notas: localNotas,
    condutas: localCondutas,
    notaAdminManual: localNotaAdminManual,
    ultimaSincronizacaoSge: localSgeSync,
    statusConferencia: 'pendente',
    remoto: false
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
  } catch (e) {}

  if (!isSupabaseAtivo()) {
    return { sucesso: true, remoto: false };
  }

  try {
    const payload = {
      re: reFormatado,
      atualizado_em: new Date().toISOString()
    };

    if (dados.nome) payload.nome_completo = dados.nome;
    if (dados.notas !== undefined) payload.notas_disciplinas = dados.notas;
    if (dados.condutas !== undefined) payload.condutas_meses = dados.condutas;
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
    return { sucesso: true, remoto: true };
  } catch (e) {
    console.warn('[Asp28Service] Falha ao sincronizar no Supabase (mantido localmente):', e.message);
    return { sucesso: true, remoto: false, erro: e.message };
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
