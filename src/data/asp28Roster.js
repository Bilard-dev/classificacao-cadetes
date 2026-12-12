/**
 * Lista Oficial Provisória — Turma Aspirantes 2028 (2º CFO APMBB)
 *
 * Quando você enviar a lista completa (RE + Nome Completo + Nota Admin 2º CFO),
 * basta substituir ou complementar os registros abaixo (ou subir pelo Painel Admin).
 */

// Quando for true, bloqueia qualquer RE que não esteja cadastrado na lista oficial ou no Supabase.
// Mantido false provisoriamente até você carregar a lista completa da turma.
export const STRICT_ROSTER_ONLY = false;

export const ASP28_ROSTER_INICIAL = [
  { pos1Cfo: 1, re: '220033-3', nome: 'LUCAS DA SILVA BASTOS TEIXEIRA', cia: '2º CFO · Asp 28', nota1Cfo: '9,755', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 2, re: '162588-8', nome: 'THIAGO FERREIRA NASCIMENTO', cia: '2º CFO · Asp 28', nota1Cfo: '9,685', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 3, re: '252629-8', nome: 'MILENA RANGEL ROCHA', cia: '2º CFO · Asp 28', nota1Cfo: '9,671', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 4, re: '252612-3', nome: 'THIAGO RIBEIRO BILARD DOS SANTOS', cia: '2º CFO · Asp 28', nota1Cfo: '9,653', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 5, re: '190823-5', nome: 'CARLOS MITSURU HORIKAWA JUNIOR', cia: '2º CFO · Asp 28', nota1Cfo: '9,644', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 6, re: '180530-4', nome: 'RAUL CALIERANE', cia: '2º CFO · Asp 28', nota1Cfo: '9,619', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 7, re: '144889-7', nome: 'BRUNO BOSCHILIA LIMA', cia: '2º CFO · Asp 28', nota1Cfo: '9,591', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 8, re: '240035-9', nome: 'LEONARDO DIAS SIVIERO', cia: '2º CFO · Asp 28', nota1Cfo: '9,587', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 9, re: '252619-1', nome: 'EDSON SHINJI OTANI', cia: '2º CFO · Asp 28', nota1Cfo: '9,581', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 10, re: '189211-4', nome: 'LUCAS SANTOS PEREIRA', cia: '2º CFO · Asp 28', nota1Cfo: '9,150', posAdmin2Cfo: null, notaAdmin2Cfo: null },
  { pos1Cfo: 11, re: '189345-2', nome: 'RAFAEL OLIVEIRA SILVA', cia: '2º CFO · Asp 28', nota1Cfo: '8,810', posAdmin2Cfo: null, notaAdmin2Cfo: null }
];

export function normalizarReDigits(re) {
  return String(re || '').replace(/\D/g, '');
}

export function formatarRe(re) {
  if (!re) return '';
  const digits = normalizarReDigits(re);
  if (digits.length === 7) return `${digits.slice(0, 6)}-${digits.slice(6)}`;
  if (digits.length > 7) return `${digits.slice(0, 6)}-${digits.slice(6, 7)}`;
  return String(re).trim();
}

export function normalizarNomeCompleto(nome) {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Confirma se o nome completo digitado pelo cadete corresponde ao cadastro oficial do RE.
 * Aceita diferenças de acentuação, maiúsculas/minúsculas e eventuais conectivos (DE/DA/DO/DOS/DAS).
 */
export function nomesConferem(nomeDigitado, nomeOficial) {
  const a = normalizarNomeCompleto(nomeDigitado);
  const b = normalizarNomeCompleto(nomeOficial);
  if (!a || !b) return false;
  if (a === b) return true;

  const removerConectivos = (s) =>
    s
      .split(' ')
      .filter(p => !['DE', 'DA', 'DO', 'DOS', 'DAS', 'E'].includes(p))
      .join(' ');

  return removerConectivos(a) === removerConectivos(b);
}
