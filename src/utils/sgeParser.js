/**
 * sgeParser.js
 * Módulo inteligente para parsing, extração e validação de notas
 * coladas diretamente do SGE (Sistema de Gerenciamento Educacional) da PMESP / APMBB.
 * 
 * UNIVERSAL: Suporta 1º CFO (Asp 29), 2º CFO (Asp 28), 3º CFO (Asp 27) e 4º CFO (Asp 26).
 * INFALÍVEL: Trata matérias faltantes/ausentes sem perda de dados prévios do cadete.
 */

// Normalização de strings para comparação sem acentos e caracteres especiais
export function normalizarNome(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Mapeamento direto de códigos oficiais de disciplinas do SGE para os IDs do sistema
export const CODIGOS_SGE_MAP = {
  // 1º CFO (Asp 29 - Currículo Novo)
  '4035': 'c1_com_exp_1',
  '4040': 'c1_filosofia',
  '4042': 'c1_sociologia',
  '4085': 'c1_lingua_est_1',
  '4105': 'c1_ed_fisica_1',
  '4160': 'c1_ordem_unida_1',
  '4180': 'c1_escrituracao_1',
  '4190': 'c1_etica',
  '4195': 'c1_historia_pm',
  '4200': 'c1_legislacao_pm',
  '4210': 'c1_maneabilidade_1',
  '4280': 'c1_dir_adm_1',
  '4295': 'c1_dir_adm_disc_1',
  '4300': 'c1_dir_civil_1',
  '4310': 'c1_dir_const',
  '4345': 'c1_dir_penal_1',
  '4360': 'c1_dir_penal_mil_1',
  '4370': 'c1_dir_proc_penal_1',
  '4380': 'c1_dir_proc_penal_mil_1',
  '4390': 'c1_intro_dir',
  '4425': 'c1_doutrina_po_1',
  '4450': 'c1_defesa_pessoal_1',
  '4460': 'c1_mpo_1',
  '4485': 'c1_tiro_defensivo_1',
  '4515': 'c1_policiamento_montado_1',
  '4525': 'c1_pop_1',

  // 2º CFO (Asp 28 - Currículo Antigo)
  '5035': 'c2_com_exp_2',
  '5045': 'c2_didatica',
  '5055': 'c2_logica',
  '5060': 'c2_metodologia_1',
  '5070': 'c2_psicologia',
  '5085': 'c2_lingua_est_2', // Língua Inglesa II -> Língua Estrangeira II
  '5105': 'c2_ed_fisica_2',
  '5140': 'c2_chefia_lideranca',
  '5160': 'c2_ordem_unida_2',
  '5180': 'c2_escrituracao_2',
  '5210': 'c2_maneabilidade_2',
  '5230': 'c2_tic',
  '5235': 'c2_gestao_contemp_1',
  '5255': 'c2_gestao_pessoas_1',
  '5280': 'c2_dir_adm_2',
  '5295': 'c2_dir_adm_disc_2',
  '5345': 'c2_dir_penal_2',
  '5360': 'c2_dir_penal_mil_2',
  '5370': 'c2_dir_proc_penal_1',
  '5380': 'c2_dir_proc_mil_1',
  '5400': 'c2_direcao_defensiva',
  '5425': 'c2_doutrina_po_2',
  '5450': 'c2_defesa_pessoal_2',
  '5460': 'c2_mpo_2',
  '5470': 'c2_mpo_2',
  '5485': 'c2_tiro_defensivo_2',
  '5505': 'c2_policia_choque',
  '5515': 'c2_policiamento_montado_2',
  '5525': 'c2_pop_2',
  '5555': 'c2_resgate',

  // 3º CFO (Asp 27 - Currículo Antigo)
  '6010': 'c3_criminalistica_1',
  '6020': 'c3_criminologia_1',
  '6035': 'c3_com_exp_3',
  '6060': 'c3_metodologia_2',
  '6085': 'c3_lingua_est_3',
  '6105': 'c3_ed_fisica_3',
  '6120': 'c3_medicina_legal',
  '6140': 'c3_chefia_lideranca_2',
  '6160': 'c3_ordem_unida_3',
  '6180': 'c3_escrituracao_3',
  '6210': 'c3_maneabilidade_3',
  '6220': 'c3_inteligencia_1',
  '6235': 'c3_gestao_contemp_2',
  '6240': 'c3_gestao_logistica',
  '6255': 'c3_gestao_pessoas_2',
  '6270': 'c3_dir_ambiental_1',
  '6280': 'c3_dir_adm_3',
  '6295': 'c3_dir_adm_disc_mil',
  '6320': 'c3_dir_transito_1',
  '6330': 'c3_dir_humanos_1',
  '6345': 'c3_dir_penal_3',
  '6360': 'c3_dir_penal_mil_3',
  '6370': 'c3_dir_proc_penal_2',
  '6380': 'c3_dir_proc_mil_2',
  '6410': 'c3_doutrina_comunitaria_1',
  '6425': 'c3_doutrina_po_3',
  '6450': 'c3_defesa_pessoal_3',
  '6465': 'c3_forca_tatica',
  '6470': 'c3_mpo_3',
  '6485': 'c3_tiro_defensivo_3',
  '6525': 'c3_pop_3',
  '6560': 'c3_defesa_civil',

  // 4º CFO (Asp 26)
  '7105': 'c4_ed_fisica_4',
  '7200': 'c4_tcc',
  '7235': 'c4_gestao_estrategica',
  '7485': 'c4_tiro_defensivo_4',
  '7600': 'c4_estagio_supervisionado'
};

// Aliases de nomes comuns do SGE para casar com a matriz curricular oficial
const ALIASES_DISCIPLINAS = [
  { match: 'LINGUA INGLESA', target: 'LINGUA ESTRANGEIRA' },
  { match: 'TECNOLOGIA DA INFORMACAO E COMUNICACOES', target: 'TECNOLOGIA DA INFORMACAO E COMUNICACAO' },
  { match: /\bCHEFIA E LIDERANCA I$/, target: 'CHEFIA E LIDERANCA' },
  { match: 'COMANDOS E EXERCIOS DE ORDEM UNIDA', target: 'COMANDOS E EXERCICIOS DE ORDEM UNIDA' },
  { match: 'PROCEDIMENTOS OPERACIONAL PADRAO', target: 'PROCEDIMENTO OPERACIONAL PADRAO' },
  { match: 'PROCEDIMENTOS OPERACIONAIS PADRAO', target: 'PROCEDIMENTO OPERACIONAL PADRAO' },
  { match: 'METODOLOGIA DE ENSINO DE TIRO DEFENSIVO NA PRESERVACAO DA VI', target: 'METODOLOGIA DE ENSINO DE TIRO DEFENSIVO NA PRESERV' }
];

/**
 * Converte valor textual de nota (ex: "7.700", "7,7", "8.900") para string formatada com vírgula "7,700"
 */
export function formatarNotaStr(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  const num = typeof valor === 'number' ? valor : parseFloat(String(valor).replace(',', '.'));
  if (isNaN(num)) return '';
  const clamped = Math.max(0, Math.min(10, num));
  return clamped.toFixed(3).replace('.', ',');
}

/**
 * Detecta a turma (CFO: 1, 2, 3 ou 4) a partir do texto copiado do SGE
 */
export function detectarTurmaSge(texto) {
  if (!texto || typeof texto !== 'string') return null;

  let score1 = 0;
  let score2 = 0;
  let score3 = 0;
  let score4 = 0;

  // 1. Contagem de códigos de 4 dígitos oficiais
  const codigos = texto.match(/\b([4567][0-9]{3})\b/g) || [];
  codigos.forEach(cod => {
    const primeiroDigito = cod[0];
    if (primeiroDigito === '4') score1 += 4;
    else if (primeiroDigito === '5') score2 += 4;
    else if (primeiroDigito === '6') score3 += 4;
    else if (primeiroDigito === '7') score4 += 4;
  });

  // 2. Palavras-chave curriculares exclusivas de cada ano
  const tNorm = normalizarNome(texto);

  // 1º CFO
  if (tNorm.includes('FILOSOFIA') || tNorm.includes('SOCIOLOGIA') || tNorm.includes('HISTORIA DA POLICIA MILITAR') || 
      tNorm.includes('LEGISLACAO POLICIAL MILITAR') || tNorm.includes('INTRODUCAO AO ESTUDO DO DIREITO')) {
    score1 += 6;
  }
  // 2º CFO
  if (tNorm.includes('DIDATICA') || tNorm.includes('RESGATE') || tNorm.includes('POLICIA DE CHOQUE') || 
      tNorm.includes('LOGICA') || tNorm.includes('DIRECAO POLICIAL PREVENTIVA')) {
    score2 += 6;
  }
  // 3º CFO
  if (tNorm.includes('CRIMINALISTICA') || tNorm.includes('CRIMINOLOGIA') || tNorm.includes('MEDICINA LEGAL') || 
      tNorm.includes('FORCA TATICA') || tNorm.includes('INTELIGENCIA POLICIAL') || tNorm.includes('DEFESA CIVIL')) {
    score3 += 6;
  }
  // 4º CFO
  if (tNorm.includes('TCC') || tNorm.includes('TRABALHO DE CONCLUSAO') || tNorm.includes('ESTAGIO OPERACIONAL')) {
    score4 += 6;
  }

  const maxScore = Math.max(score1, score2, score3, score4);
  if (maxScore < 3) return null;
  if (maxScore === score2) return 2;
  if (maxScore === score1) return 1;
  if (maxScore === score3) return 3;
  if (maxScore === score4) return 4;
  return null;
}

/**
 * Encontra a melhor matéria correspondente na lista da turma especificada
 */
export function encontrarMateriaCorrespondente(codSge, nomeSge, materiasTurma = []) {
  if (!Array.isArray(materiasTurma) || materiasTurma.length === 0) {
    return { materia: null, confianca: 'Não identificada' };
  }

  // 1. Tentar por código direto mapeado
  if (codSge && CODIGOS_SGE_MAP[codSge]) {
    const targetId = CODIGOS_SGE_MAP[codSge];
    const matchCod = materiasTurma.find(m => m.id === targetId);
    if (matchCod) return { materia: matchCod, confianca: '100% (Código SGE)' };
  }

  // 2. Normalizar nome do SGE e aplicar aliases
  let sgeNorm = normalizarNome(nomeSge);
  for (const alias of ALIASES_DISCIPLINAS) {
    if (alias.match instanceof RegExp) {
      sgeNorm = sgeNorm.replace(alias.match, alias.target);
    } else if (sgeNorm.includes(alias.match)) {
      sgeNorm = sgeNorm.replace(alias.match, alias.target);
    }
  }

  // Helper para normalizar também pequenos desvios históricos da matriz (ex: EXERCIOS vs EXERCICIOS)
  const normMatriz = (str) => normalizarNome(str).replace(/\bEXERCIOS\b/g, 'EXERCICIOS');

  // 3. Comparação exata por nome normalizado
  for (const m of materiasTurma) {
    const matNorm = normMatriz(m.nome);
    if (matNorm === sgeNorm) {
      return { materia: m, confianca: '100% (Nome Oficial)' };
    }
  }

  // 4. Comparação por contenção mútua (substring) respeitando numerais romanos
  const romanosSge = sgeNorm.match(/\b(I|II|III|IV)\b/g) || [];
  for (const m of materiasTurma) {
    const matNorm = normMatriz(m.nome);
    const romanosMat = matNorm.match(/\b(I|II|III|IV)\b/g) || [];

    // Se ambos tiverem numeral romano, eles devem ser idênticos
    if (romanosSge.length && romanosMat.length && romanosSge[0] !== romanosMat[0]) {
      continue;
    }

    if (matNorm.length > 5 && (sgeNorm.includes(matNorm) || matNorm.includes(sgeNorm))) {
      return { materia: m, confianca: 'Alta (Similaridade de Nome)' };
    }
  }

  // 5. Comparação por pontuação de palavras-chave
  const palavrasSge = sgeNorm.split(' ').filter(w => w.length > 2 && !['DOS', 'DAS', 'COM', 'PARA', 'DO', 'DA'].includes(w));
  let melhorMateria = null;
  let maxScore = 0;

  for (const m of materiasTurma) {
    const matNorm = normMatriz(m.nome);
    const palavrasMat = matNorm.split(' ').filter(w => w.length > 2);
    let score = 0;

    for (const p of palavrasSge) {
      if (palavrasMat.includes(p)) score += 2;
      else if (palavrasMat.some(pm => pm.startsWith(p) || p.startsWith(pm))) score += 1;
    }

    // Validação estrita de numerais romanos
    const romanosMat = matNorm.match(/\b(I|II|III|IV)\b/g) || [];
    if (romanosSge.length && romanosMat.length) {
      if (romanosSge[0] === romanosMat[0]) score += 4;
      else score -= 6; // Penaliza pesado anos diferentes (evita Dir Penal I x II)
    }

    if (score > maxScore && score >= 3) {
      maxScore = score;
      melhorMateria = m;
    }
  }

  if (melhorMateria) {
    return { materia: melhorMateria, confianca: 'Aproximada (Verificar)' };
  }

  return { materia: null, confianca: 'Não identificada' };
}

/**
 * Função principal de parsing universal do SGE:
 * - Extrai todas as matérias e notas do texto bruto.
 * - Constrói a lista COMPLETA da turma de destino (mesmo matérias que não vieram no texto!).
 * - Matérias ausentes preservam as notas atuais do cadete e são marcadas claramente.
 * - Matérias adicionais (fora da grade) são separadas em lista de conferência.
 * 
 * @param {string} textoBruto Texto copiado do SGE
 * @param {Array} gradeTurma Matriz curricular completa da turma de destino
 * @param {Object} notasAtuais Objeto de notas atuais do cadete (ex: { c2_didatica: { vc1: '9,000' } })
 */
export function parseSgeTexto(textoBruto, gradeTurma = [], notasAtuais = {}) {
  if (!textoBruto || typeof textoBruto !== 'string' || !textoBruto.trim()) {
    return {
      sucesso: false,
      mensagem: 'Nenhum texto informado para análise. Copie a tela de notas do SGE e cole no campo.',
      cabecalho: null,
      cfoDetectado: null,
      materiasGrade: [],
      materiasAdicionais: [],
      estatisticas: { totalGrade: gradeTurma.length, totalLidas: 0, totalAusentes: gradeTurma.length, totalNotas: 0 }
    };
  }

  const texto = textoBruto.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const cfoDetectado = detectarTurmaSge(texto);

  // 1. Extração de Metadados de Cabeçalho do Cadete (se presente)
  const cabecalho = {
    re: null,
    nome: null,
    cia: null,
    pelotao: null
  };

  const reMatch = texto.match(/RE:\s*([0-9\.\-]+)/i);
  if (reMatch) cabecalho.re = reMatch[1].trim();

  const alunoMatch = texto.match(/ALUNO:\s*([^C\n\r]+?)(?=\s*CIA:|\n|$)/i);
  if (alunoMatch) cabecalho.nome = alunoMatch[1].trim();

  const ciaMatch = texto.match(/CIA:\s*([0-9]+)/i);
  if (ciaMatch) cabecalho.cia = ciaMatch[1].trim();

  const pelMatch = texto.match(/PELOT[ÃA]O:\s*([0-9]+)/i);
  if (pelMatch) cabecalho.pelotao = pelMatch[1].trim();

  // 2. Extração de Itens Brutos do SGE
  const itensLidosSge = [];
  const codigosProcessados = new Set();

  // Estratégia A1: Tabela copiada diretamente do SGE (colunas separadas por TAB: Cód.\tDescrição\tVC1\tVC2\tVE1\tVE2\tVF1\tVF2\tMédia\tResultado)
  const linhasBrutas = texto.split('\n');
  let colIdx = { cod: 0, nome: 1, vc1: 2, vc2: 3, ve1: 4, ve2: 5, vf1: 6, vf2: 7 };
  let encontrouPorTabelaTab = false;

  for (const linhaRaw of linhasBrutas) {
    if (!linhaRaw.includes('\t')) continue;
    const cols = linhaRaw.split('\t').map(c => c.trim());
    const linhaNorm = normalizarNome(linhaRaw);

    // Detectar cabeçalho dinâmico do SGE caso a ordem das colunas varie
    if (linhaNorm.includes('COD') && (linhaNorm.includes('VC1') || linhaNorm.includes('DESCRICAO'))) {
      const findCol = (key) => cols.findIndex(c => {
        const cn = normalizarNome(c);
        return cn === key || cn.startsWith(`${key} `);
      });
      const iCod = cols.findIndex(c => normalizarNome(c).startsWith('COD'));
      const iDesc = cols.findIndex(c => {
        const cn = normalizarNome(c);
        return cn.includes('DESCRICAO') || cn.includes('DISCIPLINA') || cn.includes('MATERIA');
      });
      if (iCod !== -1 && iDesc !== -1) {
        const iVc1 = findCol('VC1');
        const iVc2 = findCol('VC2');
        const iVe1 = findCol('VE1');
        const iVe2 = findCol('VE2');
        const iVf1 = findCol('VF1');
        const iVf2 = findCol('VF2');
        colIdx = {
          cod: iCod,
          nome: iDesc,
          vc1: iVc1 !== -1 ? iVc1 : 2,
          vc2: iVc2 !== -1 ? iVc2 : 3,
          ve1: iVe1 !== -1 ? iVe1 : 4,
          ve2: iVe2 !== -1 ? iVe2 : 5,
          vf1: iVf1 !== -1 ? iVf1 : 6,
          vf2: iVf2 !== -1 ? iVf2 : 7
        };
      }
      continue;
    }

    const codRaw = (cols[colIdx.cod] || '').trim();
    const nomeRaw = (cols[colIdx.nome] || '').trim();
    if (!/^[45679][0-9]{3}$/.test(codRaw)) continue;

    // Ignorar linha de Nota de Conduta (cód. 9999) na grade de matérias intelectuais
    if (codRaw === '9999' || normalizarNome(nomeRaw) === 'NOTA DE CONDUTA') continue;
    if (codigosProcessados.has(codRaw)) continue;
    codigosProcessados.add(codRaw);
    encontrouPorTabelaTab = true;

    const extrairCampoTab = (idx) => {
      if (idx < 0 || idx >= cols.length) return '';
      const valBruto = cols[idx];
      if (!valBruto) return '';
      const m = valBruto.match(/([0-9]+(?:[\.\,][0-9]{1,3})?)/);
      if (!m) return '';
      const num = parseFloat(m[1].replace(',', '.'));
      if (isNaN(num) || num < 0 || num > 10) return '';
      return formatarNotaStr(num);
    };

    const vf1Val = extrairCampoTab(colIdx.vf1);
    const vf2Val = extrairCampoTab(colIdx.vf2);

    itensLidosSge.push({
      codSge: codRaw,
      nomeSge: nomeRaw,
      isTabular: true,
      notas: {
        vc1: extrairCampoTab(colIdx.vc1),
        vc2: extrairCampoTab(colIdx.vc2),
        ve1: extrairCampoTab(colIdx.ve1),
        ve2: extrairCampoTab(colIdx.ve2),
        vf: vf1Val || vf2Val || ''
      }
    });
  }

  // Estratégia A2: Detecção por blocos verticais com códigos numéricos (4000 a 7999, parando antes de 9999)
  const regexBlocoSge = /(?:^|\n)\s*([45679][0-9]{3})\s*\n+([A-ZÀ-Ú\s\d\-]{3,80})\n+([\s\S]*?)(?=(?:\n\s*[45679][0-9]{3}\s*\n)|(?:Av\.\s*Água\s*Fria)|$)/g;
  const temColunaMediaSge = /\bM[ée]dia\b/i.test(texto) || /Sistema de Gerenciamento Educacional/i.test(texto) || /Classifica[çc][ãa]o\s*\/\s*M[ée]d/i.test(texto);
  let matchBloco;
  let encontrouPorBloco = false;

  if (!encontrouPorTabelaTab) {
    while ((matchBloco = regexBlocoSge.exec(texto)) !== null) {
      encontrouPorBloco = true;
      const codSge = matchBloco[1].trim();
      const nomeSge = matchBloco[2].trim();
      const conteudoNotas = matchBloco[3].trim();

      // Ignorar Nota de Conduta (cód. 9999) pois está divergente no SGE da Administração
      if (codSge === '9999' || normalizarNome(nomeSge) === 'NOTA DE CONDUTA') continue;
      if (codigosProcessados.has(codSge)) continue;
      codigosProcessados.add(codSge);

      const notasObj = {
        vc1: '',
        vc2: '',
        ve1: '',
        ve2: '',
        vf: ''
      };

      // Extrair notas por links oficiais do SGE (ex: [7.700](...&tipo=VC1...))
      const regexLink = /\[([0-9]+(?:[\.\,][0-9]+)?)\]\([^\)]*tipo=([A-Z0-9]+)[^\)]*\)/gi;
      let matchLink;
      let teveLink = false;

      while ((matchLink = regexLink.exec(conteudoNotas)) !== null) {
        teveLink = true;
        const valStr = formatarNotaStr(matchLink[1]);
        const tipo = matchLink[2].toUpperCase();

        if (tipo === 'VC1') notasObj.vc1 = valStr;
        else if (tipo === 'VC2') notasObj.vc2 = valStr;
        else if (tipo === 'VE1') notasObj.ve1 = valStr;
        else if (tipo === 'VE2') notasObj.ve2 = valStr;
        else if (tipo === 'VF1' || tipo === 'VF2' || tipo === 'VF') notasObj.vf = valStr;
      }

      // Se não encontrou links (cópia em texto puro no Ctrl+A), capturar decimais ignorando a coluna final Média
      if (!teveLink) {
        const regexNumeros = /\b([0-9]+(?:[\.\,][0-9]{1,3}))\b/g;
        const numerosBrutos = [];
        let mNum;
        while ((mNum = regexNumeros.exec(conteudoNotas)) !== null) {
          const parsed = parseFloat(mNum[1].replace(',', '.'));
          if (!isNaN(parsed) && parsed >= 0 && parsed <= 10.0) {
            numerosBrutos.push(mNum[1]);
          }
        }

        // Remove coluna final de Média do SGE (seja 0.000 ou média calculada pelo SGE)
        let avaliacoes = [...numerosBrutos];
        if (avaliacoes.length > 0) {
          const ultima = parseFloat(avaliacoes[avaliacoes.length - 1].replace(',', '.'));
          if (ultima <= 0.001 || (temColunaMediaSge && avaliacoes.length >= 2)) {
            avaliacoes = avaliacoes.slice(0, -1);
          }
        }

        // Filtrar eventuais zeros residuais
        const notasValidas = avaliacoes.filter(n => parseFloat(n.replace(',', '.')) > 0.001);
        const matchMat = encontrarMateriaCorrespondente(codSge, nomeSge, gradeTurma);
        const matRef = matchMat?.materia;
        const isMatEF = Boolean(matRef?.isEF || matRef?.tipo === 'EF' || matRef?.id === 'c2_ed_fisica_2');

        if (isMatEF) {
          if (notasValidas.length >= 1) notasObj.vc1 = formatarNotaStr(notasValidas[0]);
          if (notasValidas.length >= 2) notasObj.vc2 = formatarNotaStr(notasValidas[1]);
          if (notasValidas.length >= 3) notasObj.ve1 = formatarNotaStr(notasValidas[2]);
          if (notasValidas.length >= 4) notasObj.ve2 = formatarNotaStr(notasValidas[3]);
          if (notasValidas.length >= 5) notasObj.vf = formatarNotaStr(notasValidas[4]);
        } else if (matRef?.tipo === '2VC') {
          if (notasValidas.length >= 1) notasObj.vc1 = formatarNotaStr(notasValidas[0]);
          if (notasValidas.length >= 2) notasObj.vc2 = formatarNotaStr(notasValidas[1]);
          if (notasValidas.length >= 3) notasObj.vf = formatarNotaStr(notasValidas[2]);
        } else {
          if (notasValidas.length >= 1) notasObj.vc1 = formatarNotaStr(notasValidas[0]);
          if (notasValidas.length >= 2) notasObj.ve1 = formatarNotaStr(notasValidas[1]);
          if (notasValidas.length >= 3) notasObj.vf = formatarNotaStr(notasValidas[2]);
        }
      }

      itensLidosSge.push({
        codSge,
        nomeSge,
        notas: notasObj
      });
    }
  }

  // Estratégia B (Fallback Linha a Linha): caso o texto não tenha TABS nem quebras de bloco
  if ((!encontrouPorTabelaTab && !encontrouPorBloco) || itensLidosSge.length === 0) {
    const linhas = texto.split('\n').map(l => l.trim()).filter(Boolean);
    for (let idx = 0; idx < linhas.length; idx++) {
      const linha = linhas[idx];
      const matchCodNome = linha.match(/^([4567][0-9]{3})\s+([A-ZÀ-Úa-zà-ú0-9\s\-\.\(\)\/]+?)(?=\s+[0-9]+[\.\,][0-9]{1,3}|$)/);
      const codSge = matchCodNome ? matchCodNome[1] : null;
      const nomeBruto = matchCodNome ? matchCodNome[2].trim() : linha.replace(/[0-9]+[\.\,][0-9]{1,3}/g, '').trim();

      if (!nomeBruto || normalizarNome(nomeBruto) === 'NOTA DE CONDUTA') continue;

      const match = encontrarMateriaCorrespondente(codSge, nomeBruto, gradeTurma);
      if (!match.materia) continue;
      if (codSge && codigosProcessados.has(codSge)) continue;

      const trechoBusca = /\b[0-9]+[\.\,][0-9]{1,3}\b/.test(linha)
        ? linha
        : linhas.slice(idx, idx + 4).join(' ');

      const regexNums = /\b([0-9]+(?:[\.\,][0-9]{1,3}))\b/g;
      const nums = [];
      let mN;
      while ((mN = regexNums.exec(trechoBusca)) !== null) {
        const val = parseFloat(mN[1].replace(',', '.'));
        if (val > 0.001 && val <= 10.0) nums.push(mN[1]);
      }

      if (nums.length > 0) {
        if (codSge) codigosProcessados.add(codSge);
        itensLidosSge.push({
          codSge: codSge || 'Auto',
          nomeSge: nomeBruto,
          notas: {
            vc1: formatarNotaStr(nums[0]),
            vc2: nums.length > 1 && (match.materia.tipo === '2VC' || match.materia.tipo === 'EF' || match.materia.isEF) ? formatarNotaStr(nums[1]) : '',
            ve1: nums.length > 1 && match.materia.tipo === 'VC_VE' ? formatarNotaStr(nums[1]) : (nums.length > 2 ? formatarNotaStr(nums[2]) : ''),
            ve2: nums.length > 3 ? formatarNotaStr(nums[3]) : '',
            vf: ''
          }
        });
      }
    }
  }

  // 3. Cruzamento com a Grade Completa da Turma Selecionada
  const correspondenciasMap = new Map();
  const itensNaoMapeados = [];

  itensLidosSge.forEach(item => {
    const match = encontrarMateriaCorrespondente(item.codSge, item.nomeSge, gradeTurma);
    if (match.materia && !correspondenciasMap.has(match.materia.id)) {
      correspondenciasMap.set(match.materia.id, {
        item,
        confianca: match.confianca
      });
    } else {
      itensNaoMapeados.push(item);
    }
  });

  // 4. Montagem da Lista Completa de Disciplinas da Grade (INFALÍVEL: com ou sem SGE)
  let totalNotasLidas = 0;
  const materiasGrade = gradeTurma.map(materia => {
    const notasCadeteAtuais = notasAtuais[materia.id] || {};
    const matchSge = correspondenciasMap.get(materia.id);

    if (matchSge) {
      // DISCIPLINA VEIO NO TEXTO DO SGE
      const { item, confianca } = matchSge;
      const notasSge = { ...item.notas };
      const isEF = Boolean(materia.isEF || materia.tipo === 'EF' || materia.id === 'c2_ed_fisica_2');

      // Composição semestral oficial de Educação Física: (2×VC + 1×VE) ÷ 3 em cada semestre
      const efExtra = {};
      if (isEF) {
        const parseNum = v => {
          if (!v) return null;
          const n = parseFloat(String(v).replace(',', '.'));
          return isNaN(n) ? null : n;
        };
        const vc1Raw = parseNum(notasSge.vc1);
        const ve1Raw = parseNum(notasSge.ve1);
        const vc2Raw = parseNum(notasSge.vc2);
        const ve2Raw = parseNum(notasSge.ve2);

        if (vc1Raw !== null && ve1Raw !== null) {
          efExtra.ef_sem1_vc = notasSge.vc1;
          efExtra.ef_sem1_ve = notasSge.ve1;
          notasSge.vc1 = formatarNotaStr((2 * vc1Raw + ve1Raw) / 3);
        } else if (vc1Raw !== null) {
          efExtra.ef_sem1_vc = notasSge.vc1;
        }

        if (vc2Raw !== null && ve2Raw !== null) {
          efExtra.ef_sem2_vc = notasSge.vc2;
          efExtra.ef_sem2_ve = notasSge.ve2;
          notasSge.vc2 = formatarNotaStr((2 * vc2Raw + ve2Raw) / 3);
        } else if (vc2Raw !== null) {
          efExtra.ef_sem2_vc = notasSge.vc2;
        }
      } else if (materia.tipo === '2VC' && !notasSge.vc2 && notasSge.ve1) {
        // Ajuste inteligente: se matéria é 2VC e veio ve1, redireciona para vc2
        notasSge.vc2 = notasSge.ve1;
        notasSge.ve1 = '';
      } else if (materia.tipo === 'PRATICA_1VC') {
        notasSge.ve1 = '';
        notasSge.ve2 = '';
      }

      // Preserva nota atual se campo específico não veio no SGE
      const notasFinais = {
        vc1: notasSge.vc1 || notasCadeteAtuais.vc1 || notasCadeteAtuais.taf1 || '',
        vc2: notasSge.vc2 || notasCadeteAtuais.vc2 || notasCadeteAtuais.taf2 || '',
        ve1: isEF ? '' : (notasSge.ve1 || notasCadeteAtuais.ve1 || ''),
        ve2: isEF ? '' : (notasSge.ve2 || notasCadeteAtuais.ve2 || ''),
        vf: notasSge.vf || notasCadeteAtuais.vf || '',
        ...(efExtra.ef_sem1_vc || notasCadeteAtuais.ef_sem1_vc ? { ef_sem1_vc: efExtra.ef_sem1_vc || notasCadeteAtuais.ef_sem1_vc } : {}),
        ...(efExtra.ef_sem1_ve || notasCadeteAtuais.ef_sem1_ve ? { ef_sem1_ve: efExtra.ef_sem1_ve || notasCadeteAtuais.ef_sem1_ve } : {}),
        ...(efExtra.ef_sem2_vc || notasCadeteAtuais.ef_sem2_vc ? { ef_sem2_vc: efExtra.ef_sem2_vc || notasCadeteAtuais.ef_sem2_vc } : {}),
        ...(efExtra.ef_sem2_ve || notasCadeteAtuais.ef_sem2_ve ? { ef_sem2_ve: efExtra.ef_sem2_ve || notasCadeteAtuais.ef_sem2_ve } : {})
      };

      if (notasSge.vc1) totalNotasLidas++;
      if (notasSge.vc2) totalNotasLidas++;
      if (notasSge.ve1) totalNotasLidas++;
      if (notasSge.ve2) totalNotasLidas++;
      if (notasSge.vf) totalNotasLidas++;

      return {
        id: materia.id,
        nome: materia.nome,
        ch: materia.ch,
        tipo: materia.tipo,
        isEF,
        codSge: item.codSge,
        nomeSge: item.nomeSge,
        veioNoSge: true,
        statusSge: 'lida',
        statusLabel: '✓ Lida do SGE',
        confianca,
        notas: notasFinais,
        notaTotalPrevia: calcularMediaPrevia(materia, notasFinais)
      };
    } else {
      // DISCIPLINA NÃO VEIO NO TEXTO DO SGE (Mantém nota atual do cadete com total segurança)
      const notasFinais = {
        vc1: notasCadeteAtuais.vc1 || notasCadeteAtuais.taf1 || '',
        vc2: notasCadeteAtuais.vc2 || notasCadeteAtuais.taf2 || '',
        ve1: notasCadeteAtuais.ve1 || '',
        ve2: notasCadeteAtuais.ve2 || '',
        vf: notasCadeteAtuais.vf || ''
      };

      return {
        id: materia.id,
        nome: materia.nome,
        ch: materia.ch,
        tipo: materia.tipo,
        isEF: Boolean(materia.isEF || materia.tipo === 'EF' || materia.id === 'c2_ed_fisica_2'),
        codSge: '—',
        nomeSge: '—',
        veioNoSge: false,
        statusSge: 'ausente',
        statusLabel: '⚠️ Não veio no SGE (Mantendo nota atual)',
        confianca: 'Ausente no texto colado',
        notas: notasFinais,
        notaTotalPrevia: calcularMediaPrevia(materia, notasFinais)
      };
    }
  });

  // 5. Matérias Adicionais Encontradas no SGE (fora da grade selecionada)
  const materiasAdicionais = itensNaoMapeados.map(item => {
    return {
      id: `sge_extra_${item.codSge}`,
      nome: item.nomeSge,
      ch: 36,
      tipo: 'VC_VE',
      codSge: item.codSge,
      nomeSge: item.nomeSge,
      veioNoSge: true,
      statusSge: 'adicional',
      statusLabel: '➕ Fora da grade da turma',
      confianca: 'Disciplina adicional',
      notas: item.notas,
      notaTotalPrevia: calcularMediaPrevia({ tipo: 'VC_VE' }, item.notas)
    };
  });

  const totalLidas = materiasGrade.filter(m => m.veioNoSge).length;
  const totalAusentes = materiasGrade.filter(m => !m.veioNoSge).length;

  return {
    sucesso: true,
    mensagem: totalLidas > 0
      ? `Foram lidas ${totalLidas} disciplinas do SGE (${totalNotasLidas} notas). ${totalAusentes > 0 ? `${totalAusentes} disciplinas da turma não vieram no texto e tiveram suas notas atuais preservadas.` : 'Todas as matérias da grade foram encontradas!'}`
      : 'Nenhuma disciplina bateu diretamente com esta turma. Verifique a turma selecionada ou confira o texto colado.',
    cabecalho,
    cfoDetectado,
    materiasGrade,
    materiasAdicionais,
    estatisticas: {
      totalGrade: materiasGrade.length,
      totalLidas,
      totalAusentes,
      totalAdicionais: materiasAdicionais.length,
      totalNotas: totalNotasLidas
    }
  };
}

