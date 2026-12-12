import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MATERIAS_2CFO_ANTIGO, MESES_CONDUTA } from '../data/curriculos';
import { parseSgeTexto } from '../utils/sgeParser';
import { gerarEspelhoPdf, gerarCodigoAutenticidade } from '../utils/gerarEspelhoPdf';
import {
  carregarDadosCadete,
  salvarDadosCadete,
  registrarAcessoCadete,
  registrarConferenciaOuDivergencia,
  listarClassificacaoPreviaCompletos
} from '../services/asp28Service';
import { isSupabaseAtivo } from '../services/supabaseClient';
import {
  REGRAS_2CFO_PADRAO as REGRAS_2CFO,
  parseNota,
  calcularAproveitamento,
  listarProvasFaltantesMateria,
  isMateriaResolvida,
  extrairPendenciasProvasDeNotas
} from '../utils/boletimHelpers';
import { formatarRe } from '../data/asp28Roster';

const ICONS = {
  user: <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/></svg>,
  shield: <svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/></svg>,
  edit: <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>,
  ok: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 12.5l3 3 5-6"/></svg>,
  warn: <svg viewBox="0 0 24 24"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>,
  grid: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  rows: <svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>,
  search: <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg>,
  check: <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>,
  close: <svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>,
  trash: <svg viewBox="0 0 24 24"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>,
  download: <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>,
  upload: <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>,
  rotate: <svg viewBox="0 0 24 24"><path d="M2.5 2v6h6M2.66 15.57a10 10 0 10.57-8.38l-6.73 6.81"/></svg>,
  file: <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
  database: <svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>
};

const MATERIAS_2CFO = MATERIAS_2CFO_ANTIGO.map(m =>
  m.id === 'c2_ed_fisica_2' ? { ...m, tipo: '2VC', isEF: true, nome: 'EDUCAÇÃO FÍSICA II' } : m
);

const isMateriaIncompleta = (materia, notasObj) => !isMateriaResolvida(materia, notasObj);

const MESES_CONDUTA_QTD = 11; // Apenas Janeiro a Novembro (Dezembro bloqueado)

function sanitizarCondutas(arr) {
  const base = Array(12).fill('');
  if (!Array.isArray(arr)) return base;
  for (let i = 0; i < MESES_CONDUTA_QTD; i++) {
    base[i] = arr[i] !== null && arr[i] !== undefined ? String(arr[i]) : '';
  }
  base[11] = '';
  return base;
}

function calcularP1Conduta(condutasArr = []) {
  const janNov = (condutasArr || []).slice(0, MESES_CONDUTA_QTD);
  const validas = janNov.map(parseNota).filter(v => v !== null);
  if (validas.length === 0) return { mediaConduta: 0.0, mesesPreenchidosCount: 0 };
  const soma = validas.reduce((a, b) => a + b, 0);
  return {
    mediaConduta: soma / MESES_CONDUTA_QTD,
    mesesPreenchidosCount: validas.length
  };
}

function formatMil(val) {
  if (val === null || val === undefined || isNaN(val)) return '0,000';
  return (Math.round(val * 1000) / 1000).toFixed(3).replace('.', ',');
}

function calcularMetaReversa(materia, n = {}) {
  const isEF = Boolean(materia.isEF || materia.tipo === 'EF' || materia.id === 'c2_ed_fisica_2');
  const notaIsencao = isEF ? 6.0 : 7.0;
  const notaAprovacao = isEF ? 6.0 : 5.0;

  if (materia.tipo === 'VC_VE') {
    const vc1 = parseNota(n.vc1);
    const ve1 = parseNota(n.ve1);
    if (vc1 !== null && ve1 === null) {
      const req = Math.max(0, 3 * notaIsencao - 2 * vc1);
      return { campo: 'VE1', label: 'Mín p/ isentar na VE1', valor: req };
    }
  } else if (materia.tipo === '2VC' || materia.tipo === 'EF') {
    const vc1 = parseNota(n.vc1 ?? n.taf1);
    const vc2 = parseNota(n.vc2 ?? n.taf2);
    if (vc1 !== null && vc2 === null) {
      const req = Math.max(0, 2 * notaIsencao - vc1);
      return { campo: 'VC2', label: 'Mín p/ isentar na VC2', valor: req };
    }
  }

  const ap = calcularAproveitamento(materia, n);
  if (ap.isVf && ap.mm !== null && parseNota(n.vf) === null) {
    const reqVf = Math.max(0, 4 * notaAprovacao - 3 * ap.mm);
    return { campo: 'VF', label: 'Mín na VF p/ aprovar', valor: reqVf };
  }

  return null;
}

