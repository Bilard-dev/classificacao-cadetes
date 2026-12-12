import { MATERIAS_2CFO_ANTIGO } from '../data/curriculos';

export const REGRAS_2CFO_PADRAO = {
  pesoIntelectual: 2,
  pesoConduta: 1,
  divisorCfo: 3,
  notaIsencaoGeral: 7.0,
  notaIsencaoEf: 6.0,
  notaAprovacaoGeral: 5.0,
  notaAprovacaoEf: 6.0,
  pesoVcVeVc: 2,
  pesoVcVeVe: 1,
  divisorVcVe: 3,
  pesoVfMm: 3,
  pesoVfProva: 1,
  divisorVf: 4
};

export function parseNota(val) {
  if (val === undefined || val === null || val === '') return null;
  const s = String(val).replace(',', '.').trim();
  if (!s || s === '—' || s === '-' || ['nan', 'undefined', 'null'].includes(s.toLowerCase())) return null;
  const n = parseFloat(s);
  return isNaN(n) ? null : Math.max(0, Math.min(10, n));
}

export function calcularAproveitamento(materia, notas = {}, regras = REGRAS_2CFO_PADRAO) {
  const { tipo } = materia;
  let mm = null;

  if (tipo === 'PRATICA_1VC') {
    const v = parseNota(notas.vc1);
    if (v !== null) mm = v;
  } else if (tipo === 'VC_VE') {
    const vc = parseNota(notas.vc1);
    const ve = parseNota(notas.ve1);
    if (vc !== null && ve !== null) mm = (2 * vc + 1 * ve) / 3;
    else if (vc !== null) mm = vc;
    else if (ve !== null) mm = ve;
  } else if (tipo === '2VC' || tipo === 'EF') {
    const vc1 = parseNota(notas.vc1 !== undefined ? notas.vc1 : notas.taf1);
    const vc2 = parseNota(notas.vc2 !== undefined ? notas.vc2 : (notas.taf2 !== undefined ? notas.taf2 : notas.ve1));
    if (vc1 !== null && vc2 !== null) mm = (vc1 + vc2) / 2;
    else if (vc1 !== null) mm = vc1;
    else if (vc2 !== null) mm = vc2;
  }

  if (mm === null) {
    return { mm: null, mf: null, status: 'Cursando', isVf: false };
  }

  const isEF = Boolean(materia.isEF || tipo === 'EF' || materia.id === 'c2_ed_fisica_2');
  const notaIsencao = isEF ? regras.notaIsencaoEf : regras.notaIsencaoGeral;
  const notaAprovacao = isEF ? regras.notaAprovacaoEf : regras.notaAprovacaoGeral;
  const vf = parseNota(notas.vf);
  const pegouVf = mm < notaIsencao || vf !== null;

  if (!pegouVf) {
    return { mm, mf: mm, status: 'Aprovado por Isenção', isVf: false };
  }

  if (vf !== null) {
    const mf = (3 * mm + 1 * vf) / 4;
    return {
      mm,
      mf,
      status: mf >= notaAprovacao ? 'Aprovado em Exame' : 'Reprovado em Exame',
      isVf: true,
      notaVf: vf
    };
  }

  return { mm, mf: mm, status: 'VF Pendente', isVf: true };
}

/**
 * Lista quais provas (VC1, VC2, VE1 e/ou VF) estão sem nota em uma disciplina.
 */
export function listarProvasFaltantesMateria(materia, notaObj = {}, regras = REGRAS_2CFO_PADRAO) {
  const n = notaObj || {};
  const faltantes = [];
  const isEF = Boolean(materia.isEF || materia.tipo === 'EF' || materia.id === 'c2_ed_fisica_2');
  const vc1 = parseNota(n.vc1 ?? n.taf1);

  if (vc1 === null) {
    faltantes.push('VC1');
  }

  if (materia.tipo === 'VC_VE') {
    if (parseNota(n.ve1) === null) faltantes.push('VE1');
  } else if (materia.tipo === '2VC' || isEF) {
    if (parseNota(n.vc2 ?? n.taf2 ?? n.ve1) === null) faltantes.push('VC2');
  }

  const ap = calcularAproveitamento(materia, n, regras);
  if (ap.isVf && ap.mm !== null && parseNota(n.vf) === null) {
    faltantes.push('VF');
  }

  return faltantes;
}

/**
 * Retorna true quando todas as provas exigidas da disciplina estão lançadas
 * OU o cadete marcou explicitamente que não realizou / falta prova (faltaJustificada).
 */
export function isMateriaResolvida(materia, notasObj = {}) {
  const n = notasObj?.[materia.id] || {};
  const faltantes = listarProvasFaltantesMateria(materia, n);
  if (faltantes.length === 0) return true;
  return Boolean(n.faltaJustificada);
}

/**
 * Extrai a lista de pendências de prova (VC1, VC2, VE1, VF) registradas pelo cadete.
 * Usado para exibir o triângulo de atenção no Ranking sem expor notas individuais.
 */
export function extrairPendenciasProvasDeNotas(notasObj = {}, materiasLista = MATERIAS_2CFO_ANTIGO) {
  if (!notasObj || typeof notasObj !== 'object') return [];
  const pendencias = [];

  materiasLista.forEach(m => {
    const n = notasObj[m.id];
    if (!n || !n.faltaJustificada) return;
    const faltantes = listarProvasFaltantesMateria(m, n);
    if (faltantes.length > 0) {
      pendencias.push({
        materiaId: m.id,
        materiaNome: m.nome,
        provas: faltantes,
        texto: `${m.nome} (${faltantes.join(', ')})`
      });
    }
  });

  return pendencias;
}