/**
 * Cálculo rápido de média prévia para conferência imediata do cadete na tela de ratificação
 */
export function calcularMediaPrevia(materia, notas) {
  if (!materia || !notas) return null;
  const p = v => {
    if (!v) return null;
    const n = parseFloat(String(v).replace(',', '.'));
    return isNaN(n) ? null : n;
  };

  const vc1 = p(notas.vc1);
  const vc2 = p(notas.vc2);
  const ve1 = p(notas.ve1);
  const vf = p(notas.vf);

  let mf = null;
  if (materia.tipo === 'PRATICA_1VC') {
    mf = vc1;
  } else if (materia.tipo === 'VC_VE') {
    if (vc1 !== null && ve1 !== null) mf = (vc1 * 2 + ve1) / 3;
    else if (vc1 !== null) mf = vc1;
  } else if (materia.tipo === '2VC' || materia.tipo === 'EF') {
    if (vc1 !== null && vc2 !== null) mf = (vc1 + vc2) / 2;
    else if (vc1 !== null) mf = vc1;
    else if (vc2 !== null) mf = vc2;
  }

  if (mf !== null && vf !== null) {
    mf = (mf * 3 + vf) / 4;
  }

  return mf !== null ? mf.toFixed(3).replace('.', ',') : '—';
}
