import React, { useEffect, useState } from 'react';
import { formatarRe, normalizarReDigits } from '../data/asp28Roster';
import {
  importarListaTurmaAdmin,
  listarConferenciasAdmin,
  obterRosterLocal
} from '../services/asp28Service';
import { isSupabaseAtivo } from '../services/supabaseClient';

function parseListaTexto(texto) {
  if (!texto || !texto.trim()) return [];
  const linhas = texto.replace(/\r\n/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
  const resultado = [];
  const seen = new Set();

  for (const linha of linhas) {
    // Ignorar cabeçalho
    const up = linha.toUpperCase();
    if ((up.includes('RE') && up.includes('NOME')) || up.startsWith('COD')) continue;

    // Suporta TAB, ; ou múltiplos espaços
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

    // Se vieram 2 colunas de texto (QRA e Nome Completo), a segunda é o Nome Completo e a primeira o QRA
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
  const [textoImportacao, setTextoImportacao] = useState('');
  const [roster, setRoster] = useState(() => obterRosterLocal());
  const [conferencias, setConferencias] = useState([]);
  const [filtroConf, setFiltroConf] = useState('todos'); // 'todos' | 'divergencia' | 'conferido_ok'
  const [buscaRoster, setBuscaRoster] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [carregando, setCarregando] = useState(false);

  const carregarDadosAdmin = async () => {
    setCarregando(true);
    try {
      const { itens } = await listarConferenciasAdmin();
      setConferencias(itens || []);
      setRoster(obterRosterLocal());
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarDadosAdmin();
  }, []);

  const handleImportarTexto = async () => {
    const lista = parseListaTexto(textoImportacao);
    if (lista.length === 0) {
      setStatusMsg({ tipo: 'error', msg: 'Nenhum cadete identificado. Use o formato: RE [TAB ou ;] Nome Completo [TAB ou ;] Nota Admin (opcional).' });
      return;
    }

    setCarregando(true);
    const res = await importarListaTurmaAdmin(lista);
    setRoster(obterRosterLocal());
    setTextoImportacao('');
    setCarregando(false);
    setStatusMsg({
      tipo: 'success',
      msg: `✓ ${res.total} cadete(s) da Turma Asp 28 carregado(s) ${res.remoto ? 'no Supabase e localmente' : 'localmente'}!`
    });
  };

  const handleImportarExcel = async (e) => {
    const file = e.target.files && e.target.files[0];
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
      setRoster(obterRosterLocal());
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

  const handleExportarRelatorioExcel = async () => {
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
      a.download = `relatorio_conferencias_asp28_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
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

  return (
    <div className="wrap" style={{ paddingTop: '24px', paddingBottom: '40px' }}>
      <div className="top" style={{ marginBottom: '16px' }}>
        <div>
          <span className="pill" style={{ marginBottom: '6px' }}>⚙️ Administração Provisória · Turma Asp 28 (2º CFO)</span>
          <h2 style={{ margin: '4px 0 0', fontSize: '22px' }}>Gestão da Lista Oficial & Conferências</h2>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="pill" style={{ fontSize: '12px' }}>
            {isSupabaseAtivo() ? '🟢 Supabase Conectado' : '🟡 Modo Local (Sem Supabase)'}
          </span>
          <button type="button" className="ds-btn" onClick={carregarDadosAdmin} disabled={carregando}>
            ↻ Atualizar
          </button>
          <button type="button" className="ds-btn primary" onClick={onSairAdmin}>
            ← Voltar para Tela de Login
          </button>
        </div>
      </div>

      {statusMsg && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '12px',
          marginBottom: '16px',
          background: statusMsg.tipo === 'error' ? '#fef2f2' : '#ecfdf5',
          border: `1px solid ${statusMsg.tipo === 'error' ? '#fecaca' : '#a7f3d0'}`,
          color: statusMsg.tipo === 'error' ? '#991b1b' : '#065f46',
          fontWeight: '600',
          fontSize: '13px'
        }}>
          {statusMsg.msg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        {/* Card Importar Lista Asp 28 */}
        <section className="panel" style={{ padding: '18px' }}>
          <h3 style={{ margin: '0 0 6px', fontSize: '16px' }}>📋 Carregar Lista dos Aspirantes 2028</h3>
          <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--muted)', lineHeight: '1.45' }}>
            Cole linhas do Excel/texto no formato <code>RE ; Nome Completo ; Nota Admin 2º CFO</code> (a nota é opcional) ou envie uma planilha <code>.xlsx</code>.
          </p>

          <textarea
            rows={6}
            className="ds-input"
            placeholder={'252612-3\tTHIAGO RIBEIRO BILARD DOS SANTOS\t9,653\n220033-3\tLUCAS DA SILVA BASTOS TEIXEIRA\t9,755'}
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

        {/* Card Resumo de Divergências */}
        <section className="panel" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '16px' }}>🚨 Registros de Conferência & Divergências</h3>
            <button type="button" className="ds-btn" onClick={handleExportarRelatorioExcel} style={{ fontSize: '12px' }}>
              📊 Exportar .xlsx
            </button>
          </div>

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

          <div style={{ maxHeight: '240px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
            {conferenciasFiltradas.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', fontSize: '12.5px', color: 'var(--muted)' }}>
                Nenhum registro de conferência recebido ainda.
              </div>
            ) : (
              <table className="rank-table" style={{ width: '100%', fontSize: '12px' }}>
                <thead>
                  <tr>
                    <th>Cadete / RE</th>
                    <th>Calculado</th>
                    <th>Admin</th>
                    <th>Dif.</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {conferenciasFiltradas.map((c, idx) => (
                    <tr key={c.id || idx}>
                      <td>
                        <div style={{ fontWeight: '700' }}>{c.nome_completo}</div>
                        <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{c.re}</div>
                      </td>
                      <td className="num">{c.nota_calculada_2cfo ?? '—'}</td>
                      <td className="num">{c.nota_admin_2cfo ?? '—'}</td>
                      <td className="num" style={{ fontWeight: '700', color: c.status === 'divergencia' ? '#dc2626' : '#059669' }}>
                        {c.diferenca ?? '—'}
                      </td>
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
      </div>

      {/* Lista Pré-Cadastrada Atual */}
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
        <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '12px' }}>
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
                  <td>{c.nome}</td>
                  <td className="num">{c.notaAdmin2Cfo || '—'}</td>
                  <td className="num">{c.nota1Cfo || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
