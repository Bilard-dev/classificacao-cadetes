import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import brasaoApmbb from '../assets/img/brasao_apmbb.png';

let cachedBrasaoDataUrl = null;

async function getBrasaoDataUrl(srcUrl) {
  if (cachedBrasaoDataUrl) return cachedBrasaoDataUrl;
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const targetWidth = 240;
        const targetHeight = 285;
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetWidth, targetHeight);
          ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
          cachedBrasaoDataUrl = canvas.toDataURL('image/jpeg', 0.85);
          resolve(cachedBrasaoDataUrl);
          return;
        }
        resolve(srcUrl);
      };
      img.onerror = () => resolve(srcUrl);
      img.src = srcUrl;
    } catch (e) {
      resolve(srcUrl);
    }
  });
}

function formatarRe(re) {
  if (!re) return '—';
  const str = String(re).trim().toUpperCase();
  if (/^\d{6}-[0-9A-Z]$/.test(str)) return str;
  const clean = str.replace(/[^0-9A-Z]/g, '');
  if (clean.length === 7) return `${clean.slice(0, 6)}-${clean.slice(6)}`;
  if (clean.length === 6) return `${clean}-0`;
  if (clean.length > 7) return `${clean.slice(0, 6)}-${clean.slice(6, 7)}`;
  return str;
}

function formatarMil(val) {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'string' && (val.trim() === '—' || val.trim() === '-' || val.trim().toLowerCase() === 'nan')) return '—';
  const s = String(val).replace(',', '.').trim();
  const n = parseFloat(s);
  if (isNaN(n)) return '—';
  return (Math.round(n * 1000) / 1000).toFixed(3).replace('.', ',');
}