function formatarSgeData(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export default function BoletimAsp28App({ cadete, onLogout }) {
  const cadeteRe = formatarRe(cadete.re);

  const [notas, setNotas] = useState({});
  const [condutas, setCondutas] = useState(Array(12).fill(''));
  const [notaAdminInput, setNotaAdminInput] = useState(cadete.notaAdmin2Cfo || '');
  const [justificativa, setJustificativa] = useState('');
  const [ultimaSyncSge, setUltimaSyncSge] = useState(null);
  const [carregandoDados, setCarregandoDados] = useState(true);
  const [registroConferenciaStatus, setRegistroConferenciaStatus] = useState(null);
  const [erroSyncNuvem, setErroSyncNuvem] = useState(null);

  // Filtros e UI
  const [filtroStatus, setFiltroStatus] = useState('all');
  const [busca, setBusca] = useState('');
  const [modoGrade, setModoGrade] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Simulação
  const [isModoSimulacao, setIsModoSimulacao] = useState(false);
  const [notasBackupSim, setNotasBackupSim] = useState(null);
  const [condutasBackupSim, setCondutasBackupSim] = useState(null);

  // Modais
  const [isCondutaModalOpen, setIsCondutaModalOpen] = useState(false);
  const [isTafModalOpen, setIsTafModalOpen] = useState(false);
  const [tafValues, setTafValues] = useState({ sem1_vc: '', sem1_ve: '', taf1: '', sem2_vc: '', sem2_ve: '', taf2: '' });

  const [isSgeModalOpen, setIsSgeModalOpen] = useState(false);
  const [sgeEtapa, setSgeEtapa] = useState('colar');
  const [sgeTexto, setSgeTexto] = useState('');
  const [sgeResultado, setSgeResultado] = useState(null);
  const [sgeEdicoes, setSgeEdicoes] = useState({});
  const [sgeFiltroStatus, setSgeFiltroStatus] = useState('todas');
  const [sgeBusca, setSgeBusca] = useState('');

  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [backupUploadData, setBackupUploadData] = useState(null);

  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfOpcoes, setPdfOpcoes] = useState({
    incluirConduta: true,
    incluirAuditoria: true
  });

  const [isLimparModalOpen, setIsLimparModalOpen] = useState(false);
  const [limparOpcoes, setLimparOpcoes] = useState({ intelectuais: true, conduta: true });
  const [confirmacaoLimpar, setConfirmacaoLimpar] = useState(false);

  const [isClassificacaoModalOpen, setIsClassificacaoModalOpen] = useState(false);
  const [classificacaoLoading, setClassificacaoLoading] = useState(false);
  const [classificacaoData, setClassificacaoData] = useState({ lista: [], totalCompletos: 0, totalTurma: 197, remoto: false });
  const [buscaClassificacao, setBuscaClassificacao] = useState('');
  const [minhaPosicaoPrevia, setMinhaPosicaoPrevia] = useState(null);

  const syncTimerRef = useRef(null);
  const feedbackTimerRef = useRef(null);
  const observacaoInputRef = useRef(null);
  const minhaPosicaoRowRef = useRef(null);

  const showFeedback = (msg, tipo = 'success') => {
    setFeedback({ msg, tipo });
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setFeedback(null), 4500);
  };

  const verificarResultadoSync = (res) => {
    if (!isSupabaseAtivo() || !res) return true;
    if (res.remoto === false && res.erro) {
      setErroSyncNuvem(res.erro);
      return false;
    }
    if (res.remoto === true) {
      setErroSyncNuvem(null);
    }
    return true;
  };

  // Carregar dados iniciais do RE específico
  useEffect(() => {
    let ativo = true;
    async function init() {
      setCarregandoDados(true);
      setErroSyncNuvem(null);
      const dados = await carregarDadosCadete(cadeteRe);
      if (!ativo) return;
      const notasIniciais = dados.notas || {};
      const condutasIniciais = sanitizarCondutas(dados.condutas);
      const adminInicial = cadete.notaAdmin2Cfo || dados.notaAdminManual || '';

      setNotas(notasIniciais);
      setCondutas(condutasIniciais);
      if (adminInicial) {
        setNotaAdminInput(adminInicial);
      }
      setUltimaSyncSge(dados.ultimaSincronizacaoSge || null);

      if (dados.erroRemoto) {
        setErroSyncNuvem(dados.erroRemoto);
      } else {
        const temDadosLocais =
          Object.keys(notasIniciais).length > 0 ||
          condutasIniciais.some(v => String(v).trim() !== '') ||
          Boolean(dados.notaAdminManual);
        if (isSupabaseAtivo() && !dados.remoto && temDadosLocais) {
          // Se havia dados salvos só neste navegador antes da conexão/permissão da nuvem, envia automaticamente agora
          const resAuto = await salvarDadosCadete(cadeteRe, {
            ...montarResumoParaSync(notasIniciais, condutasIniciais, adminInicial),
            notas: notasIniciais,
            condutas: condutasIniciais,
            ...(dados.notaAdminManual ? { notaAdminManual: dados.notaAdminManual } : {}),
            ...(dados.ultimaSincronizacaoSge ? { ultimaSincronizacaoSge: dados.ultimaSincronizacaoSge } : {})
          });
          if (ativo) verificarResultadoSync(resAuto);
        } else {
          // Registra/atualiza acesso do cadete para visibilidade no painel Admin (mesmo antes de preencher notas)
          await registrarAcessoCadete(cadeteRe, {
            qra: cadete.qra || '',
            nome: cadete.nome,
            apenasTocar: Boolean(dados.remoto)
          });
        }
      }

      setCarregandoDados(false);
    }
    init();
    return () => {
      ativo = false;
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [cadeteRe, cadete.notaAdmin2Cfo]);

  // Cálculos P1, P2 e Média Final 2º CFO (P1 = soma Jan..Nov ÷ 11)
  const { mediaConduta, mesesPreenchidosCount } = useMemo(
    () => calcularP1Conduta(condutas),
    [condutas]
  );

  const mediaAnualEf = useMemo(() => {
    const ef = notas['c2_ed_fisica_2'] || {};
    const t1 = parseNota(ef.vc1 ?? ef.taf1);
    const t2 = parseNota(ef.vc2 ?? ef.taf2 ?? ef.ve1);
    if (t1 !== null && t2 !== null) return (t1 + t2) / 2;
    if (t1 !== null) return t1;
    if (t2 !== null) return t2;
    return 0.0;
  }, [notas]);

  const calculos = useMemo(() => {
    let somaMf = 0;
    let countMaterias = 0;
    let totalIsentas = 0;
    let totalEmVf = 0;

    MATERIAS_2CFO.forEach(m => {
      const ap = calcularAproveitamento(m, notas[m.id] || {});
      if (ap.mf !== null) {
        somaMf += ap.mf;
        countMaterias++;
      }
      if (ap.isVf) totalEmVf++;
      else if (ap.status.includes('Aprovado') || ap.status.includes('Isenção')) totalIsentas++;
    });

    const mediaIntelectual = countMaterias > 0 ? somaMf / countMaterias : 0.0;
    const notaPeriodo = (2 * mediaIntelectual + 1 * mediaConduta) / 3;

    return {
      mediaIntelectual,
      mediaConduta,
      mesesPreenchidosCount,
      notaPeriodo,
      countMaterias,
      totalIsentas,
      totalEmVf
    };
  }, [notas, mediaConduta, mesesPreenchidosCount]);

  const totalFaltamPreencher = useMemo(() => {
    return MATERIAS_2CFO.filter(m => isMateriaIncompleta(m, notas)).length;
  }, [notas]);

  const cadetePreencheuTudo = totalFaltamPreencher === 0 && mesesPreenchidosCount >= MESES_CONDUTA_QTD;

  const pendenciasProvasLista = useMemo(
    () => extrairPendenciasProvasDeNotas(notas, MATERIAS_2CFO),
    [notas]
  );

  // Atualiza a posição na Classificação Prévia automaticamente apenas para quem já completou tudo
  useEffect(() => {
    if (carregandoDados) return;
    if (!cadetePreencheuTudo) {
      setMinhaPosicaoPrevia(null);
      return;
    }
    let ativo = true;
    const t = setTimeout(async () => {
      try {
        const res = await listarClassificacaoPreviaCompletos();
        if (!ativo) return;
        const meu = (res.lista || []).find(c => c.re === cadeteRe);
        setMinhaPosicaoPrevia({
          posPrevia: meu?.posPrevia ?? null,
          totalCompletos: res.totalCompletos ?? 0,
          totalTurma: res.totalTurma ?? 197
        });
      } catch (e) {}
    }, 450);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [carregandoDados, cadetePreencheuTudo, calculos.notaPeriodo, cadeteRe]);

  const materiasComNotaCount = useMemo(() => {
    return MATERIAS_2CFO.filter(m => {
      const n = notas[m.id];
      return n && Object.values(n).some(v => v !== undefined && v !== null && String(v).trim() !== '');
    }).length;
  }, [notas]);

  // Comparação Automática: Nota Calculada × Nota da Administração
  const auditoria = useMemo(() => {
    const notaAdminNum = parseNota(notaAdminInput);
    const notaCalcNum = calculos.notaPeriodo;
    if (notaAdminNum === null) {
      return {
        temNotaAdmin: false,
        notaAdminNum: null,
        notaCalcNum,
        diferenca: null,
        status: 'aguardando'
      };
    }
    const diff = notaAdminNum - notaCalcNum; // (+) Adm deu a mais (verde), (-) Adm deu a menos (vermelho)
    const isDivergente = Math.abs(diff) > 0.002;
    return {
      temNotaAdmin: true,
      notaAdminNum,
      notaCalcNum,
      diferenca: diff,
      status: isDivergente ? 'divergencia' : 'conferido_ok'
    };
  }, [notaAdminInput, calculos.notaPeriodo]);

  // Helper puro para computar resumo atualizado (P2, P1, Média 2º CFO, contagem de matérias e meses)
  const montarResumoParaSync = (notasObj = notas, condutasArr = condutas, notaAdminStr = notaAdminInput) => {
    let somaMf = 0;
    let countMat = 0;
    MATERIAS_2CFO.forEach(m => {
      const ap = calcularAproveitamento(m, notasObj[m.id] || {});
      if (ap.mf !== null) {
        somaMf += ap.mf;
        countMat++;
      }
    });
    const p2Val = countMat > 0 ? somaMf / countMat : 0.0;
    const materiasCompletasCount = MATERIAS_2CFO.filter(m => !isMateriaIncompleta(m, notasObj)).length;
    const { mediaConduta: p1Val, mesesPreenchidosCount: mesesCondutaCount } = calcularP1Conduta(condutasArr);
    const media2CfoVal = (2 * p2Val + 1 * p1Val) / 3;
    const admNum = parseNota(notaAdminStr);
    const difVal = admNum !== null ? admNum - media2CfoVal : null;
    const statusConf = admNum === null ? 'aguardando' : (Math.abs(difVal) > 0.002 ? 'divergencia' : 'conferido_ok');

    return {
      qra: cadete.qra || '',
      nome: cadete.nome,
      materiasPreenchidas: materiasCompletasCount,
      mesesConduta: mesesCondutaCount,
      notaP2: p2Val.toFixed(3),
      notaP1: p1Val.toFixed(3),
      notaCalculada2Cfo: media2CfoVal.toFixed(3),
      ...(difVal !== null ? { diferenca: difVal.toFixed(3) } : {}),
      statusConferencia: statusConf
    };
  };

  // Persistência em segundo plano (debounce para digitação fluida)
  const agendarSync = (notasAlvo, condutasAlvo, notaAdminAlvo, payloadExtra = {}) => {
    if (isModoSimulacao) return;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(async () => {
      const resumoSync = montarResumoParaSync(notasAlvo, condutasAlvo, notaAdminAlvo);
      const res = await salvarDadosCadete(cadeteRe, {
        ...resumoSync,
        ...payloadExtra
      });
      verificarResultadoSync(res);
    }, 350);
  };

  const handleAtualizarNota = (materiaId, campo, valor) => {
    const materiaObj = MATERIAS_2CFO.find(m => m.id === materiaId);
    setNotas(prev => {
      const novoObj = {
        ...(prev[materiaId] || {}),
        [campo]: valor
      };
      if (materiaObj && listarProvasFaltantesMateria(materiaObj, novoObj).length === 0) {
        delete novoObj.faltaJustificada;
      }
      const updated = {
        ...prev,
        [materiaId]: novoObj
      };
      if (!isModoSimulacao) {
        agendarSync(updated, condutas, notaAdminInput, { notas: updated });
      }
      return updated;
    });
  };

  const handleAlternarFaltaProva = (materia) => {
    const atual = Boolean(notas[materia.id]?.faltaJustificada);
    const proximoEstado = !atual;
    const faltantes = listarProvasFaltantesMateria(materia, notas[materia.id] || {});
    setNotas(prev => {
      const updated = {
        ...prev,
        [materia.id]: {
          ...(prev[materia.id] || {}),
          faltaJustificada: proximoEstado
        }
      };
      if (!isModoSimulacao) {
        agendarSync(updated, condutas, notaAdminInput, { notas: updated });
      }
      return updated;
    });
    if (proximoEstado && faltantes.length > 0) {
      showFeedback(`⚠️ Pendência (${faltantes.join(', ')}) registrada em ${materia.nome}. Ela aparecerá com alerta no ranking até a nota ser lançada.`);
    } else {
      showFeedback(`✓ Pendência removida de ${materia.nome}.`);
    }
  };

  const handleAtualizarNotaAdmin = (val) => {
    setNotaAdminInput(val);
    setRegistroConferenciaStatus(null);
    if (!isModoSimulacao) {
      agendarSync(notas, condutas, val, { notaAdminManual: val });
    }
  };

  const handleAplicarTaf = () => {
    const t1 = String(tafValues.taf1 || '').trim();
    const t2 = String(tafValues.taf2 || '').trim();
    setNotas(prev => {
      const updated = {
        ...prev,
        c2_ed_fisica_2: {
          ...(prev.c2_ed_fisica_2 || {}),
          vc1: t1,
          vc2: t2,
          taf1: t1,
          taf2: t2,
          ef_sem1_vc: tafValues.sem1_vc || '',
          ef_sem1_ve: tafValues.sem1_ve || '',
          ef_sem2_vc: tafValues.sem2_vc || '',
          ef_sem2_ve: tafValues.sem2_ve || ''
        }
      };
      if (!isModoSimulacao) agendarSync(updated, condutas, notaAdminInput, { notas: updated });
      return updated;
    });
    setIsTafModalOpen(false);
    showFeedback('✓ Notas de Educação Física aplicadas no boletim!');
  };

  // Módulo SGE
  const handleAnalisarSge = () => {
    if (!sgeTexto.trim()) {
      showFeedback('Cole o texto copiado da tela de notas do SGE antes de prosseguir.', 'error');
      return;
    }
    const resultado = parseSgeTexto(sgeTexto, MATERIAS_2CFO, notas);
    if (!resultado.sucesso) {
      showFeedback(resultado.mensagem || 'Não foi possível identificar matérias no texto.', 'error');
      return;
    }
    const edicoes = {};
    resultado.materiasGrade.forEach(m => {
      edicoes[m.id] = {
        vc1: m.notas.vc1 || '',
        vc2: m.notas.vc2 || '',
        ve1: m.notas.ve1 || '',
        ve2: m.notas.ve2 || '',
        vf: m.notas.vf || '',
        ...(m.notas.ef_sem1_vc ? { ef_sem1_vc: m.notas.ef_sem1_vc } : {}),
        ...(m.notas.ef_sem1_ve ? { ef_sem1_ve: m.notas.ef_sem1_ve } : {}),
        ...(m.notas.ef_sem2_vc ? { ef_sem2_vc: m.notas.ef_sem2_vc } : {}),
        ...(m.notas.ef_sem2_ve ? { ef_sem2_ve: m.notas.ef_sem2_ve } : {}),
        modificado: false
      };
    });
    setSgeResultado(resultado);
    setSgeEdicoes(edicoes);
    setSgeFiltroStatus('todas');
    setSgeBusca('');
    setSgeEtapa('conferencia');
    showFeedback(`Identificadas ${resultado.estatisticas.totalLidas} de 29 matérias do SGE!`);
  };

  const handleRatificarSge = async () => {
    const sanitizar = v => {
      if (v === undefined || v === null || String(v).trim() === '') return '';
      const n = parseNota(v);
      return n === null ? '' : n.toFixed(3).replace('.', ',');
    };
    const novasNotas = { ...notas };
    Object.entries(sgeEdicoes).forEach(([matId, n]) => {
      const sVc1 = sanitizar(n.vc1);
      const sVc2 = sanitizar(n.vc2);
      const sVe1 = sanitizar(n.ve1);
      const sVe2 = sanitizar(n.ve2);
      const sVf = sanitizar(n.vf);
      const isEF = matId === 'c2_ed_fisica_2';

      novasNotas[matId] = {
        ...(novasNotas[matId] || {}),
        ...(sVc1 !== '' ? { vc1: sVc1 } : {}),
        ...(sVc2 !== '' ? { vc2: sVc2 } : {}),
        ...(sVe1 !== '' ? { ve1: sVe1 } : {}),
        ...(sVe2 !== '' ? { ve2: sVe2 } : {}),
        ...(sVf !== '' ? { vf: sVf } : {}),
        ...(isEF && sVc1 !== '' ? { taf1: sVc1 } : {}),
        ...(isEF && sVc2 !== '' ? { taf2: sVc2 } : {}),
        ...(isEF && n.ef_sem1_vc ? { ef_sem1_vc: n.ef_sem1_vc } : {}),
        ...(isEF && n.ef_sem1_ve ? { ef_sem1_ve: n.ef_sem1_ve } : {}),
        ...(isEF && n.ef_sem2_vc ? { ef_sem2_vc: n.ef_sem2_vc } : {}),
        ...(isEF && n.ef_sem2_ve ? { ef_sem2_ve: n.ef_sem2_ve } : {})
      };
    });

    const agoraIso = new Date().toISOString();
    setNotas(novasNotas);
    setUltimaSyncSge(agoraIso);
    setIsSgeModalOpen(false);
    const resSync = await salvarDadosCadete(cadeteRe, {
      ...montarResumoParaSync(novasNotas, condutas, notaAdminInput),
      notas: novasNotas,
      ultimaSincronizacaoSge: agoraIso
    });
    const nuvemOk = verificarResultadoSync(resSync);
    showFeedback(
      nuvemOk
        ? '✅ Notas do SGE importadas e salvas na nuvem!'
        : '⚠️ Salvo só neste aparelho! Erro ao gravar no banco Supabase.',
      nuvemOk ? 'success' : 'error'
    );
  };

  // Registrar conferência OK ou Divergência
  const handleRegistrarConferencia = async () => {
    if (!auditoria.temNotaAdmin) {
      showFeedback('Informe a nota divulgada pela Administração antes de registrar a conferência.', 'error');
      return;
    }
    if (auditoria.status === 'divergencia' && !justificativa.trim()) {
      showFeedback('Escreva nas observações o motivo da divergência (ex: não sei, nota de conduta ou alguma matéria).', 'error');
      observacaoInputRef.current?.focus();
      return;
    }
    const codigo = gerarCodigoAutenticidade(cadeteRe);
    const res = await registrarConferenciaOuDivergencia({
      re: cadeteRe,
      nome_completo: cadete.nome,
      nota_admin_2cfo: auditoria.notaAdminNum.toFixed(3),
      nota_calculada_2cfo: auditoria.notaCalcNum.toFixed(3),
      nota_p2: calculos.mediaIntelectual.toFixed(3),
      nota_p1: calculos.mediaConduta.toFixed(3),
      diferenca: auditoria.diferenca.toFixed(3),
      status: auditoria.status,
      justificativa: justificativa.trim(),
      codigo_comprovante: codigo
    });

    await salvarDadosCadete(cadeteRe, {
      nome: cadete.nome,
      notaAdminManual: notaAdminInput,
      notaP2: calculos.mediaIntelectual.toFixed(3),
      notaP1: calculos.mediaConduta.toFixed(3),
      notaCalculada2Cfo: calculos.notaPeriodo.toFixed(3),
      diferenca: auditoria.diferenca.toFixed(3),
      statusConferencia: auditoria.status
    });

    setRegistroConferenciaStatus({
      codigo,
      status: auditoria.status,
      remoto: res.remoto
    });
    showFeedback(
      auditoria.status === 'divergencia'
        ? `⚠️ Divergência registrada! Chave: ${codigo}. Gere o PDF comprobatório ao lado.`
        : `✓ Conferência confirmada! Chave: ${codigo}.`
    );
  };

  const getBloqueioPdfDivergencia = () => {
    if (auditoria.status !== 'divergencia') return null;
    if (!justificativa.trim()) {
      return 'Para baixar o PDF em caso de divergência, escreva uma observação (ex: não sei, nota de conduta ou alguma matéria).';
    }
    if (registroConferenciaStatus?.status !== 'divergencia') {
      return 'Clique primeiro em "📩 Registrar Divergência" antes de baixar ou imprimir o PDF.';
    }
    return null;
  };

  const handleAbrirModalPdf = () => {
    const motivoBloqueio = getBloqueioPdfDivergencia();
    if (motivoBloqueio) {
      showFeedback(motivoBloqueio, 'error');
      if (!justificativa.trim()) {
        setTimeout(() => observacaoInputRef.current?.focus(), 60);
      }
      return;
    }
    setIsPdfModalOpen(true);
  };

  const handleAbrirClassificacaoPrevia = async () => {
    setBuscaClassificacao('');
    setIsClassificacaoModalOpen(true);

    // Somente quem já preencheu todas as 29 matérias e os 11 meses de conduta acessa a lista
    if (!cadetePreencheuTudo) {
      setClassificacaoData({ lista: [], totalCompletos: 0, totalTurma: 197, remoto: false });
      return;
    }

    setClassificacaoLoading(true);
    try {
      if (!isModoSimulacao) {
        if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
        await salvarDadosCadete(cadeteRe, {
          ...montarResumoParaSync(notas, condutas, notaAdminInput),
          notas,
          condutas
        });
      }
      const res = await listarClassificacaoPreviaCompletos();
      setClassificacaoData(res);
      const meu = (res.lista || []).find(c => c.re === cadeteRe);
      setMinhaPosicaoPrevia({
        posPrevia: meu?.posPrevia ?? null,
        totalCompletos: res.totalCompletos ?? 0,
        totalTurma: res.totalTurma ?? 197
      });
    } finally {
      setClassificacaoLoading(false);
    }
  };

  // Gerar Documento Comprobatório (PDF)
  const handleGerarPdf = async (acao = 'download') => {
    const motivoBloqueio = getBloqueioPdfDivergencia();
    if (motivoBloqueio) {
      setIsPdfModalOpen(false);
      showFeedback(motivoBloqueio, 'error');
      if (!justificativa.trim()) {
        setTimeout(() => observacaoInputRef.current?.focus(), 60);
      }
      return;
    }
    try {
      setPdfLoading(true);
      const codigo = registroConferenciaStatus?.codigo || gerarCodigoAutenticidade(cadeteRe);
      const res = await gerarEspelhoPdf({
        cadete: {
          re: cadeteRe,
          qra: cadete.qra,
          nomeCompleto: cadete.nome,
          nome: cadete.nome,
          nota1Cfo: cadete.nota1Cfo,
          pos1Cfo: cadete.pos1Cfo
        },
        materiasLista: MATERIAS_2CFO,
        notas,
        condutas,
        regrasConfig: REGRAS_2CFO,
        calculos,
        auditoria: {
          notaCalculada: calculos.notaPeriodo,
          notaAdmin: auditoria.notaAdminNum,
          diferenca: auditoria.diferenca,
          status: auditoria.status,
          justificativa: justificativa.trim(),
          codigoComprovante: codigo
        },
        opcoes: pdfOpcoes,
        acao
      });
      if (res?.sucesso) {
        showFeedback(
          acao === 'download'
            ? `✓ Documento comprobatório gerado: ${res.nomeArquivo}`
            : '✓ Documento pronto para visualização/impressão!'
        );
      }
    } catch (err) {
      showFeedback('Erro ao gerar documento em PDF.', 'error');
    } finally {
      setPdfLoading(false);
    }
  };

  // Limpar Notas com confirmação obrigatória
  const handleConfirmarLimparNotas = async () => {
    if ((!limparOpcoes.intelectuais && !limparOpcoes.conduta) || !confirmacaoLimpar) return;
    let proxNotas = notas;
    let proxCondutas = condutas;
    const payload = {};
    const partes = [];

    if (limparOpcoes.intelectuais) {
      proxNotas = {};
      setNotas({});
      setTafValues({ sem1_vc: '', sem1_ve: '', taf1: '', sem2_vc: '', sem2_ve: '', taf2: '' });
      payload.notas = {};
      partes.push('notas intelectuais');
    }
    if (limparOpcoes.conduta) {
      proxCondutas = Array(12).fill('');
      setCondutas(proxCondutas);
      payload.condutas = proxCondutas;
      partes.push('notas de conduta escolar');
    }
    if (!isModoSimulacao) {
      await salvarDadosCadete(cadeteRe, {
        ...montarResumoParaSync(proxNotas, proxCondutas, notaAdminInput),
        ...payload
      });
    }
    setIsLimparModalOpen(false);
    setConfirmacaoLimpar(false);
    showFeedback(`✓ ${partes.join(' e ').replace(/^\w/, c => c.toUpperCase())} apagadas com sucesso!`);
  };

  // Simulação
  const handleAlternarSimulacao = () => {
    if (!isModoSimulacao) {
      setNotasBackupSim(JSON.parse(JSON.stringify(notas)));
      setCondutasBackupSim([...condutas]);
      setIsModoSimulacao(true);
      showFeedback('🔮 Modo Simulação ativado: suas notas reais estão protegidas.');
    } else {
      if (notasBackupSim) setNotas(notasBackupSim);
      if (condutasBackupSim) setCondutas(condutasBackupSim);
      setIsModoSimulacao(false);
      setNotasBackupSim(null);
      setCondutasBackupSim(null);
      showFeedback('Modo Simulação desativado. Notas reais restauradas.');
    }
  };

  // Backup JSON
  const handleExportarBackup = () => {
    const payload = {
      versao: 'asp28-1.0',
      exportadoEm: new Date().toISOString(),
      cadete: { re: cadeteRe, nome: cadete.nome },
      notas,
      condutas,
      notaAdminInput
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_asp28_${cadeteRe.replace('-', '')}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showFeedback('✓ Cópia de segurança baixada!');
  };

  const handleCarregarBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const data = JSON.parse(ev.target.result);
        setBackupUploadData({
          nomeArquivo: file.name,
          cadeteNome: data.cadete?.nome || 'Cadete',
          cadeteRe: data.cadete?.re || '—',
          qtdNotas: data.notas ? Object.keys(data.notas).length : 0,
          rawPayload: data
        });
      } catch {
        showFeedback('Arquivo JSON inválido.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleRestaurarBackup = async () => {
    if (!backupUploadData?.rawPayload) return;
    const { rawPayload } = backupUploadData;
    let proxNotas = notas;
    let proxCondutas = condutas;
    let proxAdmin = notaAdminInput;
    const novosDados = {};
    if (rawPayload.notas) {
      proxNotas = rawPayload.notas;
      setNotas(rawPayload.notas);
      novosDados.notas = rawPayload.notas;
    }
    if (Array.isArray(rawPayload.condutas) && rawPayload.condutas.length >= 11) {
      proxCondutas = sanitizarCondutas(rawPayload.condutas);
      setCondutas(proxCondutas);
      novosDados.condutas = proxCondutas;
    }
    if (rawPayload.notaAdminInput !== undefined) {
      proxAdmin = rawPayload.notaAdminInput;
      setNotaAdminInput(rawPayload.notaAdminInput);
      novosDados.notaAdminManual = rawPayload.notaAdminInput;
    }
    await salvarDadosCadete(cadeteRe, {
      ...montarResumoParaSync(proxNotas, proxCondutas, proxAdmin),
      ...novosDados
    });
    setBackupUploadData(null);
    setIsBackupModalOpen(false);
    showFeedback('✓ Backup restaurado com sucesso!');
  };

  const materiasFiltradas = useMemo(() => {
    return MATERIAS_2CFO.filter(m => {
      if (busca.trim() && !m.nome.toLowerCase().includes(busca.toLowerCase())) return false;
      const ap = calcularAproveitamento(m, notas[m.id] || {});
      if (filtroStatus === 'falta') return isMateriaIncompleta(m, notas);
      if (filtroStatus === 'iso') return !ap.isVf && (ap.status.includes('Aprovado') || ap.status.includes('Isenção'));
      if (filtroStatus === 'vf') return ap.isVf;
      if (filtroStatus === 'ef') return Boolean(m.isEF || m.id === 'c2_ed_fisica_2');
      return true;
    });
  }, [busca, filtroStatus, notas]);

  return (
    <div className="wrap">
      {/* CABEÇALHO DO CADETE ASP 2028 */}
      <div className="top" style={{
        marginBottom: '0px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '8px',
        flexWrap: 'wrap'
      }}>
        <div className="who" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="pill" title={cadete.nome}>
            {ICONS.user}
            <span><strong>{cadete.qra || cadete.nome}</strong> · RE {cadeteRe}</span>
          </span>
          <span className="pill" style={{ background: '#eff6ff', borderColor: '#bfdbfe', color: '#1d4ed8', fontWeight: '700' }}>
            2º CFO · Aspirantes 2028
          </span>
        </div>

        <div className="top-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span className="dev-credit" style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '500', letterSpacing: '0.01em' }}>
            Desenvolvido por Bilard - Asp 28
          </span>
          <button
            type="button"
            className="ds-btn danger logout-btn"
            onClick={onLogout}
            style={{
              borderRadius: '999px',
              padding: '6px 16px',
              fontWeight: '700',
              fontSize: '12px',
              background: '#dc2626',
              borderColor: '#b91c1c',
              color: '#ffffff'
            }}
            title="Sair e consultar outro RE"
          >
            Sair
          </button>
        </div>
      </div>

      {feedback && (
        <div style={{
          position: 'fixed',
          top: '18px',
          right: '18px',
          zIndex: 10050,
          background: feedback.tipo === 'error' ? '#991b1b' : '#065f46',
          color: '#fff',
          padding: '12px 16px',
          borderRadius: '12px',
          boxShadow: '0 10px 28px rgba(0,0,0,0.2)',
          fontSize: '13px',
          fontWeight: '700',
          maxWidth: '420px'
        }}>
          {feedback.msg}
        </div>
      )}

      {erroSyncNuvem && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '14px',
          background: '#fef2f2',
          border: '1.5px solid #f87171',
          color: '#991b1b',
          fontSize: '12.5px',
          fontWeight: '700',
          marginBottom: '4px'
        }}>
          ⚠️ Atenção: erro ao salvar/ler seus dados no banco Supabase (<code>{erroSyncNuvem}</code>). Por enquanto suas notas estão salvas apenas neste aparelho e não aparecerão em outro celular/PC.
        </div>
      )}

      {carregandoDados ? (
        <div className="panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}>
          Carregando notas do 2º CFO para RE {cadeteRe}...
        </div>
      ) : (
        <>
          {/* ATALHO RÁPIDO CENTRALIZADO EM DESTAQUE (IMPORTAR SGE + CONDUTA + PDF + RANKING) */}
          <div
            className="quick-actions-banner"
            style={{
              background: 'linear-gradient(135deg, rgba(14, 53, 104, 0.05) 0%, rgba(5, 150, 105, 0.07) 100%)',
              border: '1.5px solid #cbd5e1',
              borderRadius: '14px',
              padding: '10px 14px',
              boxShadow: '0 3px 10px rgba(14, 53, 104, 0.05)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center'
            }}
          >
            <div className="quick-actions-row" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', flexWrap: 'wrap', width: '100%' }}>
              <button
                type="button"
                className="ds-btn success"
                onClick={() => {
                  setSgeEtapa('colar');
                  setSgeTexto('');
                  setSgeResultado(null);
                  setIsSgeModalOpen(true);
                }}
                style={{
                  fontWeight: '800',
                  fontSize: '13px',
                  padding: '8px 16px',
                  boxShadow: '0 3px 10px rgba(5, 150, 105, 0.22)'
                }}
              >
                📥 1. Importar do SGE
              </button>
              <button
                type="button"
                className="ds-btn"
                onClick={() => setIsCondutaModalOpen(true)}
                style={{
                  fontWeight: '700',
                  fontSize: '13px',
                  padding: '8px 16px',
                  background: '#ffffff',
                  border: '1.5px solid #0e3568',
                  color: '#0e3568',
                  boxShadow: '0 2px 6px rgba(14, 53, 104, 0.08)'
                }}
              >
                {ICONS.edit} 2. Lançar Conduta (P1)
              </button>
              <button
                type="button"
                className="ds-btn primary"
                onClick={() => handleGerarPdf('download')}
                disabled={pdfLoading}
                style={{
                  fontWeight: '800',
                  fontSize: '13px',
                  padding: '8px 16px',
                  boxShadow: '0 3px 10px rgba(29, 78, 216, 0.22)'
                }}
              >
                {ICONS.file} {pdfLoading ? 'Gerando PDF...' : <>3. Baixar PDF<span className="hide-xs"> Comprobatório</span></>}
              </button>
              <button
                type="button"
                className="ds-btn"
                onClick={handleAbrirClassificacaoPrevia}
                style={{
                  fontWeight: '800',
                  fontSize: '13px',
                  padding: '8px 16px',
                  background: cadetePreencheuTudo
                    ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                    : '#ffffff',
                  border: `1.5px solid ${cadetePreencheuTudo ? '#d97706' : '#cbd5e1'}`,
                  color: cadetePreencheuTudo ? '#ffffff' : '#475569',
                  boxShadow: cadetePreencheuTudo ? '0 3px 10px rgba(217, 119, 6, 0.22)' : '0 2px 6px rgba(15, 23, 42, 0.05)'
                }}
                title={cadetePreencheuTudo ? 'Ver Classificação Prévia dos cadetes completos' : 'Preencha todas as 29 matérias e os 11 meses de Conduta para liberar'}
              >
                🏆 Classificação Prévia {!cadetePreencheuTudo && '🔒'}
              </button>
            </div>
          </div>

          {/* HERO GRID: CÁLCULO 2º CFO + AUDITORIA VS ADMINISTRAÇÃO */}
          <div className="grid2">
            {/* Card Esquerdo: Nota Calculada (P2 + P1) */}
            <div className="card">
              <div className="top">
                <h2>Minha Nota Calculada (2º CFO)</h2>
                <span className="tag solid hide-xs">
                  Aspirantes 2028 · 29 matérias
                </span>
              </div>

              <div className="hero">
                <div>
                  <span className="label">MÉDIA FINAL (2º CFO)</span>
                  <div className="big num">{formatMil(calculos.notaPeriodo)}</div>
                  <div className="formula">(2 × P2 + 1 × P1) ÷ 3</div>
                </div>

                <div
                  className="rank"
                  style={cadetePreencheuTudo ? { cursor: 'pointer' } : undefined}
                  onClick={() => {
                    if (cadetePreencheuTudo) handleAbrirClassificacaoPrevia();
                  }}
                  title={cadetePreencheuTudo ? 'Clique para abrir a Classificação Prévia' : undefined}
                >
                  {cadetePreencheuTudo && minhaPosicaoPrevia ? (
                    <>
                      <div className="rank-row">
                        <div className={`medal ${minhaPosicaoPrevia.posPrevia === 1 ? 'gold' : (minhaPosicaoPrevia.posPrevia === 2 ? 'silver' : (minhaPosicaoPrevia.posPrevia === 3 ? 'bronze' : 'default'))}`}>
                          {minhaPosicaoPrevia.posPrevia ? `${minhaPosicaoPrevia.posPrevia}º` : '✓'}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <small>
                            <span>Classificação Prévia</span>
                            <i>{minhaPosicaoPrevia.totalCompletos} de {minhaPosicaoPrevia.totalTurma}</i>
                          </small>
                          <strong style={{ color: 'var(--blue)' }}>
                            {minhaPosicaoPrevia.posPrevia ? `${minhaPosicaoPrevia.posPrevia}º lugar` : 'Calculando...'}
                          </strong>
                        </div>
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                        {minhaPosicaoPrevia.totalCompletos} {minhaPosicaoPrevia.totalCompletos === 1 ? 'cadete já preencheu tudo' : 'cadetes já preencheram tudo'}
                        {pendenciasProvasLista.length > 0 ? ` · ⚠️ ${pendenciasProvasLista.length} c/ pendência` : ''}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rank-row">
                        <div className="medal default">
                          {totalFaltamPreencher === 0 ? '✓' : '📝'}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <small>
                            <span>Preenchimento</span>
                            <i>29 disciplinas</i>
                          </small>
                          <strong>{29 - totalFaltamPreencher} / 29 matérias</strong>
                        </div>
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                        {totalFaltamPreencher === 0
                          ? `Faltam ${11 - mesesPreenchidosCount} mes(es) de Conduta p/ ver sua posição`
                          : `Faltam provas em ${totalFaltamPreencher} matéria(s) — preencha ou marque "Não fiz / Falta"`}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="metrics">
                <div>
                  <span className="k">Intelectual (P2)</span>
                  <span className="v num">{formatMil(calculos.mediaIntelectual)}</span>
                  <div className="bar"><span style={{ width: `${Math.min(100, calculos.mediaIntelectual * 10)}%` }} /></div>
                  <span className="foot"><span className="chip">{calculos.countMaterias} apuradas</span></span>
                </div>

                <div className="interactive" style={{ cursor: 'pointer' }} onClick={() => setIsCondutaModalOpen(true)}>
                  <span className="k">Conduta (P1)</span>
                  <div className="vrow">
                    <span className="v num">{formatMil(mediaConduta)}</span>
                    <button className="edit-btn" type="button" aria-label="Editar conduta">{ICONS.edit}</button>
                  </div>
                  <div className="bar"><span style={{ width: `${Math.min(100, mediaConduta * 10)}%` }} /></div>
                  <span className="foot"><span className="chip">{mesesPreenchidosCount} / 11 meses</span></span>
                </div>

                <div
                  className="interactive"
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    const ef = notas['c2_ed_fisica_2'] || {};
                    setTafValues({
                      sem1_vc: ef.ef_sem1_vc || '',
                      sem1_ve: ef.ef_sem1_ve || '',
                      taf1: ef.vc1 || ef.taf1 || '',
                      sem2_vc: ef.ef_sem2_vc || '',
                      sem2_ve: ef.ef_sem2_ve || '',
                      taf2: ef.vc2 || ef.taf2 || ''
                    });
                    setIsTafModalOpen(true);
                  }}
                >
                  <span className="k">TAF Anual</span>
                  <span className="v num">{formatMil(mediaAnualEf)}</span>
                  <div className="bar"><span style={{ width: `${Math.min(100, mediaAnualEf * 10)}%` }} /></div>
                  <span className="foot"><span className="chip">EF II (2 VCs)</span></span>
                </div>

                <div>
                  <span className="k">Situação</span>
                  <span className={`v num ${calculos.totalEmVf > 0 ? 'warn' : ''}`} style={calculos.totalEmVf === 0 ? { color: 'var(--green)' } : {}}>
                    {calculos.totalEmVf > 0 ? `${calculos.totalEmVf} em VF` : 'Isento'}
                  </span>
                  <div className="bar"><span style={{ width: '100%', background: calculos.totalEmVf > 0 ? 'var(--amber)' : 'var(--green)' }} /></div>
                  <span className="foot"><span className={`chip ${calculos.totalEmVf > 0 ? 'warn' : 'ok'}`}>{calculos.totalIsentas} isentas</span></span>
                </div>
              </div>
            </div>

            {/* Card Direito: CONFERÊNCIA DA NOTA DIVULGADA PELA AVALIAÇÃO */}
            <div className={`card conferencia-card ${auditoria.status === 'conferido_ok' || (auditoria.diferenca ?? 0) > 0.002 ? 'green' : ''}`} style={{
              '--c': (auditoria.diferenca ?? 0) < -0.002 ? '#dc2626' : (auditoria.temNotaAdmin ? 'var(--green)' : '#d97706'),
              borderColor: (auditoria.diferenca ?? 0) < -0.002 ? '#fca5a5' : (auditoria.temNotaAdmin ? '#86efac' : '#fbbf24'),
              background: (auditoria.diferenca ?? 0) < -0.002
                ? 'linear-gradient(180deg, rgba(254, 242, 242, 0.75), #fff)'
                : (auditoria.temNotaAdmin ? 'linear-gradient(180deg, rgba(236, 253, 245, 0.75), #fff)' : 'linear-gradient(180deg, rgba(255, 251, 235, 0.85), #fff)')
            }}>
              <div className="top">
                <h2>Conferência da nota divulgada pela avaliação</h2>
                {cadete.nota1Cfo && (
                  <span className="tag" style={{ fontSize: '11.5px' }}>
                    1º CFO: {cadete.nota1Cfo}
                  </span>
                )}
              </div>

              <div className="conferencia-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px', marginBottom: '12px' }}>
                <div style={{
                  padding: '12px',
                  borderRadius: '12px',
                  background: auditoria.temNotaAdmin ? 'var(--track)' : '#fffbeb',
                  border: auditoria.temNotaAdmin ? '1px solid var(--line)' : '1.5px solid #f59e0b'
                }}>
                  <span style={{ fontSize: '10.5px', fontWeight: '800', color: auditoria.temNotaAdmin ? 'var(--muted)' : '#b45309', textTransform: 'uppercase' }}>
                    Nota Divulgada pela avaliação {!auditoria.temNotaAdmin && '👆'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="Ex: 9,650"
                    value={notaAdminInput}
                    onChange={e => handleAtualizarNotaAdmin(e.target.value)}
                    className="ds-input num"
                    style={{
                      marginTop: '6px',
                      width: '100%',
                      fontSize: '20px',
                      fontWeight: '800',
                      textAlign: 'center',
                      height: '40px',
                      borderRadius: '10px',
                      background: '#fff',
                      borderColor: auditoria.temNotaAdmin ? undefined : '#d97706'
                    }}
                  />
                  <small style={{ display: 'block', marginTop: '4px', fontSize: '10.5px', fontWeight: auditoria.temNotaAdmin ? '500' : '700', color: auditoria.temNotaAdmin ? 'var(--muted)' : '#92400e' }}>
                    {cadete.notaAdmin2Cfo
                      ? 'Puxada da lista oficial'
                      : (auditoria.temNotaAdmin ? 'Nota da avaliação informada' : 'Digite aqui a nota que saiu para você')}
                  </small>
                </div>

                <div style={{
                  padding: '12px',
                  borderRadius: '12px',
                  border: `1.5px solid ${(auditoria.diferenca ?? 0) < -0.002 ? '#dc2626' : (auditoria.temNotaAdmin ? '#059669' : '#fcd34d')}`,
                  background: '#fff',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  textAlign: 'center'
                }}>
                  <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--muted)', textTransform: 'uppercase' }}>
                    Resultado da Conferência
                  </span>
                  {!auditoria.temNotaAdmin ? (
                    <div style={{ marginTop: '6px' }}>
                      <div style={{ fontSize: '14px', fontWeight: '800', color: '#b45309' }}>
                        ⏳ Aguardando você digitar
                      </div>
                      <small style={{ display: 'block', marginTop: '3px', fontSize: '11px', color: '#92400e', lineHeight: '1.35' }}>
                        Coloque ao lado a nota divulgada pela avaliação para conferir!
                      </small>
                    </div>
                  ) : auditoria.status === 'conferido_ok' ? (
                    <>
                      <div style={{ fontSize: '18px', fontWeight: '800', color: '#059669', marginTop: '4px' }}>
                        ✓ CONFERE
                      </div>
                      <small style={{ fontSize: '11px', color: '#047857' }}>
                        Diferença: 0,000 pts
                      </small>
                    </>
                  ) : auditoria.diferenca > 0.002 ? (
                    <>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#059669', marginTop: '4px' }}>
                        ✓ ADM DEU A MAIS
                      </div>
                      <small style={{ fontSize: '12px', fontWeight: '800', color: '#059669' }}>
                        +{formatMil(auditoria.diferenca)} pts (tende a diminuir)
                      </small>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: '#dc2626', marginTop: '4px' }}>
                        ⚠️ ADM DEU A MENOS
                      </div>
                      <small style={{ fontSize: '12px', fontWeight: '800', color: '#b91c1c' }}>
                        {formatMil(auditoria.diferenca)} pts (precisa aumentar)
                      </small>
                    </>
                  )}
                </div>
              </div>

              {auditoria.status === 'divergencia' && (
                <div className="conferencia-obs" style={{ marginBottom: '10px' }}>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: '#991b1b', marginBottom: '4px' }}>
                    Observação da divergência (obrigatória para baixar o PDF): *
                  </label>
                  <input
                    ref={observacaoInputRef}
                    type="text"
                    className="ds-input"
                    placeholder="Ex: não sei, nota de conduta ou alguma matéria"
                    value={justificativa}
                    onChange={e => {
                      setJustificativa(e.target.value);
                      if (registroConferenciaStatus?.status === 'divergencia') {
                        setRegistroConferenciaStatus(null);
                      }
                    }}
                    style={{
                      width: '100%',
                      fontSize: '12.5px',
                      borderRadius: '10px',
                      borderColor: !justificativa.trim() ? '#f87171' : '#86efac',
                      background: '#fff'
                    }}
                  />
                  {(!justificativa.trim() || registroConferenciaStatus?.status !== 'divergencia') && (
                    <div className="conferencia-obs-hint" style={{ marginTop: '6px', fontSize: '11px', color: '#b91c1c', fontWeight: '600' }}>
                      {!justificativa.trim()
                        ? '1) Escreva algo nas observações acima · 2) Clique em "Registrar Divergência" para liberar o PDF.'
                        : '✓ Observação preenchida! Agora clique em "📩 Registrar Divergência" para liberar o PDF.'}
                    </div>
                  )}
                </div>
              )}

              <div className="conferencia-btns" style={{
                display: 'grid',
                gridTemplateColumns: auditoria.temNotaAdmin ? 'repeat(2, minmax(0, 1fr))' : '1fr',
                gap: '8px',
                marginTop: 'auto'
              }}>
                <button
                  type="button"
                  className="ds-btn primary"
                  onClick={() => handleGerarPdf('download')}
                  disabled={pdfLoading}
                  style={{ width: '100%', justifyContent: 'center', fontWeight: '700', fontSize: '12px', padding: '10px 10px' }}
                >
                  {ICONS.file} {pdfLoading ? 'Gerando PDF...' : <>Baixar PDF<span className="hide-xs"> Comprobatório</span></>}
                </button>

                {auditoria.temNotaAdmin && (
                  <button
                    type="button"
                    className={`ds-btn ${auditoria.status === 'divergencia' ? 'danger' : 'success'}`}
                    onClick={handleRegistrarConferencia}
                    style={{ width: '100%', justifyContent: 'center', fontWeight: '700', fontSize: '12px', padding: '10px 10px' }}
                  >
                    {auditoria.status === 'divergencia' ? '📩 Registrar Divergência' : '✓ Confirmar Conferência'}
                  </button>
                )}
              </div>

              {registroConferenciaStatus && (
                <div style={{ marginTop: '8px', fontSize: '11.5px', color: '#047857', fontWeight: '600' }}>
                  ✓ Protocolo registrado: <code>{registroConferenciaStatus.codigo}</code>
                </div>
              )}
            </div>
          </div>

          {/* PAINEL DAS 29 DISCIPLINAS */}
          <section className="panel">
            <div className="row">
              <div className="filters">
                <button className="f" aria-pressed={filtroStatus === 'all'} onClick={() => setFiltroStatus('all')}>
                  Todas (29)
                </button>
                <button className={`f ${totalFaltamPreencher > 0 ? 'warn' : ''}`} aria-pressed={filtroStatus === 'falta'} onClick={() => setFiltroStatus('falta')}>
                  Falta preencher ({totalFaltamPreencher})
                </button>
                <button className="f" aria-pressed={filtroStatus === 'iso'} onClick={() => setFiltroStatus('iso')}>
                  Isentas ({calculos.totalIsentas})
                </button>
                <button className="f" aria-pressed={filtroStatus === 'vf'} onClick={() => setFiltroStatus('vf')}>
                  Em VF ({calculos.totalEmVf})
                </button>
                <button className="f" aria-pressed={filtroStatus === 'ef'} onClick={() => setFiltroStatus('ef')}>
                  Ed. Física (1)
                </button>
              </div>

              <div className="tools">
                <div className="seg">
                  <button aria-pressed={modoGrade} aria-label="Grade" onClick={() => setModoGrade(true)}>{ICONS.grid}</button>
                  <button aria-pressed={!modoGrade} aria-label="Lista" onClick={() => setModoGrade(false)}>{ICONS.rows}</button>
                </div>

                <label className="search">
                  {ICONS.search}
                  <input placeholder="Buscar disciplina..." value={busca} onChange={e => setBusca(e.target.value)} />
                </label>

                <button
                  type="button"
                  className="ds-btn mobile-hide-dup"
                  onClick={() => {
                    setSgeEtapa('colar');
                    setSgeTexto('');
                    setSgeResultado(null);
                    setIsSgeModalOpen(true);
                  }}
                  style={{ fontSize: '12px', fontWeight: '700', borderColor: '#059669', color: '#047857', background: 'rgba(5,150,105,0.08)' }}
                >
                  📥 Importar do SGE
                </button>

                <button
                  type="button"
                  className="ds-btn"
                  onClick={() => { setBackupUploadData(null); setIsBackupModalOpen(true); }}
                  style={{ fontSize: '12px', fontWeight: '700' }}
                >
                  {ICONS.database} Backup
                </button>

                <button
                  type="button"
                  className="ds-btn mobile-hide-dup"
                  onClick={handleAbrirModalPdf}
                  style={{ fontSize: '12px', fontWeight: '700', borderColor: 'var(--blue)', color: 'var(--blue)' }}
                >
                  {ICONS.file} PDF Comprobatório
                </button>

                <button
                  type="button"
                  className="ds-btn"
                  onClick={() => {
                    setLimparOpcoes({
                      intelectuais: materiasComNotaCount > 0 || mesesPreenchidosCount === 0,
                      conduta: mesesPreenchidosCount > 0 || materiasComNotaCount === 0
                    });
                    setConfirmacaoLimpar(false);
                    setIsLimparModalOpen(true);
                  }}
                  style={{ fontSize: '12px', fontWeight: '700', borderColor: '#dc2626', color: '#b91c1c', background: 'rgba(220,38,38,0.07)' }}
                >
                  {ICONS.trash} Limpar Notas
                </button>
              </div>
            </div>

            {totalFaltamPreencher > 0 && (
              <div style={{
                marginTop: '14px',
                padding: '12px 14px',
                borderRadius: '12px',
                background: '#fffbeb',
                border: '1.5px solid #fcd34d',
                color: '#92400e',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
                fontSize: '12.5px'
              }}>
                <div>
                  <strong>⚠️ Notas incompletas ({totalFaltamPreencher} matéria{totalFaltamPreencher > 1 ? 's' : ''}):</strong>{' '}
                  Se você ainda não fez alguma <strong>VC1, VC2, VE1 ou VF</strong>, clique no botão{' '}
                  <strong>"⏳ Não fiz / Falta prova"</strong> dentro da matéria para incluí-la na Classificação Prévia com o triângulo de atenção.
                </div>
                {filtroStatus !== 'falta' && (
                  <button
                    type="button"
                    className="ds-btn"
                    onClick={() => setFiltroStatus('falta')}
                    style={{ background: '#ffffff', borderColor: '#f59e0b', color: '#92400e', fontWeight: '700', fontSize: '12px' }}
                  >
                    Ver {totalFaltamPreencher} pendente{totalFaltamPreencher > 1 ? 's' : ''}
                  </button>
                )}
              </div>
            )}

            <div className={modoGrade ? 'list' : 'list rows'} style={{ marginTop: '16px' }}>
              {materiasFiltradas.map(m => {
                const n = notas[m.id] || {};
                const ap = calcularAproveitamento(m, n);
                const meta = calcularMetaReversa(m, n);
                const faltantes = listarProvasFaltantesMateria(m, n);
                const temFaltaJustificada = faltantes.length > 0 && Boolean(n.faltaJustificada);
                const isEF = Boolean(m.isEF || m.id === 'c2_ed_fisica_2');
                const isPratica = m.tipo === 'PRATICA_1VC';
                const temVc2 = (m.tipo === '2VC' || isEF) && !isPratica;
                const temVe1 = m.tipo === 'VC_VE';
                const mostrarVf = ap.isVf || parseNota(n.vf) !== null;

                const numCols = 1 + (temVc2 ? 1 : 0) + (temVe1 ? 1 : 0) + (mostrarVf ? 1 : 0) + 1;

                return (
                  <div key={m.id} className={`card ${ap.isVf ? 'fail' : (faltantes.length > 0 ? 'warn' : 'ok')}`}>
                    <div className="body">
                      <h4 className="title">{m.nome}</h4>
                      <div className="meta">
                        <span className="chip">{m.ch}h</span>
                        <span className="chip blue">
                          {isEF ? 'Ed. Física (2 VCs)' : (isPratica ? 'Prática (1 VC)' : (temVc2 ? '2 VCs' : 'VC + VE'))}
                        </span>
                        <span className={`chip ${ap.isVf ? 'warn' : ''}`} style={!ap.isVf && ap.mf !== null ? { background: 'var(--green-soft)', color: 'var(--green)', borderColor: 'var(--green-line)' } : {}}>
                          {ap.status === 'Aprovado por Isenção' ? '✓ Isento' : ap.status}
                        </span>
                        {faltantes.length > 0 && (
                          <span className="chip warn">
                            {temFaltaJustificada
                              ? `⚠️ Falta ${faltantes.join(', ')} (registrada)`
                              : `⚠️ Faltando ${faltantes.join(', ')}`}
                          </span>
                        )}
                      </div>

                      <div className="grades" style={{ '--n': numCols }}>
                        <label className="g">
                          <small>{isEF ? 'VC1 (1ºS)' : 'VC1'}</small>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="—"
                            value={n.vc1 ?? ''}
                            onChange={e => handleAtualizarNota(m.id, 'vc1', e.target.value)}
                          />
                        </label>

                        {temVc2 && (
                          <label className="g">
                            <small>{isEF ? 'VC2 (2ºS)' : 'VC2'}</small>
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="—"
                              value={n.vc2 ?? ''}
                              onChange={e => handleAtualizarNota(m.id, 'vc2', e.target.value)}
                            />
                          </label>
                        )}

                        {temVe1 && (
                          <label className="g">
                            <small>VE1</small>
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="—"
                              value={n.ve1 ?? ''}
                              onChange={e => handleAtualizarNota(m.id, 've1', e.target.value)}
                            />
                          </label>
                        )}

                        {mostrarVf && (
                          <label className="g vf">
                            <small>VF</small>
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="—"
                              value={n.vf ?? ''}
                              onChange={e => handleAtualizarNota(m.id, 'vf', e.target.value)}
                            />
                          </label>
                        )}

                        <div className="g mf">
                          <small>MÉDIA</small>
                          <b className="num">{ap.mf !== null ? formatMil(ap.mf) : '—'}</b>
                        </div>
                      </div>
                    </div>

                    <div className="foot" style={{ flexWrap: 'wrap', gap: '8px' }}>
                      <span className="l">
                        {ap.isVf ? ICONS.warn : ICONS.ok}
                        <span>
                          {meta
                            ? `${meta.label}: ${meta.valor > 10 ? '> 10,000' : formatMil(meta.valor)}`
                            : (ap.mf !== null ? `Média Parcial (MM): ${formatMil(ap.mm)}` : 'Aguardando notas')}
                        </span>
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {faltantes.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleAlternarFaltaProva(m)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '8px',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              border: temFaltaJustificada ? '1px solid #d97706' : '1.5px solid #f59e0b',
                              background: temFaltaJustificada ? '#fef3c7' : '#fffbeb',
                              color: '#92400e'
                            }}
                          >
                            {temFaltaJustificada
                              ? `⚠️ Falta ${faltantes.join(', ')} (Desmarcar)`
                              : `⏳ Não fiz / Falta ${faltantes.join(', ')}`}
                          </button>
                        )}
                        <span className="pill fin num">
                          <i>MF</i> {ap.mf !== null ? formatMil(ap.mf) : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* MODAL CONDUTA ESCOLAR */}
      {isCondutaModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsCondutaModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '600px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{ICONS.edit} Conduta Escolar Mensal (P1) — 2º CFO</h3>
              <button className="link" onClick={() => setIsCondutaModalOpen(false)}>{ICONS.close}</button>
            </div>
            <div className="modal-body">
              <div style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'rgba(14, 53, 104, 0.05)',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
                color: '#1e293b',
                lineHeight: '1.45'
              }}>
                <strong>Regra de Apuração (Jan a Nov):</strong> Preencha suas notas de <strong>Janeiro a Novembro</strong>. O campo de <strong>Dezembro está bloqueado</strong> e a Média de Conduta (P1) corresponde exatamente à soma de Jan–Nov dividida por <strong>11</strong>.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
                {condutas.slice(0, 12).map((val, idx) => {
                  const isDezembro = idx === 11;
                  const mesLabel = MESES_CONDUTA[idx]?.abrev || `Mês ${idx + 1}`;
                  return (
                    <div key={idx}>
                      <label className="label" style={{ fontSize: '11px', color: isDezembro ? '#94a3b8' : undefined }}>
                        {isDezembro ? `${mesLabel} (Bloq.)` : mesLabel}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={isDezembro}
                        placeholder={isDezembro ? 'Bloqueado' : '—'}
                        value={isDezembro ? '' : val}
                        onChange={e => {
                          if (isDezembro) return;
                          const up = [...condutas];
                          up[idx] = e.target.value;
                          up[11] = '';
                          setCondutas(up);
                        }}
                        className="ds-input num"
                        style={{
                          textAlign: 'center',
                          fontWeight: '700',
                          ...(isDezembro ? { background: '#f1f5f9', color: '#94a3b8', cursor: 'not-allowed', opacity: 0.75 } : {})
                        }}
                      />
                    </div>
                  );
                })}
              </div>
              <div style={{ padding: '14px', background: 'var(--track)', borderRadius: '12px', textAlign: 'center' }}>
                <span className="label">MÉDIA DE CONDUTA (P1):</span>
                <div className="big num" style={{ fontSize: '32px', color: 'var(--blue)' }}>{formatMil(mediaConduta)}</div>
                <small style={{ color: 'var(--muted)' }}>Soma (Jan–Nov) ÷ 11 · {mesesPreenchidosCount} de 11 meses preenchidos</small>
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="ds-btn primary"
                onClick={async () => {
                  const condutasLimpa = sanitizarCondutas(condutas);
                  setCondutas(condutasLimpa);
                  setIsCondutaModalOpen(false);
                  if (!isModoSimulacao) {
                    const resCond = await salvarDadosCadete(cadeteRe, {
                      ...montarResumoParaSync(notas, condutasLimpa, notaAdminInput),
                      condutas: condutasLimpa
                    });
                    const okNuvem = verificarResultadoSync(resCond);
                    showFeedback(
                      okNuvem
                        ? '✓ Notas de conduta (Jan–Nov) salvas na nuvem!'
                        : '⚠️ Conduta salva só neste aparelho (falha no Supabase).',
                      okNuvem ? 'success' : 'error'
                    );
                    return;
                  }
                  showFeedback('✓ Notas de conduta (Jan–Nov) salvas (simulação)!');
                }}
              >
                {ICONS.check} Salvar Conduta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAF / EDUCAÇÃO FÍSICA */}
      {isTafModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsTafModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '540px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{ICONS.user} Calculadora de Educação Física II</h3>
              <button className="link" onClick={() => setIsTafModalOpen(false)}>{ICONS.close}</button>
            </div>
            <div className="modal-body">
              <div style={{ fontSize: '12px', color: 'var(--ink)', background: 'var(--blue-soft)', padding: '10px 12px', borderRadius: '10px' }}>
                Cada semestre é calculado por <code>(2×VC + 1×VE) ÷ 3</code>. A Média Final de EF é <code>(VC1 + VC2) ÷ 2</code>.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ border: '1px solid var(--line)', padding: '12px', borderRadius: '12px' }}>
                  <strong style={{ fontSize: '13px', color: 'var(--blue)' }}>1º Semestre (VC1)</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '8px' }}>
                    <input className="ds-input num" placeholder="VC1" value={tafValues.sem1_vc} onChange={e => {
                      const v = e.target.value;
                      const vc = parseNota(v);
                      const ve = parseNota(tafValues.sem1_ve);
                      setTafValues(p => ({ ...p, sem1_vc: v, taf1: vc !== null && ve !== null ? ((2 * vc + ve) / 3).toFixed(3) : (vc !== null ? String(vc) : p.taf1) }));
                    }} />
                    <input className="ds-input num" placeholder="VE1" value={tafValues.sem1_ve} onChange={e => {
                      const v = e.target.value;
                      const vc = parseNota(tafValues.sem1_vc);
                      const ve = parseNota(v);
                      setTafValues(p => ({ ...p, sem1_ve: v, taf1: vc !== null && ve !== null ? ((2 * vc + ve) / 3).toFixed(3) : p.taf1 }));
                    }} />
                  </div>
                  <input className="ds-input num" placeholder="Nota VC1 Final" value={tafValues.taf1} onChange={e => setTafValues(p => ({ ...p, taf1: e.target.value }))} style={{ marginTop: '8px', fontWeight: '700', textAlign: 'center' }} />
                </div>
                <div style={{ border: '1px solid var(--line)', padding: '12px', borderRadius: '12px' }}>
                  <strong style={{ fontSize: '13px', color: 'var(--blue)' }}>2º Semestre (VC2)</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '8px' }}>
                    <input className="ds-input num" placeholder="VC2" value={tafValues.sem2_vc} onChange={e => {
                      const v = e.target.value;
                      const vc = parseNota(v);
                      const ve = parseNota(tafValues.sem2_ve);
                      setTafValues(p => ({ ...p, sem2_vc: v, taf2: vc !== null && ve !== null ? ((2 * vc + ve) / 3).toFixed(3) : (vc !== null ? String(vc) : p.taf2) }));
                    }} />
                    <input className="ds-input num" placeholder="VE2" value={tafValues.sem2_ve} onChange={e => {
                      const v = e.target.value;
                      const vc = parseNota(tafValues.sem2_vc);
                      const ve = parseNota(v);
                      setTafValues(p => ({ ...p, sem2_ve: v, taf2: vc !== null && ve !== null ? ((2 * vc + ve) / 3).toFixed(3) : p.taf2 }));
                    }} />
                  </div>
                  <input className="ds-input num" placeholder="Nota VC2 Final" value={tafValues.taf2} onChange={e => setTafValues(p => ({ ...p, taf2: e.target.value }))} style={{ marginTop: '8px', fontWeight: '700', textAlign: 'center' }} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="ds-btn" onClick={() => setIsTafModalOpen(false)}>Cancelar</button>
              <button className="ds-btn primary" onClick={handleAplicarTaf}>{ICONS.check} Aplicar no Boletim</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPORTAR DO SGE (29/29 ASP 28) */}
      {isSgeModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsSgeModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '860px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>📥 Importar Notas do SGE — 2º CFO (Asp 28)</h3>
                <small style={{ color: 'var(--muted)' }}>Não precisa selecionar linha por linha: copie a tela inteira do SGE e cole aqui</small>
              </div>
              <button className="link" onClick={() => setIsSgeModalOpen(false)}>{ICONS.close}</button>
            </div>

            {sgeEtapa === 'colar' ? (
              <>
                <div className="modal-body" style={{ padding: '16px 18px', gap: '12px' }}>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                    <button
                      type="button"
                      className="ds-btn success"
                      onClick={async () => {
                        try {
                          const txt = await navigator.clipboard.readText();
                          if (txt && txt.trim()) {
                            setSgeTexto(txt);
                            showFeedback('✓ Texto do SGE colado! Agora clique em "Analisar Notas do SGE".');
                          } else {
                            showFeedback('Área de transferência vazia. No SGE copie suas notas primeiro.', 'error');
                          }
                        } catch {
                          showFeedback('Toque dentro da caixa branca abaixo e escolha Colar (ou aperte Ctrl+V).', 'error');
                        }
                      }}
                      style={{ flex: 1, minWidth: '210px', justifyContent: 'center', fontSize: '13px', fontWeight: '800', padding: '10px 14px' }}
                    >
                      📋 Colar do Copiado (Ctrl+V)
                    </button>
                    {sgeTexto.trim() && (
                      <button
                        type="button"
                        className="ds-btn"
                        onClick={() => setSgeTexto('')}
                        style={{ fontSize: '12px', padding: '9px 12px' }}
                      >
                        Limpar caixa
                      </button>
                    )}
                  </div>

                  <textarea
                    rows={7}
                    className="ds-input"
                    placeholder="Toque aqui dentro e cole tudo que você copiou do SGE (ou aperte Ctrl + V)..."
                    value={sgeTexto}
                    onChange={e => setSgeTexto(e.target.value)}
                    style={{
                      width: '100%',
                      minHeight: '145px',
                      fontFamily: 'monospace',
                      fontSize: '14px',
                      lineHeight: '1.45',
                      padding: '12px',
                      flexShrink: 0,
                      borderWidth: '1.5px',
                      borderColor: sgeTexto.trim() ? '#059669' : '#94a3b8'
                    }}
                  />

                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: 'linear-gradient(135deg, #eff6ff 0%, #ecfdf5 100%)',
                    border: '1px solid #93c5fd',
                    color: '#0f172a',
                    fontSize: '12.5px',
                    lineHeight: '1.5'
                  }}>
                    <div style={{ fontWeight: '800', fontSize: '13px', color: '#0e3568', marginBottom: '6px' }}>
                      Como copiar do SGE (PC ou Celular):
                    </div>
                    <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <li>
                        Abra o <strong>SGE → Notas</strong>.
                      </li>
                      <li>
                        <strong>No PC:</strong> segure <kbd style={{ padding: '1px 5px', background: '#fff', border: '1px solid #94a3b8', borderRadius: '4px', fontWeight: '800' }}>Ctrl</kbd>+<kbd style={{ padding: '1px 5px', background: '#fff', border: '1px solid #94a3b8', borderRadius: '4px', fontWeight: '800' }}>A</kbd>, depois <kbd style={{ padding: '1px 5px', background: '#fff', border: '1px solid #94a3b8', borderRadius: '4px', fontWeight: '800' }}>Ctrl</kbd>+<kbd style={{ padding: '1px 5px', background: '#fff', border: '1px solid #94a3b8', borderRadius: '4px', fontWeight: '800' }}>C</kbd> e cole na caixa acima.
                      </li>
                      <li>
                        <strong>📱 Pelo celular:</strong> segure o dedo em uma palavra <strong>fora da tabela</strong> (ex.: em <em>Polícia Militar</em>) → toque em <strong>Selecionar tudo</strong> (às vezes em <strong>⋮</strong>) → <strong>Copiar</strong> → volte e toque em <strong>Colar do Copiado</strong> ou segure na caixa acima e toque em <strong>Colar</strong>.
                      </li>
                    </ol>
                  </div>
                </div>
                <div className="modal-footer">
                  <button className="ds-btn" onClick={() => setIsSgeModalOpen(false)}>Cancelar</button>
                  <button className="ds-btn primary" onClick={handleAnalisarSge}>Analisar Notas do SGE →</button>
                </div>
              </>
            ) : (
              <>
                <div className="modal-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button className="f" aria-pressed={sgeFiltroStatus === 'todas'} onClick={() => setSgeFiltroStatus('todas')}>
                        Grade Completa (29)
                      </button>
                      <button className="f" aria-pressed={sgeFiltroStatus === 'lidas'} onClick={() => setSgeFiltroStatus('lidas')}>
                        ✓ Lidas do SGE ({sgeResultado?.estatisticas.totalLidas || 0})
                      </button>
                      {(sgeResultado?.estatisticas.totalAusentes || 0) > 0 && (
                        <button className="f warn" aria-pressed={sgeFiltroStatus === 'ausentes'} onClick={() => setSgeFiltroStatus('ausentes')}>
                          ⚠️ Ausentes ({sgeResultado.estatisticas.totalAusentes})
                        </button>
                      )}
                    </div>
                    <input
                      className="ds-input"
                      placeholder="Filtrar disciplina..."
                      value={sgeBusca}
                      onChange={e => setSgeBusca(e.target.value)}
                      style={{ maxWidth: '220px' }}
                    />
                  </div>

                  <div style={{ maxHeight: '420px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
                    <table className="sge-table" style={{ width: '100%' }}>
                      <thead>
                        <tr>
                          <th>Disciplina</th>
                          <th>VC1</th>
                          <th>VC2</th>
                          <th>VE1</th>
                          <th>VF</th>
                          <th>MF Prévia</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sgeResultado?.materiasGrade
                          .filter(m => {
                            if (sgeFiltroStatus === 'lidas' && !m.veioNoSge) return false;
                            if (sgeFiltroStatus === 'ausentes' && m.veioNoSge) return false;
                            if (sgeBusca.trim() && !m.nome.toLowerCase().includes(sgeBusca.toLowerCase())) return false;
                            return true;
                          })
                          .map(m => {
                            const ed = sgeEdicoes[m.id] || {};
                            const ap = calcularAproveitamento(m, ed);
                            const isEF = m.id === 'c2_ed_fisica_2';
                            const isPratica = m.tipo === 'PRATICA_1VC';
                            const temVc2 = (m.tipo === '2VC' || isEF) && !isPratica;
                            const temVe1 = m.tipo === 'VC_VE';
                            return (
                              <tr key={m.id}>
                                <td>
                                  <div style={{ fontWeight: '700', fontSize: '12.5px' }}>{m.nome}</div>
                                  <span className={`sge-badge ${m.veioNoSge ? 'lida' : 'ausente'}`}>
                                    {m.veioNoSge ? `✓ Lida (Cód. ${m.codSge})` : '⚠️ Ausente no SGE'}
                                  </span>
                                </td>
                                <td><input className="sge-input" value={ed.vc1 || ''} onChange={e => setSgeEdicoes(p => ({ ...p, [m.id]: { ...p[m.id], vc1: e.target.value, modificado: true } }))} /></td>
                                <td>{temVc2 ? <input className="sge-input" value={ed.vc2 || ''} onChange={e => setSgeEdicoes(p => ({ ...p, [m.id]: { ...p[m.id], vc2: e.target.value, modificado: true } }))} /> : '—'}</td>
                                <td>{temVe1 ? <input className="sge-input" value={ed.ve1 || ''} onChange={e => setSgeEdicoes(p => ({ ...p, [m.id]: { ...p[m.id], ve1: e.target.value, modificado: true } }))} /> : '—'}</td>
                                <td><input className="sge-input" value={ed.vf || ''} onChange={e => setSgeEdicoes(p => ({ ...p, [m.id]: { ...p[m.id], vf: e.target.value, modificado: true } }))} /></td>
                                <td className="num" style={{ fontWeight: '700', color: 'var(--blue)' }}>{ap.mf !== null ? formatMil(ap.mf) : '—'}</td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
                  <button className="ds-btn" onClick={() => setSgeEtapa('colar')}>← Colar Novamente</button>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="ds-btn" onClick={() => setIsSgeModalOpen(false)}>Cancelar</button>
                    <button className="ds-btn success" onClick={handleRatificarSge}>✓ Ratificar e Salvar no Boletim</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL BACKUP */}
      {isBackupModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsBackupModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '580px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{ICONS.database} Backup & Restauração (.JSON)</h3>
              <button className="link" onClick={() => setIsBackupModalOpen(false)}>{ICONS.close}</button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ border: '1px solid var(--line)', borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <strong>💾 Exportar Cópia</strong>
                <small style={{ color: 'var(--muted)' }}>Salve suas notas do 2º CFO e conduta em um arquivo seguro.</small>
                <button className="ds-btn primary" onClick={handleExportarBackup} style={{ marginTop: 'auto' }}>Baixar Backup (.JSON)</button>
              </div>
              <div style={{ border: '1px solid var(--line)', borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <strong>📂 Restaurar Cópia</strong>
                {!backupUploadData ? (
                  <label className="ds-btn" style={{ marginTop: 'auto', cursor: 'pointer', textAlign: 'center' }}>
                    Carregar .JSON
                    <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleCarregarBackup} />
                  </label>
                ) : (
                  <>
                    <small>{backupUploadData.nomeArquivo} ({backupUploadData.qtdNotas} matérias)</small>
                    <button className="ds-btn success" onClick={handleRestaurarBackup}>Confirmar Restauração</button>
                  </>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button className="ds-btn" onClick={() => setIsBackupModalOpen(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PDF COMPROBATÓRIO */}
      {isPdfModalOpen && (
        <div className="modal-backdrop" onClick={() => !pdfLoading && setIsPdfModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '560px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{ICONS.file} Documento Comprobatório de Notas (PDF)</h3>
              <button className="link" onClick={() => setIsPdfModalOpen(false)}>{ICONS.close}</button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
                Gere o documento oficial da Turma Aspirantes 2028 com todas as 29 disciplinas, Conduta (P1), fórmulas e o quadro comparativo entre a sua nota calculada e a nota da Administração.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                  <input type="checkbox" checked={pdfOpcoes.incluirAuditoria} onChange={e => setPdfOpcoes(p => ({ ...p, incluirAuditoria: e.target.checked }))} />
                  <span>Incluir Quadro de Auditoria (Calculado × Administração)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                  <input type="checkbox" checked={pdfOpcoes.incluirConduta} onChange={e => setPdfOpcoes(p => ({ ...p, incluirConduta: e.target.checked }))} />
                  <span>Incluir tabela de Conduta Escolar (Jan–Nov · ÷ 11)</span>
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <button className="ds-btn" onClick={() => setIsPdfModalOpen(false)} disabled={pdfLoading}>Fechar</button>
              <button className="ds-btn" onClick={() => handleGerarPdf('print')} disabled={pdfLoading}>🖨️ Imprimir</button>
              <button className="ds-btn primary" onClick={() => handleGerarPdf('download')} disabled={pdfLoading}>
                {pdfLoading ? 'Gerando...' : '📥 Baixar PDF Comprobatório'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL LIMPAR NOTAS COM CONFIRMAÇÃO */}
      {isLimparModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsLimparModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header" style={{ background: 'linear-gradient(135deg, #7f1d1d, #b91c1c)', color: '#fff', borderBottom: 'none' }}>
              <div>
                <h3 style={{ margin: 0, color: '#fff' }}>Limpar Notas do Boletim</h3>
                <small style={{ color: 'rgba(255,255,255,0.88)' }}>Escolha os grupos de notas que deseja apagar</small>
              </div>
              <button className="link" style={{ color: '#fff' }} onClick={() => setIsLimparModalOpen(false)}>{ICONS.close}</button>
            </div>

            <div className="modal-body">
              <label style={{ display: 'flex', gap: '10px', padding: '12px', borderRadius: '12px', border: `1.5px solid ${limparOpcoes.intelectuais ? '#dc2626' : 'var(--line)'}`, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={limparOpcoes.intelectuais}
                  onChange={e => { setLimparOpcoes(p => ({ ...p, intelectuais: e.target.checked })); setConfirmacaoLimpar(false); }}
                  style={{ accentColor: '#dc2626' }}
                />
                <div>
                  <strong>Notas Intelectuais (29 Disciplinas e TAF)</strong>
                  <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{materiasComNotaCount} de 29 preenchidas</div>
                </div>
              </label>

              <label style={{ display: 'flex', gap: '10px', padding: '12px', borderRadius: '12px', border: `1.5px solid ${limparOpcoes.conduta ? '#dc2626' : 'var(--line)'}`, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={limparOpcoes.conduta}
                  onChange={e => { setLimparOpcoes(p => ({ ...p, conduta: e.target.checked })); setConfirmacaoLimpar(false); }}
                  style={{ accentColor: '#dc2626' }}
                />
                <div>
                  <strong>Notas de Conduta Escolar (P1)</strong>
                  <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{mesesPreenchidosCount} de 11 meses (Jan–Nov) preenchidos</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', borderRadius: '10px', background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.25)', cursor: 'pointer', fontSize: '12.5px', fontWeight: '700', color: '#991b1b' }}>
                <input
                  type="checkbox"
                  checked={confirmacaoLimpar}
                  onChange={e => setConfirmacaoLimpar(e.target.checked)}
                  style={{ accentColor: '#dc2626' }}
                />
                <span>Confirmo que desejo apagar permanentemente as notas selecionadas.</span>
              </label>
            </div>

            <div className="modal-footer">
              <button className="ds-btn" onClick={() => setIsLimparModalOpen(false)}>Cancelar</button>
              <button
                className="ds-btn danger"
                disabled={(!limparOpcoes.intelectuais && !limparOpcoes.conduta) || !confirmacaoLimpar}
                onClick={handleConfirmarLimparNotas}
                style={{ opacity: ((!limparOpcoes.intelectuais && !limparOpcoes.conduta) || !confirmacaoLimpar) ? 0.5 : 1 }}
              >
                {ICONS.trash} Confirmar e Apagar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CLASSIFICAÇÃO PRÉVIA (RESTRITA A QUEM COMPLETOU TUDO) */}
      {isClassificacaoModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsClassificacaoModalOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '760px', width: '95vw' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header" style={{ background: 'linear-gradient(135deg, #0b2447, #0e3568)', color: '#fff', borderBottom: 'none', padding: '16px 20px' }}>
              <div>
                <h3 style={{ margin: 0, color: '#fff', fontSize: '15.5px' }}>🏆 Classificação Prévia · 2º CFO</h3>
                <small style={{ color: 'rgba(255,255,255,0.82)', fontSize: '11.5px' }}>
                  Somente cadetes que completaram 29/29 matérias + 11 meses de Conduta
                </small>
              </div>
              <button className="link" style={{ color: '#fff' }} onClick={() => setIsClassificacaoModalOpen(false)}>{ICONS.close}</button>
            </div>

            <div className="modal-body" style={{ maxHeight: '76vh', overflowY: 'auto', padding: '16px 18px', gap: '12px' }}>
              {!cadetePreencheuTudo ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '8px 0' }}>
                  <div style={{
                    padding: '16px',
                    borderRadius: '14px',
                    background: '#fffbeb',
                    border: '1.5px solid #fcd34d',
                    color: '#92400e',
                    fontSize: '13.5px',
                    lineHeight: '1.5'
                  }}>
                    <strong>🔒 Acesso bloqueado no momento</strong>
                    <div style={{ marginTop: '6px' }}>
                      Somente quem já preencheu <strong>todas as 29 matérias</strong> e <strong>todos os 11 meses de Conduta (Jan–Nov)</strong> pode visualizar a Classificação Prévia e entrar no ranking.
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                    <div style={{
                      padding: '12px 14px',
                      borderRadius: '12px',
                      border: `1.5px solid ${totalFaltamPreencher === 0 ? '#86efac' : '#fca5a5'}`,
                      background: totalFaltamPreencher === 0 ? '#ecfdf5' : '#fef2f2'
                    }}>
                      <div style={{ fontSize: '11.5px', fontWeight: '700', color: totalFaltamPreencher === 0 ? '#047857' : '#b91c1c' }}>
                        {totalFaltamPreencher === 0 ? '✓ MATÉRIAS COMPLETAS' : '⏳ FALTAM MATÉRIAS'}
                      </div>
                      <div className="num" style={{ fontSize: '20px', fontWeight: '800', marginTop: '4px' }}>
                        {29 - totalFaltamPreencher} / 29 preenchidas
                      </div>
                    </div>

                    <div style={{
                      padding: '12px 14px',
                      borderRadius: '12px',
                      border: `1.5px solid ${mesesPreenchidosCount >= 11 ? '#86efac' : '#fca5a5'}`,
                      background: mesesPreenchidosCount >= 11 ? '#ecfdf5' : '#fef2f2'
                    }}>
                      <div style={{ fontSize: '11.5px', fontWeight: '700', color: mesesPreenchidosCount >= 11 ? '#047857' : '#b91c1c' }}>
                        {mesesPreenchidosCount >= 11 ? '✓ CONDUTA COMPLETA' : '⏳ FALTA CONDUTA (JAN–NOV)'}
                      </div>
                      <div className="num" style={{ fontSize: '20px', fontWeight: '800', marginTop: '4px' }}>
                        {mesesPreenchidosCount} / 11 meses
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '4px' }}>
                    {totalFaltamPreencher > 0 && (
                      <button
                        type="button"
                        className="ds-btn success"
                        onClick={() => {
                          setIsClassificacaoModalOpen(false);
                          setSgeEtapa('colar');
                          setSgeTexto('');
                          setSgeResultado(null);
                          setIsSgeModalOpen(true);
                        }}
                      >
                        📥 Importar do SGE
                      </button>
                    )}
                    {mesesPreenchidosCount < 11 && (
                      <button
                        type="button"
                        className="ds-btn primary"
                        onClick={() => {
                          setIsClassificacaoModalOpen(false);
                          setIsCondutaModalOpen(true);
                        }}
                      >
                        {ICONS.edit} Lançar Conduta (P1)
                      </button>
                    )}
                  </div>
                </div>
              ) : classificacaoLoading ? (
                <div style={{ padding: '36px', textAlign: 'center', color: 'var(--muted)', fontSize: '13.5px' }}>
                  Carregando Classificação Prévia dos cadetes completos...
                </div>
              ) : (
                (() => {
                  const meuItem = classificacaoData.lista.find(c => c.re === cadeteRe);
                  const filtrados = classificacaoData.lista.filter(c => {
                    if (!buscaClassificacao.trim()) return true;
                    const q = buscaClassificacao.toLowerCase();
                    return (
                      String(c.nome || '').toLowerCase().includes(q) ||
                      String(c.qra || '').toLowerCase().includes(q) ||
                      String(c.re || '').toLowerCase().includes(q)
                    );
                  });

                  return (
                    <>
                      {meuItem && (
                        <div style={{
                          padding: '12px 16px',
                          borderRadius: '14px',
                          background: 'linear-gradient(135deg, #eff6ff, #eef2ff)',
                          border: '1.5px solid #93c5fd',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '12px',
                          flexWrap: 'wrap'
                        }}>
                          <div>
                            <div style={{ fontSize: '11px', fontWeight: '800', color: '#1d4ed8', textTransform: 'uppercase' }}>
                              Sua Posição na Classificação Prévia
                            </div>
                            <div style={{ fontSize: '18px', fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>
                              <span className="num" style={{ color: '#1d4ed8' }}>{meuItem.posPrevia}º lugar</span>{' '}
                              <span style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                                de {classificacaoData.totalCompletos} cadete{classificacaoData.totalCompletos === 1 ? '' : 's'} completo{classificacaoData.totalCompletos === 1 ? '' : 's'}
                              </span>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                            <div style={{ textAlign: 'center' }}>
                              <div style={{ fontSize: '10px', fontWeight: '700', color: '#1d4ed8' }}>MÉDIA 2º CFO</div>
                              <div className="num" style={{ fontSize: '20px', fontWeight: '900', color: '#1d4ed8' }}>{formatMil(meuItem.media2Cfo)}</div>
                            </div>
                          </div>
                        </div>
                      )}

                      {!auditoria.temNotaAdmin && (
                        <div style={{
                          padding: '10px 14px',
                          borderRadius: '12px',
                          background: '#fffbeb',
                          border: '1px solid #fcd34d',
                          color: '#92400e',
                          fontSize: '12px',
                          lineHeight: '1.45'
                        }}>
                          💡 <strong>Você já está no ranking!</strong> Lembre-se de preencher também a <strong>Nota Divulgada pela avaliação</strong> no card da página inicial para conferir se sua média oficial está correta.
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <input
                          type="text"
                          className="ds-input"
                          placeholder="Buscar por RE, QRA ou Nome..."
                          value={buscaClassificacao}
                          onChange={e => setBuscaClassificacao(e.target.value)}
                          style={{ flex: 1, minWidth: '180px' }}
                        />
                        {meuItem && (
                          <button
                            type="button"
                            className="ds-btn primary"
                            onClick={() => {
                              setBuscaClassificacao('');
                              setTimeout(() => minhaPosicaoRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
                            }}
                            style={{ fontSize: '12px', fontWeight: '700' }}
                          >
                            📍 Localizar Minha Posição
                          </button>
                        )}
                      </div>

                      <div style={{ overflowX: 'auto', maxHeight: '42vh', border: '1px solid var(--line)', borderRadius: '12px' }}>
                        {filtrados.length === 0 ? (
                          <div style={{ padding: '28px', textAlign: 'center', color: 'var(--muted)', fontSize: '13px' }}>
                            Nenhum cadete encontrado com esse filtro.
                          </div>
                        ) : (
                          <table className="rank-table">
                            <thead>
                              <tr>
                                <th style={{ width: '58px', textAlign: 'center' }}>Pos.</th>
                                <th style={{ width: '104px' }}>RE</th>
                                <th>QRA</th>
                                <th>Nome Completo</th>
                                <th style={{ textAlign: 'right', width: '120px' }}>Média 2º CFO</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filtrados.map(c => {
                                const isEu = c.re === cadeteRe;
                                const posBadgeStyle =
                                  c.posPrevia === 1
                                    ? { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' }
                                    : c.posPrevia === 2
                                      ? { background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }
                                      : c.posPrevia === 3
                                        ? { background: '#ffedd5', color: '#9a3412', border: '1px solid #fdba74' }
                                        : null;
                                return (
                                  <tr
                                    key={c.re}
                                    ref={isEu ? minhaPosicaoRowRef : undefined}
                                    style={isEu ? { background: '#eff6ff' } : undefined}
                                  >
                                    <td className="num" style={{ textAlign: 'center', fontWeight: '800' }}>
                                      {posBadgeStyle ? (
                                        <span style={{
                                          display: 'inline-block',
                                          minWidth: '30px',
                                          padding: '2px 7px',
                                          borderRadius: '999px',
                                          fontSize: '12px',
                                          fontWeight: '800',
                                          ...posBadgeStyle
                                        }}>
                                          {c.posPrevia}º
                                        </span>
                                      ) : (
                                        <span style={{ color: 'var(--blue)' }}>{c.posPrevia}º</span>
                                      )}
                                    </td>
                                    <td className="num" style={{ fontWeight: '600', color: '#475569', whiteSpace: 'nowrap' }}>{c.re}</td>
                                    <td style={{ fontWeight: '700', color: '#0f172a' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                        <span style={{ color: 'var(--blue)' }}>{c.qra || '—'}</span>
                                        {isEu && <span className="chip ok" style={{ fontSize: '10px' }}>Você</span>}
                                      </div>
                                      {Array.isArray(c.provasPendentes) && c.provasPendentes.length > 0 && (
                                        <div style={{ marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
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
                                    <td style={{ fontWeight: isEu ? '700' : '600', color: '#1e293b', textTransform: 'uppercase', fontSize: '12.5px' }}>
                                      {c.nome}
                                    </td>
                                    <td className="num" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                      <span style={{
                                        display: 'inline-block',
                                        padding: '3px 9px',
                                        borderRadius: '8px',
                                        background: isEu ? '#dbeafe' : '#f1f5f9',
                                        color: isEu ? '#1e40af' : '#0f172a',
                                        fontWeight: '800',
                                        fontSize: '13.5px'
                                      }}>
                                        {formatMil(c.media2Cfo)}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </>
                  );
                })()
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="ds-btn" onClick={() => setIsClassificacaoModalOpen(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      <footer style={{
        textAlign: 'center',
        padding: '18px 12px 6px',
        fontSize: '12px',
        color: 'var(--muted)'
      }}>
        Desenvolvido por <strong style={{ color: 'var(--ink)' }}>Bilard - Asp 28</strong> · Conferência de Notas 2º CFO (APMBB)
      </footer>
    </div>
  );
}
