import React, { useEffect, useMemo, useState } from 'react';
import { formatarRe, normalizarReDigits } from '../data/asp28Roster';
import { AVALIACAO_OFICIAL_2CFO } from '../data/avaliacaoOficial2Cfo';
import {
  importarListaTurmaAdmin,
  listarConferenciasAdmin,
  listarRankingProvisorioAdmin,
  obterRosterLocal
} from '../services/asp28Service';
import { isSupabaseAtivo } from '../services/supabaseClient';

const MAPA_OFICIAL_POR_RE = new Map(
  AVALIACAO_OFICIAL_2CFO.map(o => [normalizarReDigits(o.re), o])
);

function formatMil(v) {
  if (v === null || v === undefined || isNaN(v)) return '—';
  return Number(v).toFixed(3).replace('.', ',');
}

function formatarDataCurta(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function textoSituacaoCadete(c) {
  if (c.situacaoPreenchimento === 'completo') return 'Terminou (Completo)';
  if (c.situacaoPreenchimento === 'parcial') return `Preenchendo (${c.materiasPreenchidas}/29 mat · ${c.mesesConduta}/11m P1)`;
  if (c.situacaoPreenchimento === 'acessou_sem_notas') return 'Acessou, s/ notas';
  return 'Nunca acessou';
}

function renderBadgeSituacao(c) {
  if (c.situacaoPreenchimento === 'completo') {
    return (
      <span className="chip ok" style={{ fontSize: '11px' }}>
        ✓ Terminou
      </span>
    );
  }
  if (c.situacaoPreenchimento === 'parcial') {
    return (
      <span className="chip warn" style={{ fontSize: '11px' }}>
        📝 Preenchendo (falta terminar)
      </span>
    );
  }
  if (c.situacaoPreenchimento === 'acessou_sem_notas') {
    return (
      <span
        className="chip"
        style={{
          fontSize: '11px',
          background: '#eff6ff',
          borderColor: '#bfdbfe',
          color: '#1d4ed8'
        }}
      >
        👀 Acessou s/ notas
      </span>
    );
  }
  return (
    <span
      className="chip"
      style={{
        fontSize: '11px',
        background: '#fef2f2',
        borderColor: '#fecaca',
        color: '#b91c1c'
      }}
    >
      🚫 Nunca acessou
    </span>
  );
}

function parseListaTexto(texto) {
  if (!texto || !texto.trim()) return [];
  const linhas = texto.replace(/\r\n/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
  const resultado = [];
  const seen = new Set();

  for (const linha of linhas) {
    const up = linha.toUpperCase();
    if ((up.includes('RE') && up.includes('NOME')) || up.startsWith('COD')) continue;

    let partes = linha.includes('\t')
      ? linha.split('\t').map(p => p.trim())
      : linha.includes(';')
      ? linha.split(';').map(p => p.trim())
      : linha.split(/\s{2,}/).map(p => p.trim());

    if (partes.length < 2) {
      const m = linha.match(/(\d{6}-?[0-9A-Za-z])\s+([A-ZÀ-Úa-zà-ú0-9\.\s]+?)(?:\s+(\d+[.,]\d+))?$/);
      if (m) {
        partes = [m[1], m[2].trim(), m[3] || ''];
      } else {
        continue;
      }
    }

    let re = '';
    const textos = [];
    let notaAdmin = null;
    let posAdmin = null;

    for (const p of partes) {
      const clean = p.trim();
      if (!clean) continue;
      if (!re && /^\d{6}-?[0-9A-Za-z]$/.test(clean.replace(/\s+/g, ''))) {
        re = formatarRe(clean);
      } else if (!re && /^\d{6}$/.test(clean.replace(/[^0-9]/g, '')) && clean.length === 6) {
        re = formatarRe(clean);
      } else if (!posAdmin && /^\d{1,3}[º°]?$/.test(clean) && textos.length === 0) {
        posAdmin = parseInt(clean.replace(/\D/g, ''), 10);
      } else if (/^\d{1,2}[.,]\d{1,3}$/.test(clean)) {
        notaAdmin = clean.replace('.', ',');
      } else if (clean.length >= 2 && /[A-Za-zÀ-ú]/.test(clean)) {
        textos.push(clean.toUpperCase());
      }
    }

    const qra = textos.length >= 2 ? textos[0] : '';
    const nome = textos.length >= 2 ? textos[1] : (textos[0] || '');

    const key = normalizarReDigits(re);
    if (key && nome && !seen.has(key)) {
      seen.add(key);
      resultado.push({
        re: formatarRe(key),
        qra,
        nome,
        notaAdmin2Cfo: notaAdmin,
        posAdmin2Cfo: posAdmin
      });
    }
  }

  return resultado;
}

export default function AdminAsp28Panel({ onSairAdmin }) {
  const [abaAdmin, setAbaAdmin] = useState('ranking'); // 'ranking' | 'faltam' | 'acessos' | 'divergencias' | 'base'
  const [rankingData, setRankingData] = useState({
    ranking: [],
    pendentes: [],
    todos: [],
    resumo: {
      totalTurma: 197,
      completos: 0,
      parciais: 0,
      acessaramSemNotas: 0,
      nuncaAcessaram: 197,
      jaAcessou: 0,
      naoIniciaram: 197,
      comAlgumLancamento: 0,
      faltamCompletar: 197
    }
  });
  const [filtroRanking, setFiltroRanking] = useState('todos'); // 'todos' | 'completos' | 'parcial' | 'divergentes'
  const [filtroFaltam, setFiltroFaltam] = useState('todos'); // 'todos' | 'parcial' | 'acessou_sem_notas' | 'nunca_acessou'
  const [filtroAcessos, setFiltroAcessos] = useState('todos'); // 'todos' | 'acessaram' | 'nunca_acessou' | 'parcial' | 'completos'
  const [filtroOficial, setFiltroOficial] = useState('todos'); // 'todos' | 'divergentes' | 'adm_menor' | 'adm_maior' | 'conferem' | 'com_notas' | 'sem_notas'
  const [buscaRanking, setBuscaRanking] = useState('');
  const [buscaFaltam, setBuscaFaltam] = useState('');
  const [buscaAcessos, setBuscaAcessos] = useState('');
  const [buscaOficial, setBuscaOficial] = useState('');

  const [textoImportacao, setTextoImportacao] = useState('');
  const [roster, setRoster] = useState(() => obterRosterLocal());
  const [conferencias, setConferencias] = useState([]);
  const [filtroConf, setFiltroConf] = useState('todos');
  const [buscaRoster, setBuscaRoster] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [carregando, setCarregando] = useState(false);

  const carregarDadosAdmin = async () => {
    setCarregando(true);
    try {
      const [confRes, rankRes] = await Promise.all([
        listarConferenciasAdmin(),
        listarRankingProvisorioAdmin()
      ]);
      setConferencias(confRes.itens || []);
      setRankingData(rankRes);
      setRoster(obterRosterLocal());
      if (rankRes.erroRemoto) {
        setStatusMsg({
          tipo: 'error',
          msg: `⚠️ Falha ao consultar o Supabase (${rankRes.erroRemoto}). Execute os comandos GRANT do arquivo supabase/schema.sql no SQL Editor.`
        });
      }
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarDadosAdmin();
  }, []);

  const { avaliacaoOficialLista, resumoOficial } = useMemo(() => {
    const mapaTodos = new Map((rankingData.todos || []).map(c => [normalizarReDigits(c.re), c]));
    const mapaPosRank = new Map((rankingData.ranking || []).map(c => [normalizarReDigits(c.re), c.posProvisoria]));

    const lista = AVALIACAO_OFICIAL_2CFO.map(o => {
      const key = normalizarReDigits(o.re);
      const cad = mapaTodos.get(key);
      const jaInseriu = Boolean(
        cad &&
        cad.media2Cfo !== null &&
        (cad.situacaoPreenchimento === 'completo' || cad.situacaoPreenchimento === 'parcial')
      );
      const dif = jaInseriu ? (o.notaOficial - cad.media2Cfo) : null;
      const temDivergencia = jaInseriu && Math.abs(dif) > 0.002;
      return {
        posOficial: o.posOficial,
        re: formatarRe(o.re),
        qra: cad?.qra || '',
        nome: cad?.nome || o.nome.toUpperCase(),
        notaOficial: o.notaOficial,
        foraDaOrdem: o.posOficial >= 191,
        jaAcessou: Boolean(cad?.jaAcessou),
        jaInseriu,
        completo: cad?.situacaoPreenchimento === 'completo',
        materiasPreenchidas: cad?.materiasPreenchidas ?? 0,
        mesesConduta: cad?.mesesConduta ?? 0,
        p2: cad?.p2 ?? null,
        p1: cad?.p1 ?? null,
        media2Cfo: cad?.media2Cfo ?? null,
        posProvisoria: mapaPosRank.get(key) ?? null,
        provasPendentes: cad?.provasPendentes || [],
        notaDigitadaAluno: cad?.notaAdmin ?? null,
        difOficialVsCadete: dif,
        temDivergencia
      };
    });

    const comNotas = lista.filter(x => x.jaInseriu).length;
    const divergentes = lista.filter(x => x.temDivergencia).length;
    const admMenor = lista.filter(x => x.temDivergencia && x.difOficialVsCadete < -0.002).length;
    const admMaior = lista.filter(x => x.temDivergencia && x.difOficialVsCadete > 0.002).length;
    const conferem = lista.filter(x => x.jaInseriu && !x.temDivergencia).length;

    return {
      avaliacaoOficialLista: lista,
      resumoOficial: {
        total: lista.length,
        comNotas,
        divergentes,
        admMenor,
        admMaior,
        conferem,
        semNotas: lista.length - comNotas
      }
    };
  }, [rankingData.todos, rankingData.ranking]);

  const avaliacaoOficialFiltrada = useMemo(() => {
    let base = avaliacaoOficialLista;
    if (filtroOficial === 'divergentes') {
      base = base.filter(x => x.temDivergencia);
    } else if (filtroOficial === 'adm_menor') {
      base = base.filter(x => x.temDivergencia && x.difOficialVsCadete < -0.002);
    } else if (filtroOficial === 'adm_maior') {
      base = base.filter(x => x.temDivergencia && x.difOficialVsCadete > 0.002);
    } else if (filtroOficial === 'conferem') {
      base = base.filter(x => x.jaInseriu && !x.temDivergencia);
    } else if (filtroOficial === 'com_notas') {
      base = base.filter(x => x.jaInseriu);
    } else if (filtroOficial === 'sem_notas') {
      base = base.filter(x => !x.jaInseriu);
    }
    if (buscaOficial.trim()) {
      const b = buscaOficial.toLowerCase();
      base = base.filter(x =>
        String(x.posOficial).includes(b) ||
        String(x.re).toLowerCase().includes(b) ||
        String(x.qra).toLowerCase().includes(b) ||
        String(x.nome).toLowerCase().includes(b)
      );
    }
    return base;
  }, [avaliacaoOficialLista, filtroOficial, buscaOficial]);

  const rankingFiltrado = useMemo(() => {
    let base = rankingData.ranking || [];
    if (filtroRanking === 'completos') {
      base = base.filter(c => c.situacaoPreenchimento === 'completo');
    } else if (filtroRanking === 'parcial') {
      base = base.filter(c => c.situacaoPreenchimento === 'parcial');
    } else if (filtroRanking === 'divergentes') {
      base = base.filter(c => {
        const ofi = MAPA_OFICIAL_POR_RE.get(normalizarReDigits(c.re));
        return ofi && c.media2Cfo !== null && Math.abs(ofi.notaOficial - c.media2Cfo) > 0.002;
      });
    }
    if (buscaRanking.trim()) {
      const b = buscaRanking.toLowerCase();
      base = base.filter(c =>
        String(c.nome).toLowerCase().includes(b) ||
        String(c.qra).toLowerCase().includes(b) ||
        String(c.re).toLowerCase().includes(b)
      );
    }
    return base;
  }, [rankingData.ranking, filtroRanking, buscaRanking]);

  const pendentesFiltrados = useMemo(() => {
    let base = rankingData.pendentes || [];
    if (filtroFaltam === 'parcial') {
      base = base.filter(c => c.situacaoPreenchimento === 'parcial');
    } else if (filtroFaltam === 'acessou_sem_notas') {
      base = base.filter(c => c.situacaoPreenchimento === 'acessou_sem_notas');
    } else if (filtroFaltam === 'nunca_acessou') {
      base = base.filter(c => c.situacaoPreenchimento === 'pendente');
    }
    if (buscaFaltam.trim()) {
      const b = buscaFaltam.toLowerCase();
      base = base.filter(c =>
        String(c.nome).toLowerCase().includes(b) ||
        String(c.qra).toLowerCase().includes(b) ||
        String(c.re).toLowerCase().includes(b)
      );
    }
    return base;
  }, [rankingData.pendentes, filtroFaltam, buscaFaltam]);

  const acessosFiltrados = useMemo(() => {
    const ordem = { parcial: 0, acessou_sem_notas: 1, pendente: 2, completo: 3 };
    let base = [...(rankingData.todos || [])].sort((a, b) => {
      const oa = ordem[a.situacaoPreenchimento] ?? 9;
      const ob = ordem[b.situacaoPreenchimento] ?? 9;
      if (oa !== ob) return oa - ob;
      return (a.qra || a.nome).localeCompare(b.qra || b.nome);
    });
    if (filtroAcessos === 'acessaram') {
      base = base.filter(c => c.jaAcessou);
    } else if (filtroAcessos === 'nunca_acessou') {
      base = base.filter(c => !c.jaAcessou);
    } else if (filtroAcessos === 'parcial') {
      base = base.filter(c => c.situacaoPreenchimento === 'parcial');
    } else if (filtroAcessos === 'completos') {
      base = base.filter(c => c.situacaoPreenchimento === 'completo');
    }
    if (buscaAcessos.trim()) {
      const b = buscaAcessos.toLowerCase();
      base = base.filter(c =>
        String(c.nome).toLowerCase().includes(b) ||
        String(c.qra).toLowerCase().includes(b) ||
        String(c.re).toLowerCase().includes(b)
      );
    }
    return base;
  }, [rankingData.todos, filtroAcessos, buscaAcessos]);

  const handleCopiarListaWhatsApp = async (listaAlvo, tituloLista) => {
    if (!listaAlvo || listaAlvo.length === 0) {
      setStatusMsg({ tipo: 'success', msg: 'Nenhum cadete neste filtro para copiar!' });
      return;
    }
    const linhas = listaAlvo.map((c, i) => `${i + 1}. ${c.qra || c.nome} (${c.re}) — ${textoSituacaoCadete(c)}`);
    const textoFinal = `*${tituloLista} (${listaAlvo.length} cadetes):*\n\n${linhas.join('\n')}`;
    try {
      await navigator.clipboard.writeText(textoFinal);
      setStatusMsg({ tipo: 'success', msg: `✓ Lista com ${listaAlvo.length} cadete(s) copiada! Basta colar no WhatsApp.` });
    } catch {
      setStatusMsg({ tipo: 'error', msg: 'Não foi possível copiar automaticamente. Verifique permissão da área de transferência.' });
    }
  };

  const handleCopiarListaFaltamWhatsApp = () => {
    const titulos = {
      todos: 'FALTAM TERMINAR — ASPIRANTES 2028',
      parcial: 'PREENCHENDO (FALTA TERMINAR) — ASPIRANTES 2028',
      acessou_sem_notas: 'ACESSARAM SEM LANÇAR NOTAS — ASPIRANTES 2028',
      nunca_acessou: 'NUNCA ACESSARAM O PORTAL — ASPIRANTES 2028'
    };
    return handleCopiarListaWhatsApp(pendentesFiltrados, titulos[filtroFaltam] || titulos.todos);
  };

  const handleCopiarDivergenciasOficiaisWhatsApp = async () => {
    const lista = avaliacaoOficialFiltrada;
    if (lista.length === 0) {
      setStatusMsg({ tipo: 'success', msg: 'Nenhum registro neste filtro para copiar!' });
      return;
    }
    const linhas = lista.map(x => {
      const notaCalcTxt = x.jaInseriu ? formatMil(x.media2Cfo) : 'Sem notas';
      const difTxt = x.temDivergencia
        ? `${x.difOficialVsCadete > 0 ? '+' : ''}${formatMil(x.difOficialVsCadete)} (${x.difOficialVsCadete < 0 ? 'Adm deu a menos' : 'Adm deu a mais'})`
        : (x.jaInseriu ? 'Confere OK' : 'Aguardando notas');
      return `${x.posOficial}º · ${x.qra || x.nome} (${x.re}) | Oficial: ${formatMil(x.notaOficial)} | Calc: ${notaCalcTxt} | ${difTxt}`;
    });
    const textoFinal = `*AVALIAÇÃO OFICIAL VS CADETES — ASPIRANTES 2028 (${lista.length}):*\n\n${linhas.join('\n')}`;
    try {
      await navigator.clipboard.writeText(textoFinal);
      setStatusMsg({ tipo: 'success', msg: `✓ ${lista.length} linha(s) da comparação oficial copiadas!` });
    } catch {
      setStatusMsg({ tipo: 'error', msg: 'Não foi possível copiar automaticamente.' });
    }
  };

  const handleExportarOficialExcel = async () => {
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Avaliação Oficial vs Cadetes');
      ws.addRow([
        'Pos. Oficial', 'RE', 'QRA', 'Nome Completo', 'Nota Oficial Avaliação',
        'Nota Cadete (Calc. 2º CFO)', 'Diferença (Oficial - Calc.)', 'Situação Divergência',
        'Preenchimento', 'Pos. Calc.'
      ]);
      avaliacaoOficialFiltrada.forEach(x => {
        const sit = !x.jaInseriu
          ? 'Sem notas lançadas'
          : x.temDivergencia
            ? (x.difOficialVsCadete < -0.002 ? 'Adm deu a menos' : 'Adm deu a mais')
            : 'Confere OK';
        ws.addRow([
          `${x.posOficial}º`,
          x.re,
          x.qra || '—',
          x.nome,
          formatMil(x.notaOficial),
          x.jaInseriu ? formatMil(x.media2Cfo) : '—',
          x.difOficialVsCadete !== null ? `${x.difOficialVsCadete > 0 ? '+' : ''}${formatMil(x.difOficialVsCadete)}` : '—',
          sit,
          x.jaInseriu ? `${x.materiasPreenchidas}/29 mat · ${x.mesesConduta}/11m` : 'Não lançou',
          x.posProvisoria ? `${x.posProvisoria}º` : '—'
        ]);
      });
      const buf = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `avaliacao_oficial_vs_cadetes_asp28_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg({ tipo: 'success', msg: '✓ Planilha Oficial vs Cadetes exportada!' });
    } catch {
      setStatusMsg({ tipo: 'error', msg: 'Erro ao gerar planilha Excel.' });
    }
  };

  const handleExportarAcessosExcel = async () => {
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Acessos e Progresso Asp 28');
      ws.addRow(['RE', 'QRA', 'Nome Completo', 'Acessou o Site?', 'Último Acesso', 'Matérias Completas (29)', 'Conduta P1 (11m)', 'Situação']);
      acessosFiltrados.forEach(c => {
        ws.addRow([
          c.re,
          c.qra || '—',
          c.nome,
          c.jaAcessou ? 'Sim' : 'Não',
          formatarDataCurta(c.atualizadoEm),
          c.materiasPreenchidas,
          c.mesesConduta,
          textoSituacaoCadete(c)
        ]);
      });
      const buf = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `acessos_progresso_asp28_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg({ tipo: 'success', msg: '✓ Planilha de Acessos e Progresso exportada!' });
    } catch {
      setStatusMsg({ tipo: 'error', msg: 'Erro ao gerar planilha Excel.' });
    }
  };

  const handleExportarRankingExcel = async () => {
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const wsRank = workbook.addWorksheet('Ranking Provisório 2º CFO');
      wsRank.addRow([
        'Pos. Provisória', 'RE', 'QRA', 'Nome Completo', 'Matérias (de 29)', 'Conduta (de 11m)',
        'Média Intelectual (P2)', 'Conduta (P1)', 'Média Final 2º CFO', 'Pos. Oficial', 'Nota Avaliação Oficial', 'Dif. Oficial vs Calc.', 'Situação'
      ]);
      rankingFiltrado.forEach(c => {
        const ofi = MAPA_OFICIAL_POR_RE.get(normalizarReDigits(c.re));
        const notaOfi = ofi ? ofi.notaOficial : c.notaAdmin;
        const difOfi = notaOfi !== null && c.media2Cfo !== null ? (notaOfi - c.media2Cfo) : c.diferenca;
        wsRank.addRow([
          `${c.posProvisoria}º`,
          c.re,
          c.qra || '—',
          c.nome,
          c.materiasPreenchidas,
          c.mesesConduta,
          c.p2 !== null ? formatMil(c.p2) : '—',
          c.p1 !== null ? formatMil(c.p1) : '—',
          c.media2Cfo !== null ? formatMil(c.media2Cfo) : '—',
          ofi ? `${ofi.posOficial}º` : '—',
          notaOfi !== null ? formatMil(notaOfi) : '—',
          difOfi !== null ? `${difOfi > 0 ? '+' : ''}${formatMil(difOfi)}` : '—',
          c.situacaoPreenchimento === 'completo' ? 'Completo' : 'Parcial'
        ]);
      });

      const wsPend = workbook.addWorksheet('Quem Falta Preencher');
      wsPend.addRow(['RE', 'QRA', 'Nome Completo', 'Acessou o Site?', 'Último Acesso', 'Matérias Preenchidas', 'Meses Conduta', 'Status']);
      (rankingData.pendentes || []).forEach(c => {
        wsPend.addRow([
          c.re,
          c.qra || '—',
          c.nome,
          c.jaAcessou ? 'Sim' : 'Não',
          formatarDataCurta(c.atualizadoEm),
          c.materiasPreenchidas,
          c.mesesConduta,
          textoSituacaoCadete(c)
        ]);
      });

      const buf = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ranking_provisorio_asp28_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg({ tipo: 'success', msg: '✓ Planilha do Ranking Provisório e Pendentes exportada!' });
    } catch {
      setStatusMsg({ tipo: 'error', msg: 'Erro ao gerar planilha Excel.' });
    }
  };

  const handleImportarTexto = async () => {
    const lista = parseListaTexto(textoImportacao);
    if (lista.length === 0) {
      setStatusMsg({ tipo: 'error', msg: 'Nenhum cadete identificado. Use: RE ; QRA (opcional) ; Nome Completo ; Nota Admin (opcional).' });
      return;
    }

    setCarregando(true);
    const res = await importarListaTurmaAdmin(lista);
    await carregarDadosAdmin();
    setTextoImportacao('');
    setCarregando(false);
    setStatusMsg({
      tipo: 'success',
      msg: `✓ ${res.total} cadete(s) da Turma Asp 28 atualizado(s) ${res.remoto ? 'no Supabase e localmente' : 'localmente'}!`
    });
  };

  const handleImportarExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCarregando(true);
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const buffer = await file.arrayBuffer();
      await workbook.xlsx.load(buffer);
      const sheet = workbook.worksheets[0];
      const linhasTexto = [];
      sheet.eachRow(row => {
        const vals = [];
        row.eachCell({ includeEmpty: false }, cell => {
          vals.push(String(cell.text || cell.value || '').trim());
        });
        if (vals.length >= 2) linhasTexto.push(vals.join('\t'));
      });
      const lista = parseListaTexto(linhasTexto.join('\n'));
      if (lista.length === 0) {
        setStatusMsg({ tipo: 'error', msg: 'Não foi possível extrair RE e Nome da planilha Excel selecionada.' });
        return;
      }
      const res = await importarListaTurmaAdmin(lista);
      await carregarDadosAdmin();
      setStatusMsg({
        tipo: 'success',
        msg: `✓ Planilha importada: ${res.total} cadetes atualizados ${res.remoto ? '(Supabase + local)' : '(local)'}!`
      });
    } catch (err) {
      setStatusMsg({ tipo: 'error', msg: `Erro ao ler Excel: ${err.message}` });
    } finally {
      setCarregando(false);
      e.target.value = '';
    }
  };

  const handleExportarRelatorioDivergencias = async () => {
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Conferência Asp 28');
      sheet.addRow(['RE', 'Nome Completo', 'Nota Calculada', 'Nota Admin 2º CFO', 'Diferença', 'Status', 'Justificativa', 'Comprovante', 'Data']);
      conferencias.forEach(c => {
        sheet.addRow([
          c.re,
          c.nome_completo,
          c.nota_calculada_2cfo ?? '',
          c.nota_admin_2cfo ?? '',
          c.diferenca ?? '',
          c.status,
          c.justificativa || '',
          c.codigo_comprovante || '',
          c.criado_em ? new Date(c.criado_em).toLocaleString('pt-BR') : ''
        ]);
      });
      const buf = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `divergencias_asp28_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setStatusMsg({ tipo: 'error', msg: 'Erro ao exportar relatório Excel.' });
    }
  };

  const conferenciasFiltradas = conferencias.filter(c => {
    if (filtroConf === 'todos') return true;
    return c.status === filtroConf;
  });

  const rosterFiltrado = roster.filter(c => {
    if (!buscaRoster.trim()) return true;
    const b = buscaRoster.toLowerCase();
    return (
      String(c.nome || '').toLowerCase().includes(b) ||
      String(c.qra || '').toLowerCase().includes(b) ||
      String(c.re || '').toLowerCase().includes(b)
    );
  });

  const totalDivergencias = conferencias.filter(c => c.status === 'divergencia').length;
  const { resumo } = rankingData;

  return (
    <div className="wrap" style={{ paddingTop: '24px', paddingBottom: '40px' }}>
      <div className="top" style={{ marginBottom: '4px' }}>
        <div>
          <span className="pill" style={{ marginBottom: '6px' }}>⚙️ Administração · Turma Aspirantes 2028 (2º CFO)</span>
          <h2 style={{ margin: '4px 0 0', fontSize: '22px' }}>Ranking Provisório, Pendentes & Conferências</h2>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="pill" style={{ fontSize: '12px' }}>
            {isSupabaseAtivo() ? '🟢 Supabase Conectado' : '🟡 Modo Local (Sem Supabase)'}
          </span>
          <button type="button" className="ds-btn" onClick={carregarDadosAdmin} disabled={carregando}>
            ↻ Atualizar
          </button>
          <button type="button" className="ds-btn primary" onClick={onSairAdmin}>
            ← Voltar para Login
          </button>
        </div>
      </div>

      {statusMsg && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '12px',
          background: statusMsg.tipo === 'error' ? '#fef2f2' : '#ecfdf5',
          border: `1px solid ${statusMsg.tipo === 'error' ? '#fecaca' : '#a7f3d0'}`,
          color: statusMsg.tipo === 'error' ? '#991b1b' : '#065f46',
          fontWeight: '600',
          fontSize: '13px'
        }}>
          {statusMsg.msg}
        </div>
      )}

      {/* KPIs DE PREENCHIMENTO E ACESSOS DA TURMA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '10px' }}>
        <div className="panel" style={{ padding: '12px 14px' }}>
          <div className="label">Total Asp 28</div>
          <div className="num" style={{ fontSize: '26px', fontWeight: '800', color: 'var(--ink)' }}>{resumo.totalTurma}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>Cadetes na turma</small>
        </div>
        <div
          className="panel"
          style={{ padding: '12px 14px', borderColor: '#bbf7d0', cursor: 'pointer' }}
          onClick={() => { setAbaAdmin('acessos'); setFiltroAcessos('acessaram'); }}
          title="Ver quem já acessou o portal"
        >
          <div className="label" style={{ color: '#047857' }}>Já Acessaram</div>
          <div className="num" style={{ fontSize: '26px', fontWeight: '800', color: '#047857' }}>{resumo.jaAcessou}</div>
          <small style={{ color: '#059669', fontSize: '11px' }}>{resumo.acessaramSemNotas} só entraram s/ notas</small>
        </div>
        <div
          className="panel"
          style={{ padding: '12px 14px', borderColor: '#fecaca', cursor: 'pointer' }}
          onClick={() => { setAbaAdmin('acessos'); setFiltroAcessos('nunca_acessou'); }}
          title="Ver quem nunca acessou o portal"
        >
          <div className="label" style={{ color: '#b91c1c' }}>Nunca Acessaram</div>
          <div className="num" style={{ fontSize: '26px', fontWeight: '800', color: '#dc2626' }}>{resumo.nuncaAcessaram}</div>
          <small style={{ color: '#b91c1c', fontSize: '11px' }}>Ainda não entraram no site</small>
        </div>
        <div
          className="panel"
          style={{ padding: '12px 14px', borderColor: '#86efac', cursor: 'pointer' }}
          onClick={() => { setAbaAdmin('acessos'); setFiltroAcessos('completos'); }}
          title="Ver quem já terminou tudo"
        >
          <div className="label" style={{ color: '#047857' }}>Terminaram</div>
          <div className="num" style={{ fontSize: '26px', fontWeight: '800', color: '#047857' }}>{resumo.completos}</div>
          <small style={{ color: '#059669', fontSize: '11px' }}>29/29 matérias + 11m P1</small>
        </div>
        <div
          className="panel"
          style={{ padding: '12px 14px', borderColor: '#fde68a', cursor: 'pointer' }}
          onClick={() => { setAbaAdmin('faltam'); setFiltroFaltam('parcial'); }}
          title="Ver quem está preenchendo e falta terminar"
        >
          <div className="label" style={{ color: '#b45309' }}>Preenchendo</div>
          <div className="num" style={{ fontSize: '26px', fontWeight: '800', color: '#b45309' }}>{resumo.parciais}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>{resumo.faltamCompletar} faltam terminar no total</small>
        </div>
        <div
          className="panel"
          style={{ padding: '12px 14px', borderColor: resumoOficial.divergentes > 0 ? '#fecaca' : 'var(--line)', cursor: 'pointer' }}
          onClick={() => { setAbaAdmin('oficial'); setFiltroOficial('divergentes'); }}
          title="Ver divergências entre a nota oficial da Avaliação e a nota calculada pelos cadetes"
        >
          <div className="label" style={{ color: resumoOficial.divergentes > 0 ? '#dc2626' : 'var(--muted)' }}>Divergências</div>
          <div className="num" style={{ fontSize: '26px', fontWeight: '800', color: resumoOficial.divergentes > 0 ? '#dc2626' : 'var(--ink)' }}>{resumoOficial.divergentes}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11px' }}>
            {resumoOficial.admMenor} a menos · {resumoOficial.admMaior} a mais ({totalDivergencias} reg.)
          </small>
        </div>
      </div>

      {/* NAVEGAÇÃO DE ABAS DO ADMIN */}
      <div className="tabs admin-tabs">
        <button className="tab" aria-selected={abaAdmin === 'ranking'} onClick={() => setAbaAdmin('ranking')}>
          🏆 Ranking Provisório ({rankingData.ranking.length})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'oficial'} onClick={() => setAbaAdmin('oficial')}>
          🏛️ Avaliação Oficial ({resumoOficial.total})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'acessos'} onClick={() => setAbaAdmin('acessos')}>
          👁️ Acessos & Progresso ({rankingData.todos.length})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'faltam'} onClick={() => setAbaAdmin('faltam')}>
          ⏳ Quem Falta ({resumo.faltamCompletar})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'divergencias'} onClick={() => setAbaAdmin('divergencias')}>
          🚨 Conferências ({conferencias.length})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'base'} onClick={() => setAbaAdmin('base')}>
          📋 Base ({roster.length})
        </button>
      </div>

      {/* ABA 1: RANKING PROVISÓRIO (SOMENTE NOTAS FINAIS, SEM MATÉRIAS INDIVIDUAIS) */}
      {abaAdmin === 'ranking' && (
        <section className="panel">
          <div className="row" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="f" aria-pressed={filtroRanking === 'todos'} onClick={() => setFiltroRanking('todos')}>
                Todos que lançaram ({rankingData.ranking.length})
              </button>
              <button className="f" aria-pressed={filtroRanking === 'completos'} onClick={() => setFiltroRanking('completos')}>
                ✓ Somente Completos ({resumo.completos})
              </button>
              <button className="f" aria-pressed={filtroRanking === 'parcial'} onClick={() => setFiltroRanking('parcial')}>
                📝 Preenchendo ({resumo.parciais})
              </button>
              <button className="f" aria-pressed={filtroRanking === 'divergentes'} onClick={() => setFiltroRanking('divergentes')}>
                ⚠️ Divergentes vs Oficial ({resumoOficial.divergentes})
              </button>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="ds-input"
                placeholder="Buscar RE, QRA ou Nome..."
                value={buscaRanking}
                onChange={e => setBuscaRanking(e.target.value)}
                style={{ width: '230px' }}
              />
              <button type="button" className="ds-btn primary" onClick={handleExportarRankingExcel}>
                📊 Exportar Ranking (.xlsx)
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
            {rankingFiltrado.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                Nenhum cadete neste filtro{filtroRanking === 'completos' ? ' (29/29 + 11m P1)' : ''}.
              </div>
            ) : (
              <table className="rank-table" style={{ width: '100%', fontSize: '12.5px' }}>
                <thead>
                  <tr>
                    <th>Pos.</th>
                    <th>RE</th>
                    <th>QRA</th>
                    <th>Nome Completo</th>
                    <th>Preenchimento</th>
                    <th>P2 (Intelect.)</th>
                    <th>P1 (Conduta)</th>
                    <th>Média 2º CFO</th>
                    <th>Oficial Avaliação / Dif.</th>
                  </tr>
                </thead>
                <tbody>
                  {rankingFiltrado.map(c => {
                    const ofi = MAPA_OFICIAL_POR_RE.get(normalizarReDigits(c.re));
                    const notaRef = ofi ? ofi.notaOficial : c.notaAdmin;
                    const difRef = notaRef !== null && c.media2Cfo !== null ? (notaRef - c.media2Cfo) : c.diferenca;
                    const temDiv = difRef !== null && Math.abs(difRef) > 0.002;
                    return (
                      <tr key={c.re}>
                        <td className="num" style={{ fontWeight: '800', color: 'var(--blue)' }}>{c.posProvisoria}º</td>
                        <td className="num" style={{ fontWeight: '700', whiteSpace: 'nowrap' }}>{c.re}</td>
                        <td style={{ fontWeight: '700', color: 'var(--blue)' }}>{c.qra || '—'}</td>
                        <td>
                          <div>{c.nome}</div>
                          {Array.isArray(c.provasPendentes) && c.provasPendentes.length > 0 && (
                            <div style={{ marginTop: '3px' }}>
                              <span
                                title={`Faltam provas: ${c.provasPendentes.map(p => p.texto).join('; ')}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 7px',
                                  borderRadius: '999px',
                                  background: '#fef3c7',
                                  border: '1px solid #f59e0b',
                                  color: '#92400e',
                                  fontSize: '10.5px',
                                  fontWeight: '700'
                                }}
                              >
                                ⚠️ Falta: {c.provasPendentes.map(p => `${p.materiaNome} (${p.provas.join('/')})`).join(' · ')}
                              </span>
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`chip ${c.situacaoPreenchimento === 'completo' ? 'ok' : 'warn'}`} style={{ fontSize: '11px' }}>
                            {c.materiasPreenchidas}/29 mat · {c.mesesConduta}/11m
                          </span>
                        </td>
                        <td className="num">{formatMil(c.p2)}</td>
                        <td className="num">{formatMil(c.p1)}</td>
                        <td className="num" style={{ fontWeight: '800', fontSize: '14px', color: 'var(--ink)' }}>
                          {formatMil(c.media2Cfo)}
                        </td>
                        <td className="num">
                          {notaRef !== null ? (
                            <div>
                              <span>
                                {ofi && <small style={{ color: 'var(--muted)', fontWeight: '700', marginRight: '4px' }}>{ofi.posOficial}º</small>}
                                {formatMil(notaRef)}{' '}
                                <strong style={{ color: (difRef || 0) < -0.002 ? '#dc2626' : '#059669' }}>
                                  ({difRef > 0 ? '+' : ''}{formatMil(difRef)})
                                </strong>
                              </span>
                              {ofi && c.notaAdmin !== null && Math.abs(c.notaAdmin - ofi.notaOficial) > 0.0005 && (
                                <div style={{ fontSize: '10px', color: '#b45309', fontWeight: '600' }}>
                                  Aluno digitou: {formatMil(c.notaAdmin)}
                                </div>
                              )}
                              {temDiv && (
                                <div style={{ fontSize: '10px', fontWeight: '700', color: difRef < 0 ? '#dc2626' : '#059669' }}>
                                  {difRef < 0 ? 'Adm deu a menos' : 'Adm deu a mais'}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: '11px', color: '#b45309', fontWeight: '600' }}>Não informou</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* ABA EXCLUSIVA ADM: CLASSIFICAÇÃO OFICIAL DA AVALIAÇÃO × NOTAS INSERIDAS PELOS CADETES */}
      {abaAdmin === 'oficial' && (
        <section className="panel">
          <div style={{
            padding: '12px 14px',
            borderRadius: '12px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            marginBottom: '12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap'
          }}>
            <div style={{ fontSize: '12.5px', color: '#1e3a8a', lineHeight: '1.45' }}>
              <strong>🔒 Visível somente para o Administrador:</strong> Classificação oficial da Avaliação (197 cadetes) comparada automaticamente com as notas lançadas pelos alunos.{' '}
              <strong>{resumoOficial.comNotas}</strong> já lançaram notas ·{' '}
              <strong style={{ color: '#b91c1c' }}>{resumoOficial.divergentes} com divergência</strong> ({resumoOficial.admMenor} adm deu a menos · {resumoOficial.admMaior} adm deu a mais).
            </div>
            {resumoOficial.divergentes > 0 && filtroOficial !== 'divergentes' && (
              <button
                type="button"
                className="ds-btn danger"
                onClick={() => setFiltroOficial('divergentes')}
                style={{ fontSize: '12px', fontWeight: '700', padding: '6px 12px' }}
              >
                ⚠️ Filtrar só Divergências ({resumoOficial.divergentes})
              </button>
            )}
          </div>

          <div className="row" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="f" aria-pressed={filtroOficial === 'todos'} onClick={() => setFiltroOficial('todos')}>
                Todos ({resumoOficial.total})
              </button>
              <button className="f" aria-pressed={filtroOficial === 'divergentes'} onClick={() => setFiltroOficial('divergentes')}>
                ⚠️ Divergências ({resumoOficial.divergentes})
              </button>
              <button className="f" aria-pressed={filtroOficial === 'adm_menor'} onClick={() => setFiltroOficial('adm_menor')}>
                🔻 Adm a menos ({resumoOficial.admMenor})
              </button>
              <button className="f" aria-pressed={filtroOficial === 'adm_maior'} onClick={() => setFiltroOficial('adm_maior')}>
                🔺 Adm a mais ({resumoOficial.admMaior})
              </button>
              <button className="f" aria-pressed={filtroOficial === 'conferem'} onClick={() => setFiltroOficial('conferem')}>
                ✓ Conferem ({resumoOficial.conferem})
              </button>
              <button className="f" aria-pressed={filtroOficial === 'com_notas'} onClick={() => setFiltroOficial('com_notas')}>
                📝 Com notas ({resumoOficial.comNotas})
              </button>
              <button className="f" aria-pressed={filtroOficial === 'sem_notas'} onClick={() => setFiltroOficial('sem_notas')}>
                ⏳ Sem notas ({resumoOficial.semNotas})
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="ds-input"
                placeholder="Buscar Pos., RE, QRA ou Nome..."
                value={buscaOficial}
                onChange={e => setBuscaOficial(e.target.value)}
                style={{ width: '215px' }}
              />
              <button type="button" className="ds-btn success" onClick={handleCopiarDivergenciasOficiaisWhatsApp}>
                📋 Copiar Lista
              </button>
              <button type="button" className="ds-btn primary" onClick={handleExportarOficialExcel}>
                📊 Exportar (.xlsx)
              </button>
            </div>
          </div>

          <div style={{ maxHeight: '520px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
            {avaliacaoOficialFiltrada.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                Nenhum cadete encontrado neste filtro da Avaliação Oficial.
              </div>
            ) : (
              <table className="rank-table" style={{ width: '100%', fontSize: '12.5px' }}>
                <thead>
                  <tr>
                    <th>Pos. Oficial</th>
                    <th>RE</th>
                    <th>QRA</th>
                    <th>Nome Completo</th>
                    <th>Nota Oficial</th>
                    <th>Nota Cadete (Calc.)</th>
                    <th>Diferença</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {avaliacaoOficialFiltrada.map(x => {
                    const rowBg = x.temDivergencia
                      ? (x.difOficialVsCadete < -0.002 ? 'rgba(254, 226, 226, 0.45)' : 'rgba(236, 253, 245, 0.55)')
                      : (x.foraDaOrdem ? 'rgba(255, 237, 213, 0.55)' : undefined);
                    return (
                      <tr key={x.re} style={rowBg ? { background: rowBg } : undefined}>
                        <td className="num" style={{ fontWeight: '800', color: x.foraDaOrdem ? '#c2410c' : 'var(--blue)', whiteSpace: 'nowrap' }}>
                          {x.posOficial}º
                        </td>
                        <td className="num" style={{ fontWeight: '700', whiteSpace: 'nowrap' }}>{x.re}</td>
                        <td style={{ fontWeight: '700', color: 'var(--blue)' }}>{x.qra || '—'}</td>
                        <td>
                          <div>{x.nome}</div>
                          {Array.isArray(x.provasPendentes) && x.provasPendentes.length > 0 && (
                            <div style={{ marginTop: '3px' }}>
                              <span
                                title={`Faltam provas: ${x.provasPendentes.map(p => p.texto).join('; ')}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 7px',
                                  borderRadius: '999px',
                                  background: '#fef3c7',
                                  border: '1px solid #f59e0b',
                                  color: '#92400e',
                                  fontSize: '10.5px',
                                  fontWeight: '700'
                                }}
                              >
                                ⚠️ Falta: {x.provasPendentes.map(p => `${p.materiaNome} (${p.provas.join('/')})`).join(' · ')}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="num" style={{ fontWeight: '800', fontSize: '13.5px', color: 'var(--ink)' }}>
                          {formatMil(x.notaOficial)}
                        </td>
                        <td className="num">
                          {x.jaInseriu ? (
                            <div>
                              <span style={{ fontWeight: '800', fontSize: '13.5px' }}>{formatMil(x.media2Cfo)}</span>
                              <div style={{ fontSize: '10.5px', color: 'var(--muted)' }}>
                                {x.materiasPreenchidas}/29 mat · {x.mesesConduta}/11m
                              </div>
                            </div>
                          ) : (
                            <span style={{ fontSize: '11px', color: 'var(--muted)' }}>
                              {x.jaAcessou ? 'Acessou (0 notas)' : 'Não acessou'}
                            </span>
                          )}
                        </td>
                        <td className="num" style={{ whiteSpace: 'nowrap' }}>
                          {x.jaInseriu ? (
                            <strong style={{
                              fontSize: '13px',
                              color: x.temDivergencia
                                ? (x.difOficialVsCadete < -0.002 ? '#dc2626' : '#059669')
                                : '#059669'
                            }}>
                              {x.difOficialVsCadete > 0 ? '+' : ''}{formatMil(x.difOficialVsCadete)}
                            </strong>
                          ) : (
                            <span style={{ color: 'var(--muted)' }}>—</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {!x.jaInseriu ? (
                            <span className="chip" style={{ fontSize: '10.5px' }}>⏳ Aguardando notas</span>
                          ) : !x.temDivergencia ? (
                            <span className="chip ok" style={{ fontSize: '10.5px' }}>✓ Confere</span>
                          ) : x.difOficialVsCadete < -0.002 ? (
                            <span className="chip" style={{ fontSize: '10.5px', background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c', fontWeight: '700' }}>
                              ⚠️ Adm deu a menos
                            </span>
                          ) : (
                            <span className="chip ok" style={{ fontSize: '10.5px', fontWeight: '700' }}>
                              ✓ Adm deu a mais
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* ABA 2: VISÃO COMPLETA DE ACESSOS & PROGRESSO (QUEM ACESSOU / NUNCA ACESSOU / PREENCHENDO / TERMINOU) */}
      {abaAdmin === 'acessos' && (
        <section className="panel">
          <div className="row" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="f" aria-pressed={filtroAcessos === 'todos'} onClick={() => setFiltroAcessos('todos')}>
                Todos ({rankingData.todos.length})
              </button>
              <button className="f" aria-pressed={filtroAcessos === 'acessaram'} onClick={() => setFiltroAcessos('acessaram')}>
                🟢 Já acessaram ({resumo.jaAcessou})
              </button>
              <button className="f" aria-pressed={filtroAcessos === 'nunca_acessou'} onClick={() => setFiltroAcessos('nunca_acessou')}>
                🚫 Nunca acessaram ({resumo.nuncaAcessaram})
              </button>
              <button className="f" aria-pressed={filtroAcessos === 'parcial'} onClick={() => setFiltroAcessos('parcial')}>
                📝 Preenchendo ({resumo.parciais})
              </button>
              <button className="f" aria-pressed={filtroAcessos === 'completos'} onClick={() => setFiltroAcessos('completos')}>
                ✓ Terminaram ({resumo.completos})
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="ds-input"
                placeholder="Buscar RE, QRA ou Nome..."
                value={buscaAcessos}
                onChange={e => setBuscaAcessos(e.target.value)}
                style={{ width: '210px' }}
              />
              <button
                type="button"
                className="ds-btn success"
                onClick={() => handleCopiarListaWhatsApp(acessosFiltrados, `STATUS DE ACESSOS (${filtroAcessos.toUpperCase()}) — ASPIRANTES 2028`)}
              >
                📋 Copiar Filtrados
              </button>
              <button type="button" className="ds-btn primary" onClick={handleExportarAcessosExcel}>
                📊 Exportar (.xlsx)
              </button>
            </div>
          </div>

          <div style={{ maxHeight: '480px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
            <table className="rank-table" style={{ width: '100%', fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th>RE</th>
                  <th>QRA</th>
                  <th>Nome Completo</th>
                  <th>Acesso ao Site</th>
                  <th>Matérias</th>
                  <th>Conduta P1</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {acessosFiltrados.map(c => (
                  <tr key={c.re}>
                    <td className="num" style={{ fontWeight: '700', whiteSpace: 'nowrap' }}>{c.re}</td>
                    <td style={{ fontWeight: '700', color: 'var(--blue)' }}>{c.qra || '—'}</td>
                    <td>{c.nome}</td>
                    <td className="num" style={{ fontSize: '11.5px', color: c.jaAcessou ? '#047857' : '#b91c1c', fontWeight: '700', whiteSpace: 'nowrap' }}>
                      {c.jaAcessou ? `✓ ${formatarDataCurta(c.atualizadoEm)}` : '✗ Nunca entrou'}
                    </td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{c.materiasPreenchidas} / 29</td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{c.mesesConduta} / 11m</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{renderBadgeSituacao(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ABA 3: QUEM FALTA TERMINAR */}
      {abaAdmin === 'faltam' && (
        <section className="panel">
          <div className="row" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="f" aria-pressed={filtroFaltam === 'todos'} onClick={() => setFiltroFaltam('todos')}>
                Todos que faltam ({resumo.faltamCompletar})
              </button>
              <button className="f" aria-pressed={filtroFaltam === 'parcial'} onClick={() => setFiltroFaltam('parcial')}>
                📝 Preenchendo / Falta terminar ({resumo.parciais})
              </button>
              <button className="f" aria-pressed={filtroFaltam === 'acessou_sem_notas'} onClick={() => setFiltroFaltam('acessou_sem_notas')}>
                👀 Acessou s/ notas ({resumo.acessaramSemNotas})
              </button>
              <button className="f" aria-pressed={filtroFaltam === 'nunca_acessou'} onClick={() => setFiltroFaltam('nunca_acessou')}>
                🚫 Nunca acessaram ({resumo.nuncaAcessaram})
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="ds-input"
                placeholder="Buscar RE, QRA ou Nome..."
                value={buscaFaltam}
                onChange={e => setBuscaFaltam(e.target.value)}
                style={{ width: '220px' }}
              />
              <button type="button" className="ds-btn success" onClick={handleCopiarListaFaltamWhatsApp}>
                📋 Copiar Lista p/ WhatsApp
              </button>
            </div>
          </div>

          <div style={{ maxHeight: '460px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
            <table className="rank-table" style={{ width: '100%', fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th>RE</th>
                  <th>QRA</th>
                  <th>Nome Completo</th>
                  <th>Acesso</th>
                  <th>Matérias</th>
                  <th>Conduta P1</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {pendentesFiltrados.map(c => (
                  <tr key={c.re}>
                    <td className="num" style={{ fontWeight: '700', whiteSpace: 'nowrap' }}>{c.re}</td>
                    <td style={{ fontWeight: '700', color: 'var(--blue)' }}>{c.qra || '—'}</td>
                    <td>{c.nome}</td>
                    <td className="num" style={{ fontSize: '11.5px', color: c.jaAcessou ? '#047857' : '#b91c1c', fontWeight: '700', whiteSpace: 'nowrap' }}>
                      {c.jaAcessou ? `✓ ${formatarDataCurta(c.atualizadoEm)}` : '✗ Nunca entrou'}
                    </td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{c.materiasPreenchidas} / 29</td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{c.mesesConduta} / 11m</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{renderBadgeSituacao(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ABA 3: CONFERÊNCIAS & DIVERGÊNCIAS */}
      {abaAdmin === 'divergencias' && (
        <section className="panel">
          <div className="row" style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button className="f" aria-pressed={filtroConf === 'todos'} onClick={() => setFiltroConf('todos')}>
                Todos ({conferencias.length})
              </button>
              <button className="f" aria-pressed={filtroConf === 'divergencia'} onClick={() => setFiltroConf('divergencia')}>
                ⚠️ Divergências ({totalDivergencias})
              </button>
              <button className="f" aria-pressed={filtroConf === 'conferido_ok'} onClick={() => setFiltroConf('conferido_ok')}>
                ✓ Conferidos OK ({conferencias.length - totalDivergencias})
              </button>
            </div>
            <button type="button" className="ds-btn" onClick={handleExportarRelatorioDivergencias}>
              📊 Exportar Divergências (.xlsx)
            </button>
          </div>

          <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
            {conferenciasFiltradas.length === 0 ? (
              <div style={{ padding: '28px', textAlign: 'center', fontSize: '13px', color: 'var(--muted)' }}>
                Nenhum registro de conferência recebido ainda.
              </div>
            ) : (
              <table className="rank-table" style={{ width: '100%', fontSize: '12.5px' }}>
                <thead>
                  <tr>
                    <th>RE</th>
                    <th>Cadete</th>
                    <th>Calculado</th>
                    <th>Admin</th>
                    <th>Dif.</th>
                    <th>Observação</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {conferenciasFiltradas.map((c, idx) => (
                    <tr key={c.id || idx}>
                      <td className="num" style={{ fontWeight: '700' }}>{c.re}</td>
                      <td style={{ fontWeight: '700' }}>{c.nome_completo}</td>
                      <td className="num">{c.nota_calculada_2cfo ?? '—'}</td>
                      <td className="num">{c.nota_admin_2cfo ?? '—'}</td>
                      <td className="num" style={{ fontWeight: '700', color: Number(c.diferenca || 0) < -0.002 ? '#dc2626' : '#059669' }}>
                        {c.diferenca !== null && c.diferenca !== undefined && Number(c.diferenca) > 0 ? `+${c.diferenca}` : (c.diferenca ?? '—')}
                      </td>
                      <td style={{ fontSize: '11.5px', color: 'var(--muted)' }}>{c.justificativa || '—'}</td>
                      <td>
                        <span className={`chip ${c.status === 'divergencia' ? 'warn' : 'ok'}`} style={{ fontSize: '10.5px' }}>
                          {c.status === 'divergencia' ? 'Divergência' : 'Confere'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* ABA 4: LISTA BASE & IMPORTAÇÃO DE NOTAS DA ADMINISTRAÇÃO */}
      {abaAdmin === 'base' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="panel" style={{ padding: '18px' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '16px' }}>📋 Atualizar Lista ou Notas Divulgadas pela Administração</h3>
            <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--muted)', lineHeight: '1.45' }}>
              Cole linhas do Excel/texto no formato <code>RE ; QRA (opcional) ; Nome Completo ; Nota Admin 2º CFO</code> ou envie uma planilha <code>.xlsx</code>.
            </p>
            <textarea
              rows={5}
              className="ds-input"
              placeholder={'252612-3\tBILARD\tTHIAGO RIBEIRO BILARD DOS SANTOS\t9,653\n252619-A\tOTANI\tEDSON SHINJI OTANI\t9,581'}
              value={textoImportacao}
              onChange={e => setTextoImportacao(e.target.value)}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: '12px', padding: '10px', marginBottom: '10px' }}
            />
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="ds-btn primary" onClick={handleImportarTexto} disabled={carregando}>
                ✓ Importar Texto Colado
              </button>
              <label className="ds-btn" style={{ cursor: 'pointer' }}>
                📤 Enviar Planilha (.xlsx)
                <input type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleImportarExcel} />
              </label>
            </div>
          </section>

          <section className="panel" style={{ padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px' }}>👥 Cadetes Cadastrados na Base ({roster.length})</h3>
              <input
                type="text"
                className="ds-input"
                placeholder="Filtrar por RE, QRA ou Nome..."
                value={buscaRoster}
                onChange={e => setBuscaRoster(e.target.value)}
                style={{ maxWidth: '280px' }}
              />
            </div>
            <div style={{ maxHeight: '340px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
              <table className="rank-table" style={{ width: '100%', fontSize: '12.5px' }}>
                <thead>
                  <tr>
                    <th>RE</th>
                    <th>QRA</th>
                    <th>Nome Completo</th>
                    <th>Nota Admin 2º CFO</th>
                    <th>Nota 1º CFO (Ref.)</th>
                  </tr>
                </thead>
                <tbody>
                  {rosterFiltrado.map(c => (
                    <tr key={c.re}>
                      <td className="num" style={{ fontWeight: '700' }}>{c.re}</td>
                      <td style={{ fontWeight: '700', color: 'var(--blue)' }}>{c.qra || '—'}</td>
                      <td>
                        <div>{c.nome}</div>
                        {Array.isArray(c.provasPendentes) && c.provasPendentes.length > 0 && (
                          <div style={{ marginTop: '3px' }}>
                            <span
                              title={`Faltam provas: ${c.provasPendentes.map(p => p.texto).join('; ')}`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: '#fef3c7',
                                border: '1px solid #f59e0b',
                                color: '#92400e',
                                fontSize: '10.5px',
                                fontWeight: '700'
                              }}
                            >
                              ⚠️ Falta: {c.provasPendentes.map(p => `${p.materiaNome} (${p.provas.join('/')})`).join(' · ')}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="num">{c.notaAdmin2Cfo || '—'}</td>
                      <td className="num">{c.nota1Cfo || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