function parseNum(val) {
  if (val === undefined || val === null || val === '') return null;
  const s = String(val).replace(',', '.').trim();
  if (s.toLowerCase() === 'nan' || s.toLowerCase() === 'undefined' || s.toLowerCase() === 'null' || s === '—' || s === '-') return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function calcularAproveitamentoMateria(materia, notas = {}, regras = {}) {
  const { tipo } = materia;
  let mm = null;

  if (tipo === 'PRATICA_1VC') {
    const v = parseNum(notas.vc1);
    if (v !== null) mm = v;
  } else if (tipo === 'VC_VE') {
    const vc = parseNum(notas.vc1);
    const ve = parseNum(notas.ve1);
    if (vc !== null && ve !== null) {
      mm = ((regras.pesoVcVeVc ?? 2) * vc + (regras.pesoVcVeVe ?? 1) * ve) / (regras.divisorVcVe ?? 3);
    } else if (vc !== null) mm = vc;
  } else if (tipo === '2VC' || tipo === 'EF') {
    const vc1 = parseNum(notas.vc1 !== undefined ? notas.vc1 : notas.taf1);
    const vc2 = parseNum(notas.vc2 !== undefined ? notas.vc2 : (notas.taf2 !== undefined ? notas.taf2 : notas.ve1));
    if (vc1 !== null && vc2 !== null) {
      mm = (vc1 + vc2) / 2;
    } else if (vc1 !== null) mm = vc1;
    else if (vc2 !== null) mm = vc2;
  }

  if (mm === null) {
    return { mm: null, mf: null, status: 'Cursando', isVf: false };
  }

  const isEF = Boolean(materia.isEF || tipo === 'EF' || materia.id === 'c2_ed_fisica_2');
  const notaIsencao = isEF ? (regras.notaIsencaoEf ?? 6.000) : (regras.notaIsencaoGeral ?? 7.000);
  const notaAprovacao = isEF ? (regras.notaAprovacaoEf ?? 6.000) : (regras.notaAprovacaoGeral ?? 5.000);

  const vf = parseNum(notas.vf);
  const pegouVf = mm < notaIsencao || vf !== null;

  if (!pegouVf) {
    return { mm, mf: mm, status: 'Aprovado por Isenção', isVf: false };
  }

  const pesoMm = regras.pesoVfMm ?? 3;
  const pesoVf = regras.pesoVfProva ?? 1;
  const divisor = regras.divisorVf ?? 4;

  if (vf !== null) {
    const mf = (pesoMm * mm + pesoVf * vf) / divisor;
    const status = mf >= notaAprovacao ? 'Aprovado em Exame' : 'Reprovado em Exame';
    return { mm, mf, status, isVf: true, notaVf: vf };
  }

  return { mm, mf: mm, status: 'VF Pendente', isVf: true };
}

export function gerarCodigoAutenticidade(re) {
  const clean = String(re || '2526123').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const anoAtual = new Date().getFullYear();
  const hash = Math.random().toString(36).substring(2, 6).toUpperCase();
  const prefixoRe = clean.slice(-4) || '2828';
  return `ASP28-CENS-${anoAtual}-${prefixoRe}-${hash}`;
}

/**
 * Gera o Documento Comprobatório / Espelho Oficial de Rendimento Acadêmico (2º CFO - Asp 28)
 */
export async function gerarEspelhoPdf({
  cadete = {},
  materiasLista = [],
  notas = {},
  condutas = [],
  regrasConfig = {},
  calculos = {},
  auditoria = null, // { notaCalculada, notaAdmin, diferenca, status, justificativa, codigoComprovante }
  opcoes = {
    incluirConduta: true,
    incluirAuditoria: true,
    incluirAssinaturas: true
  },
  acao = 'download' // 'download' | 'preview' | 'print'
}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 182mm

  const logoDataUrl = await getBrasaoDataUrl(brasaoApmbb);

  const agora = new Date();
  const dataExtenso = agora.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const horaExtenso = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const reFormatado = formatarRe(cadete.re);
  const nomeCompleto = (cadete.nomeCompleto || cadete.nome || 'CADETE APMBB').toUpperCase();
  const codigoAutenticidade = (auditoria && auditoria.codigoComprovante) || gerarCodigoAutenticidade(reFormatado);

  // 1. Logotipo Oficial da APMBB
  try {
    if (logoDataUrl) {
      doc.addImage(logoDataUrl, 'JPEG', marginX, 10, 16, 19);
    }
  } catch (e) {}

  // 2. Cabeçalho Institucional
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('POLÍCIA MILITAR DO ESTADO DE SÃO PAULO', pageWidth / 2, 13.5, { align: 'center' });

  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text('ACADEMIA DE POLÍCIA MILITAR DO BARRO BRANCO', pageWidth / 2, 18, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('DIRETORIA DE ENSINO E CULTURA · TURMA ASPIRANTES 2028 (2º CFO)', pageWidth / 2, 22.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(14, 53, 104);
  doc.text('DOCUMENTO COMPROBATÓRIO DE RENDIMENTO ACADÊMICO E CONFERÊNCIA (2º CFO)', pageWidth / 2, 27.5, { align: 'center' });

  doc.setDrawColor(14, 53, 104);
  doc.setLineWidth(0.5);
  doc.line(marginX, 30.5, marginX + contentWidth, 30.5);

  // 3. Card Cadastral
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.roundedRect(marginX, 32.5, contentWidth, 21, 1.5, 1.5, 'FD');

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('Cadete:', marginX + 3, 37);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(nomeCompleto, marginX + 16, 37);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('RE:', marginX + 3, 42);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(reFormatado, marginX + 10, 42);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('Curso / Turma:', marginX + 3, 47.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text('2º CFO · Turma Aspirantes 2028', marginX + 25, 47.5);

  const col2X = marginX + 102;
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('Fórmula 2º CFO:', col2X, 37);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text('(2 × P2 Intelectual + 1 × P1 Conduta) ÷ 3', col2X + 24, 37);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('1º CFO (Ref.):', col2X, 42);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(
    cadete.nota1Cfo ? `${formatarMil(cadete.nota1Cfo)}${cadete.pos1Cfo ? ` (${cadete.pos1Cfo}º lugar)` : ''}` : 'Não informado',
    col2X + 21,
    42
  );

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.text('Emissão / Chave:', col2X, 47.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(`${dataExtenso} ${horaExtenso} · ${codigoAutenticidade}`, col2X + 25, 47.5);

  // 4. Painel Síntese (4 KPIs)
  const kpiY = 55.5;
  const kpiHeight = 13.5;
  const gap = 2.5;
  const kpiWidth = (contentWidth - gap * 3) / 4;

  const notaAdminNum = parseNum(auditoria?.notaAdmin);
  const notaCalcNum = parseNum(calculos.notaPeriodo);
  const diffNum = notaAdminNum !== null && notaCalcNum !== null ? (notaCalcNum - notaAdminNum) : null;
  const isDivergente = diffNum !== null && Math.abs(diffNum) > 0.002;

  const kpis = [
    {
      label: 'Média Intelectual (P2)',
      val: formatarMil(calculos.mediaIntelectual),
      desc: `${calculos.countMaterias ?? 0} de ${materiasLista.length} matérias`,
      bg: [248, 250, 252],
      border: [226, 232, 240],
      txt: [15, 23, 42]
    },
    {
      label: 'Conduta Escolar (P1)',
      val: formatarMil(calculos.mediaConduta ?? 0),
      desc: `${calculos.mesesPreenchidosCount ?? 0} de 11 meses (Jan–Nov)`,
      bg: [248, 250, 252],
      border: [226, 232, 240],
      txt: [15, 23, 42]
    },
    {
      label: 'Nota Calculada (2º CFO)',
      val: formatarMil(calculos.notaPeriodo),
      desc: '(2×P2 + 1×P1) ÷ 3',
      bg: [238, 242, 255],
      border: [199, 210, 254],
      txt: [30, 58, 138]
    },
    {
      label: 'Nota Administração (2º CFO)',
      val: notaAdminNum !== null ? formatarMil(notaAdminNum) : 'Não informada',
      desc: diffNum === null ? 'Aguardando valor' : (isDivergente ? `Dif: ${diffNum > 0 ? '+' : ''}${formatarMil(diffNum)}` : 'Confere (0,000)'),
      bg: diffNum === null ? [248, 250, 252] : (isDivergente ? [254, 242, 242] : [236, 253, 245]),
      border: diffNum === null ? [226, 232, 240] : (isDivergente ? [252, 165, 165] : [167, 243, 208]),
      txt: diffNum === null ? [71, 85, 105] : (isDivergente ? [185, 28, 28] : [4, 120, 87])
    }
  ];

  kpis.forEach((kpi, idx) => {
    const kX = marginX + idx * (kpiWidth + gap);
    doc.setFillColor(kpi.bg[0], kpi.bg[1], kpi.bg[2]);
    doc.setDrawColor(kpi.border[0], kpi.border[1], kpi.border[2]);
    doc.setLineWidth(0.25);
    doc.roundedRect(kX, kpiY, kpiWidth, kpiHeight, 1.2, 1.2, 'FD');

    doc.setFontSize(6.2);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(kpi.label, kX + kpiWidth / 2, kpiY + 3.4, { align: 'center' });

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(kpi.txt[0], kpi.txt[1], kpi.txt[2]);
    doc.text(kpi.val, kX + kpiWidth / 2, kpiY + 8.2, { align: 'center' });

    doc.setFontSize(5.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.desc, kX + kpiWidth / 2, kpiY + 11.7, { align: 'center' });
  });

  let startYTable = 71.5;

  // 4.1 Quadro de Conferência / Divergência (se houver nota da administração ou justificativa)
  if (opcoes.incluirAuditoria && (notaAdminNum !== null || auditoria?.justificativa)) {
    const boxY = 71;
    const boxH = auditoria?.justificativa ? 16 : 10;
    doc.setFillColor(isDivergente ? 254 : 236, isDivergente ? 242 : 253, isDivergente ? 242 : 245);
    doc.setDrawColor(isDivergente ? 220 : 5, isDivergente ? 38 : 150, isDivergente ? 38 : 105);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, boxY, contentWidth, boxH, 1.2, 1.2, 'FD');

    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(isDivergente ? 153 : 4, isDivergente ? 27 : 120, isDivergente ? 27 : 87);
    const tituloAud = isDivergente
      ? `DIVERGÊNCIA IDENTIFICADA NA CONFERÊNCIA DO 2º CFO: Calculado ${formatarMil(notaCalcNum)} × Administração ${formatarMil(notaAdminNum)} (Diferença: ${diffNum > 0 ? '+' : ''}${formatarMil(diffNum)})`
      : `CONFERÊNCIA VALIDADA (2º CFO): Nota Calculada (${formatarMil(notaCalcNum)}) confere com a nota divulgada pela Administração (${formatarMil(notaAdminNum)}).`;
    doc.text(tituloAud, marginX + 3, boxY + 5.8);

    if (auditoria?.justificativa) {
      doc.setFontSize(6.3);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(`Observação do Cadete: ${auditoria.justificativa}`, marginX + 3, boxY + 11.2, { maxWidth: contentWidth - 6 });
    }

    startYTable = boxY + boxH + 2.5;
  }

  // 5. Tabela das 29 Disciplinas do 2º CFO
  let countVf = 0;
  const tableRows = materiasLista.map((mat, index) => {
    const n = notas[mat.id] || {};
    const ap = calcularAproveitamentoMateria(mat, n, regrasConfig);
    if (ap.isVf) countVf++;

    const isEF = Boolean(mat.isEF || mat.tipo === 'EF' || mat.id === 'c2_ed_fisica_2');
    const vc1 = formatarMil(n.vc1 !== undefined ? n.vc1 : n.taf1);
    const vc2 = formatarMil(n.vc2 !== undefined ? n.vc2 : (n.taf2 !== undefined ? n.taf2 : n.ve1));
    const ve1 = isEF ? '—' : formatarMil(n.ve1);
    const vf = formatarMil(n.vf);
    const mm = formatarMil(ap.mm);
    const mf = formatarMil(ap.mf);

    let statusAbreviado = ap.status;
    if (ap.status === 'Aprovado por Isenção') statusAbreviado = 'Isento';
    else if (ap.status === 'Aprovado em Exame') statusAbreviado = 'Aprov. Exame';
    else if (ap.status === 'Reprovado em Exame') statusAbreviado = 'Reprov. Exame';

    return [
      String(index + 1).padStart(2, '0'),
      mat.nome,
      `${mat.ch}h`,
      mat.tipo === 'PRATICA_1VC' ? '1 VC' : mat.tipo,
      vc1,
      vc2,
      ve1,
      mm,
      vf,
      mf,
      statusAbreviado
    ];
  });

  autoTable(doc, {
    startY: startYTable,
    margin: { left: marginX, right: marginX, bottom: 18 },
    head: [[
      'Nº',
      'Disciplina Curricular (2º CFO)',
      'CH',
      'Tipo',
      'VC1 / TAF1',
      'VC2 / TAF2',
      'VE1',
      'Média (MM)',
      'VF',
      'Média Final',
      'Situação'
    ]],
    body: tableRows,
    theme: 'grid',
    styles: {
      fontSize: 6.6,
      cellPadding: 1.05,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
      font: 'helvetica',
      valign: 'middle'
    },
    headStyles: {
      fillColor: [14, 53, 104],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.6,
      halign: 'center'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 63, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 10, halign: 'center' },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 15, halign: 'center' },
      5: { cellWidth: 15, halign: 'center' },
      6: { cellWidth: 11, halign: 'center' },
      7: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      8: { cellWidth: 11, halign: 'center' },
      9: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      10: { cellWidth: 16, halign: 'center' }
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 10) {
        const val = String(data.cell.raw);
        if (val === 'Isento') {
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'VF Pendente') {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'Reprov. Exame') {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    }
  });

  let currentY = doc.lastAutoTable.finalY + 3.5;

  const garantirEspaco = (alturaNecessaria) => {
    if (currentY + alturaNecessaria > pageHeight - 20) {
      doc.addPage();
      currentY = 15;
    }
  };

  // 6. Conduta Escolar Mensal (Jan a Nov — ÷ 11)
  if (opcoes.incluirConduta) {
    garantirEspaco(22);

    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(14, 53, 104);
    doc.text('APURAÇÃO DA CONDUTA ESCOLAR (P1) — 2º CFO (JAN A NOV ÷ 11)', marginX, currentY);
    currentY += 2;

    const meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov'];
    const valoresMeses = meses.map((_, i) => formatarMil(condutas[i] ?? ''));
    valoresMeses.push(formatarMil(calculos.mediaConduta ?? 0));

    autoTable(doc, {
      startY: currentY,
      margin: { left: marginX, right: marginX, bottom: 18 },
      head: [[...meses, 'MÉDIA P1 (÷11)']],
      body: [valoresMeses],
      theme: 'grid',
      styles: {
        fontSize: 6.2,
        cellPadding: 1.1,
        halign: 'center',
        lineColor: [226, 232, 240],
        lineWidth: 0.1
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
        fontSize: 6.2
      },
      columnStyles: {
        11: { fontStyle: 'bold', textColor: [14, 53, 104], fillColor: [238, 242, 255] }
      }
    });

    currentY = doc.lastAutoTable.finalY + 4;
  }

  // 7. Bloco de Declaração & Assinaturas
  if (opcoes.incluirAssinaturas) {
    garantirEspaco(38);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.roundedRect(marginX, currentY, contentWidth, 34, 1.5, 1.5, 'FD');

    doc.setFontSize(6.2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const textoFePublica = `Documento comprobatório gerado a partir das notas individuais lançadas/importadas do SGE pelo Cadete ${nomeCompleto} (RE ${reFormatado}), apuradas conforme os pesos regimentais da APMBB: Média Final = (2 × Média Intelectual + 1 × Conduta) ÷ 3. São Paulo - SP, ${dataExtenso}.`;
    doc.text(textoFePublica, marginX + 3, currentY + 4, { maxWidth: contentWidth - 6, align: 'justify' });

    const signY = currentY + 24;
    const colWidth = (contentWidth - 12) / 3;

    const sig1X = marginX + 3;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.3);
    doc.line(sig1X, signY, sig1X + colWidth, signY);
    doc.setFontSize(6.2);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(nomeCompleto, sig1X + colWidth / 2, signY + 3.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Cadete PM — RE ${reFormatado}`, sig1X + colWidth / 2, signY + 6.2, { align: 'center' });

    const sig2X = sig1X + colWidth + 3;
    doc.line(sig2X, signY, sig2X + colWidth, signY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('OFICIAL ORIENTADOR / CMT PELOTÃO', sig2X + colWidth / 2, signY + 3.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('Visto de Conferência', sig2X + colWidth / 2, signY + 6.2, { align: 'center' });

    const sig3X = sig2X + colWidth + 3;
    doc.line(sig3X, signY, sig3X + colWidth, signY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('DIVISÃO DE ENSINO — CEns / APMBB', sig3X + colWidth / 2, signY + 3.2, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('Protocolo / Retificação', sig3X + colWidth / 2, signY + 6.2, { align: 'center' });

    currentY += 38;
  }

  // 8. Rodapé em Todas as Páginas
  const totalPaginas = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 12, marginX + contentWidth, pageHeight - 12);

    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    doc.text('Conferência de Notas 2º CFO · Turma Aspirantes 2028 (APMBB)', marginX, pageHeight - 8.5);
    doc.text(`Chave Digital: ${codigoAutenticidade}`, pageWidth / 2, pageHeight - 8.5, { align: 'center' });
    doc.text(`Página ${i} de ${totalPaginas}`, marginX + contentWidth, pageHeight - 8.5, { align: 'right' });
  }

  const nomeArquivo = `comprovante_notas_2cfo_${reFormatado.replace('-', '')}_${agora.toISOString().slice(0, 10)}.pdf`;

  if (acao === 'print') {
    doc.autoPrint();
    const blobUrl = doc.output('bloburl');
    window.open(blobUrl, '_blank');
    return { sucesso: true, nomeArquivo, blobUrl, codigoAutenticidade };
  }

  if (acao === 'preview') {
    const blobUrl = doc.output('bloburl');
    return { sucesso: true, nomeArquivo, blobUrl, doc, codigoAutenticidade };
  }

  doc.save(nomeArquivo);
  return { sucesso: true, nomeArquivo, codigoAutenticidade };
}
