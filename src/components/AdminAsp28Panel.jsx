import React, { useEffect, useMemo, useState } from 'react';
import { formatarRe, normalizarReDigits } from '../data/asp28Roster';
import {
  importarListaTurmaAdmin,
  listarConferenciasAdmin,
  listarRankingProvisorioAdmin,
  obterRosterLocal
} from '../services/asp28Service';
import { isSupabaseAtivo } from '../services/supabaseClient';

function formatMil(v) {
  if (v === null || v === undefined || isNaN(v)) return '—';
  return Number(v).toFixed(3).replace('.', ',');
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
  const [abaAdmin, setAbaAdmin] = useState('ranking'); // 'ranking' | 'faltam' | 'divergencias' | 'base'
  const [rankingData, setRankingData] = useState({
    ranking: [],
    pendentes: [],
    todos: [],
    resumo: { totalTurma: 198, completos: 0, parciais: 0, naoIniciaram: 198, comAlgumLancamento: 0, faltamCompletar: 198 }
  });
  const [filtroRanking, setFiltroRanking] = useState('todos'); // 'todos' | 'completos'
  const [filtroFaltam, setFiltroFaltam] = useState('todos'); // 'todos' | 'nao_iniciou' | 'parcial'
  const [buscaRanking, setBuscaRanking] = useState('');
  const [buscaFaltam, setBuscaFaltam] = useState('');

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

  const rankingFiltrado = useMemo(() => {
    let base = rankingData.ranking || [];
    if (filtroRanking === 'completos') {
      base = base.filter(c => c.situacaoPreenchimento === 'completo');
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
    if (filtroFaltam === 'nao_iniciou') {
      base = base.filter(c => c.situacaoPreenchimento === 'pendente');
    } else if (filtroFaltam === 'parcial') {
      base = base.filter(c => c.situacaoPreenchimento === 'parcial');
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

  const handleCopiarListaFaltamWhatsApp = async () => {
    const lista = pendentesFiltrados;
    if (lista.length === 0) {
      setStatusMsg({ tipo: 'success', msg: 'Todos os cadetes filtrados já completaram o preenchimento!' });
      return;
    }
    const linhas = lista.map((c, i) => {
      const statusTxt = c.situacaoPreenchimento === 'parcial'
        ? `Parcial (${c.materiasPreenchidas}/29 mat · ${c.mesesConduta}/11m P1)`
        : 'Não iniciou';
      return `${i + 1}. ${c.qra || c.nome} (${c.re}) — ${statusTxt}`;
    });
    const textoFinal = `*PENDENTES DE PREENCHIMENTO — ASPIRANTES 2028 (${lista.length} cadetes):*\n\n${linhas.join('\n')}`;
    try {
      await navigator.clipboard.writeText(textoFinal);
      setStatusMsg({ tipo: 'success', msg: `✓ Lista com ${lista.length} cadetes pendentes copiada! Basta colar no WhatsApp da turma.` });
    } catch {
      setStatusMsg({ tipo: 'error', msg: 'Não foi possível copiar automaticamente. Verifique permissão da área de transferência.' });
    }
  };

  const handleExportarRankingExcel = async () => {
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const wsRank = workbook.addWorksheet('Ranking Provisório 2º CFO');
      wsRank.addRow([
        'Pos. Provisória', 'RE', 'QRA', 'Nome Completo', 'Matérias (de 29)', 'Conduta (de 11m)',
        'Média Intelectual (P2)', 'Conduta (P1)', 'Média Final 2º CFO', 'Nota Admin 2º CFO', 'Diferença', 'Situação'
      ]);
      rankingFiltrado.forEach(c => {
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
          c.notaAdmin !== null ? formatMil(c.notaAdmin) : '—',
          c.diferenca !== null ? formatMil(c.diferenca) : '—',
          c.situacaoPreenchimento === 'completo' ? 'Completo' : 'Parcial'
        ]);
      });

      const wsPend = workbook.addWorksheet('Quem Falta Preencher');
      wsPend.addRow(['RE', 'QRA', 'Nome Completo', 'Matérias Preenchidas', 'Meses Conduta', 'Status']);
      (rankingData.pendentes || []).forEach(c => {
        wsPend.addRow([
          c.re,
          c.qra || '—',
          c.nome,
          c.materiasPreenchidas,
          c.mesesConduta,
          c.situacaoPreenchimento === 'parcial' ? 'Parcial' : 'Não iniciou'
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

      {/* KPIs DE PREENCHIMENTO DA TURMA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
        <div className="panel" style={{ padding: '14px 16px' }}>
          <div className="label">Total Asp 28</div>
          <div className="num" style={{ fontSize: '28px', fontWeight: '800', color: 'var(--ink)' }}>{resumo.totalTurma}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11.5px' }}>Cadetes na lista oficial</small>
        </div>
        <div className="panel" style={{ padding: '14px 16px', borderColor: '#bbf7d0' }}>
          <div className="label" style={{ color: '#047857' }}>Completos</div>
          <div className="num" style={{ fontSize: '28px', fontWeight: '800', color: '#047857' }}>{resumo.completos}</div>
          <small style={{ color: '#059669', fontSize: '11.5px' }}>29/29 matérias + 11m P1 (Jan–Nov)</small>
        </div>
        <div className="panel" style={{ padding: '14px 16px', borderColor: '#bfdbfe' }}>
          <div className="label" style={{ color: '#1d4ed8' }}>Com Lançamentos</div>
          <div className="num" style={{ fontSize: '28px', fontWeight: '800', color: '#1d4ed8' }}>{resumo.comAlgumLancamento}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11.5px' }}>{resumo.parciais} parciais em andamento</small>
        </div>
        <div className="panel" style={{ padding: '14px 16px', borderColor: '#fde68a' }}>
          <div className="label" style={{ color: '#b45309' }}>Faltam Completar</div>
          <div className="num" style={{ fontSize: '28px', fontWeight: '800', color: '#b45309' }}>{resumo.faltamCompletar}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11.5px' }}>{resumo.naoIniciaram} ainda não iniciaram</small>
        </div>
        <div className="panel" style={{ padding: '14px 16px', borderColor: totalDivergencias > 0 ? '#fecaca' : 'var(--line)' }}>
          <div className="label" style={{ color: totalDivergencias > 0 ? '#dc2626' : 'var(--muted)' }}>Divergências</div>
          <div className="num" style={{ fontSize: '28px', fontWeight: '800', color: totalDivergencias > 0 ? '#dc2626' : 'var(--ink)' }}>{totalDivergencias}</div>
          <small style={{ color: 'var(--muted)', fontSize: '11.5px' }}>Apontadas contra a Admin</small>
        </div>
      </div>

      {/* NAVEGAÇÃO DE ABAS DO ADMIN */}
      <div className="tabs">
        <button className="tab" aria-selected={abaAdmin === 'ranking'} onClick={() => setAbaAdmin('ranking')}>
          🏆 Ranking Provisório ({rankingData.ranking.length})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'faltam'} onClick={() => setAbaAdmin('faltam')}>
          ⏳ Quem Falta ({resumo.faltamCompletar})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'divergencias'} onClick={() => setAbaAdmin('divergencias')}>
          🚨 Conferências & Divergências ({conferencias.length})
        </button>
        <button className="tab" aria-selected={abaAdmin === 'base'} onClick={() => setAbaAdmin('base')}>
          📋 Lista Base ({roster.length})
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
                Nenhum cadete lançou notas ainda{filtroRanking === 'completos' ? ' com preenchimento completo (29/29 + 11m P1)' : ''}.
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
                    <th>Admin / Dif.</th>
                  </tr>
                </thead>
                <tbody>
                  {rankingFiltrado.map(c => (
                    <tr key={c.re}>
                      <td className="num" style={{ fontWeight: '800', color: 'var(--blue)' }}>{c.posProvisoria}º</td>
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
                        {c.notaAdmin !== null ? (
                          <span>
                            {formatMil(c.notaAdmin)}{' '}
                            <strong style={{ color: (c.diferenca || 0) < -0.002 ? '#dc2626' : '#059669' }}>
                              ({c.diferenca > 0 ? '+' : ''}{formatMil(c.diferenca)})
                            </strong>
                          </span>
                        ) : (
                          <span style={{ fontSize: '11px', color: '#b45309', fontWeight: '600' }}>Não informou</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* ABA 2: QUEM FALTA PREENCHER */}
      {abaAdmin === 'faltam' && (
        <section className="panel">
          <div className="row" style={{ marginBottom: '14px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="f" aria-pressed={filtroFaltam === 'todos'} onClick={() => setFiltroFaltam('todos')}>
                Todos pendentes ({resumo.faltamCompletar})
              </button>
              <button className="f" aria-pressed={filtroFaltam === 'nao_iniciou'} onClick={() => setFiltroFaltam('nao_iniciou')}>
                Não iniciaram ({resumo.naoIniciaram})
              </button>
              <button className="f" aria-pressed={filtroFaltam === 'parcial'} onClick={() => setFiltroFaltam('parcial')}>
                Parciais ({resumo.parciais})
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
                  <th>Matérias</th>
                  <th>Conduta P1</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {pendentesFiltrados.map(c => (
                  <tr key={c.re}>
                    <td className="num" style={{ fontWeight: '700' }}>{c.re}</td>
                    <td style={{ fontWeight: '700', color: 'var(--blue)' }}>{c.qra || '—'}</td>
                    <td>{c.nome}</td>
                    <td className="num">{c.materiasPreenchidas} / 29</td>
                    <td className="num">{c.mesesConduta} / 11m</td>
                    <td>
                      <span className={`chip ${c.situacaoPreenchimento === 'parcial' ? 'warn' : ''}`} style={{ fontSize: '11px' }}>
                        {c.situacaoPreenchimento === 'parcial' ? 'Parcial (incompleto)' : 'Não iniciou'}
                      </span>
                    </td>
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
