// src/mini_apps/classificacao/constants/curriculos.js
/**
 * Definições Oficiais dos Currículos e Matérias da APMBB
 * Tipos de Matéria:
 * - 'PRATICA_1VC': Apenas 1 VC (Defesa Pessoal, Menor Potencial Ofensivo, etc.)
 * - 'VC_VE': Carga horária <= 45h (1 VC com peso 2 + 1 VE com peso 1) / 3
 * - '2VC': Carga horária > 45h (VC1 + VC2) / 2
 * - 'EF': Educação Física Semestral ((2*VC1 + VE1)/3 + (2*VC2 + VE2)/3) / 2
 */

export const TIPOS_MATERIA = {
  PRATICA_1VC: { id: 'PRATICA_1VC', label: 'Prática (1 VC)', desc: 'Exclusivamente Prática (1 VC apenas)' },
  VC_VE: { id: 'VC_VE', label: 'Teórica ≤ 45h (1 VC + 1 VE)', desc: '1 VC (peso 2) + 1 VE (peso 1)' },
  '2VC': { id: '2VC', label: 'Teórica > 45h (2 VCs)', desc: 'VC1 + VC2 (média simples)' },
  EF: { id: 'EF', label: 'Educação Física', desc: 'Avaliação semestral TAF' }
};

export const TURMAS_DISPONIVEIS = [
  { id: '2026', anoFormatura: 2026, nome: 'Asp 26 (4º Ano)', cfoAtual: 4, curriculo: 'antigo', anosFixados: [1, 2, 3] },
  { id: '2027', anoFormatura: 2027, nome: 'Asp 27 (3º Ano)', cfoAtual: 3, curriculo: 'antigo', anosFixados: [1, 2] },
  { id: '2028', anoFormatura: 2028, nome: 'Asp 28 (2º Ano)', cfoAtual: 2, curriculo: 'antigo', anosFixados: [1] },
  { id: '2029', anoFormatura: 2029, nome: 'Asp 29 (1º Ano)', cfoAtual: 1, curriculo: 'novo', anosFixados: [] }
];

// 1º CFO - Currículo Novo (Aspirantes 2029) - 26 matérias
export const MATERIAS_1CFO_NOVO = [
  { id: 'c1_com_exp_1', nome: 'COMUNICAÇÃO E EXPRESSÃO I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_filosofia', nome: 'FILOSOFIA', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_sociologia', nome: 'SOCIOLOGIA', ch: 18, tipo: 'VC_VE' },
  { id: 'c1_lingua_est_1', nome: 'LÍNGUA ESTRANGEIRA I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_ed_fisica_1', nome: 'EDUCAÇÃO FÍSICA I', ch: 144, tipo: 'EF' },
  { id: 'c1_ordem_unida_1', nome: 'COMANDOS E EXERCÍCIOS DE ORDEM UNIDA I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_escrituracao_1', nome: 'ESCRITURAÇÃO PROFISSIONAL I', ch: 18, tipo: 'VC_VE' },
  { id: 'c1_etica', nome: 'ÉTICA PROFISSIONAL', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_historia_pm', nome: 'HISTÓRIA DA POLICIA MILITAR', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_legislacao_pm', nome: 'LEGISLAÇÃO POLICIAL-MILITAR', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_maneabilidade_1', nome: 'MANEABILIDADE I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_dir_adm_1', nome: 'DIREITO ADMINISTRATIVO I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_dir_adm_disc_1', nome: 'DIREITO ADM DISC MIL I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_dir_civil_1', nome: 'DIREITO CIVIL I', ch: 54, tipo: '2VC' },
  { id: 'c1_dir_const', nome: 'DIREITO CONSTITUCIONAL', ch: 40, tipo: 'VC_VE' },
  { id: 'c1_dir_penal_1', nome: 'DIREITO PENAL I', ch: 70, tipo: '2VC' },
  { id: 'c1_dir_penal_mil_1', nome: 'DIREITO PENAL MILITAR I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_dir_proc_penal_1', nome: 'DIREITO PROCESSUAL PENAL I', ch: 40, tipo: 'VC_VE' },
  { id: 'c1_dir_proc_penal_mil_1', nome: 'DIREITO PROCESSUAL PENAL MILITAR I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_intro_dir', nome: 'INTRODUÇÃO AO ESTUDO DO DIREITO', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_doutrina_po_1', nome: 'DOUTRINA DE POLÍCIA OSTENSIVA I', ch: 36, tipo: 'VC_VE' },
  { id: 'c1_defesa_pessoal_1', nome: 'DEFESA PESSOAL I', ch: 18, tipo: 'PRATICA_1VC' },
  { id: 'c1_mpo_1', nome: 'MENOR POTENCIAL OFENSIVO I', ch: 18, tipo: 'PRATICA_1VC' },
  { id: 'c1_tiro_defensivo_1', nome: 'METODOLOGIA DE ENSINO DE TIRO DEFENSIVO NA PRESERV', ch: 90, tipo: '2VC' },
  { id: 'c1_policiamento_montado_1', nome: 'POLICIAMENTO MONTADO I', ch: 72, tipo: '2VC' },
  { id: 'c1_pop_1', nome: 'PROCEDIMENTOS OPERACIONAL PADRÃO I', ch: 108, tipo: '2VC' }
];

// 2º CFO - Currículo Antigo (Aspirantes 2028) - 29 matérias
export const MATERIAS_2CFO_ANTIGO = [
  { id: 'c2_com_exp_2', nome: 'COMUNICAÇÃO E EXPRESSÃO II', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_didatica', nome: 'DIDÁTICA', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_logica', nome: 'LÓGICA', ch: 18, tipo: 'VC_VE' },
  { id: 'c2_metodologia_1', nome: 'METODOLOGIA CIENTIFICA I', ch: 12, tipo: 'VC_VE' },
  { id: 'c2_psicologia', nome: 'PSICOLOGIA', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_lingua_est_2', nome: 'LINGUA ESTRANGEIRA II', ch: 72, tipo: '2VC' },
  { id: 'c2_ed_fisica_2', nome: 'EDUCAÇÃO FÍSICA', ch: 162, tipo: 'EF' },
  { id: 'c2_chefia_lideranca', nome: 'CHEFIA E LIDERANÇA', ch: 18, tipo: 'VC_VE' },
  { id: 'c2_ordem_unida_2', nome: 'COMANDOS E EXERCÍCIOS DE ORDEM UNIDA II', ch: 54, tipo: '2VC' },
  { id: 'c2_escrituracao_2', nome: 'ESCRITURAÇÃO PROFISSIONAL II', ch: 18, tipo: 'VC_VE' },
  { id: 'c2_maneabilidade_2', nome: 'MANEABILIDADE II', ch: 36, tipo: 'PRATICA_1VC' },
  { id: 'c2_tic', nome: 'TECNOLOGIA DA INFORMAÇÃO E COMUNICAÇÃO', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_gestao_contemp_1', nome: 'GESTÃO CONTEMPORÂNEA I', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_gestao_pessoas_1', nome: 'GESTÃO DE PESSOAS I', ch: 18, tipo: 'VC_VE' },
  { id: 'c2_dir_adm_2', nome: 'DIREITO ADMINISTRATIVO II', ch: 54, tipo: '2VC' },
  { id: 'c2_dir_adm_disc_2', nome: 'DIREITO ADMINISTRATIVO DISCIPLINAR MILITAR II', ch: 54, tipo: '2VC' },
  { id: 'c2_dir_penal_2', nome: 'DIREITO PENAL II', ch: 108, tipo: '2VC' },
  { id: 'c2_dir_penal_mil_2', nome: 'DIREITO PENAL MILITAR II', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_dir_proc_penal_1', nome: 'DIREITO PROCESSUAL PENAL I', ch: 72, tipo: '2VC' },
  { id: 'c2_dir_proc_mil_1', nome: 'DIREITO PROCESSUAL MILITAR I', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_direcao_defensiva', nome: 'DIREÇÃO POLICIAL PREVENTIVA DE VIATURAS', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_doutrina_po_2', nome: 'DOUTRINA DE POLÍCIA OSTENSIVA II', ch: 36, tipo: 'VC_VE' },
  { id: 'c2_defesa_pessoal_2', nome: 'DEFESA PESSOAL II', ch: 18, tipo: 'PRATICA_1VC' },
  { id: 'c2_mpo_2', nome: 'MENOR POTENCIAL OFENSIVO II', ch: 18, tipo: 'PRATICA_1VC' },
  { id: 'c2_tiro_defensivo_2', nome: 'METODOLOGIA DE ENSINO DE TIRO DEFENSIVO NA PRESERV', ch: 90, tipo: '2VC' },
  { id: 'c2_policia_choque', nome: 'POLÍCIA DE CHOQUE', ch: 72, tipo: '2VC' },
  { id: 'c2_policiamento_montado_2', nome: 'POLICIAMENTO MONTADO II', ch: 36, tipo: 'PRATICA_1VC' },
  { id: 'c2_pop_2', nome: 'PROCEDIMENTO OPERACIONAL PADRÃO II', ch: 108, tipo: '2VC' },
  { id: 'c2_resgate', nome: 'RESGATE', ch: 36, tipo: 'VC_VE' }
];

// 3º CFO - Currículo Antigo (Aspirantes 2027) - 32 matérias
export const MATERIAS_3CFO_ANTIGO = [
  { id: 'c3_criminalistica_1', nome: 'CRIMINALÍSTICA I', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_criminologia_1', nome: 'CRIMINOLOGIA I', ch: 18, tipo: 'VC_VE' },
  { id: 'c3_com_exp_3', nome: 'COMUNICAÇÃO E EXPRESSÃO III', ch: 18, tipo: 'VC_VE' },
  { id: 'c3_metodologia_2', nome: 'METODOLOGIA CIENTÍFICA II', ch: 10, tipo: 'VC_VE' },
  { id: 'c3_lingua_est_3', nome: 'LÍNGUA ESTRANGEIRA III', ch: 72, tipo: '2VC' },
  { id: 'c3_ed_fisica_3', nome: 'EDUCAÇÃO FÍSICA III', ch: 144, tipo: 'EF' },
  { id: 'c3_medicina_legal', nome: 'MEDICINA LEGAL', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_chefia_lideranca_2', nome: 'CHEFIA E LIDERANÇA II', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_ordem_unida_3', nome: 'COMANDOS E EXERCÍCIOS DE ORDEM UNIDA III', ch: 54, tipo: '2VC' },
  { id: 'c3_escrituracao_3', nome: 'ESCRITURAÇÃO PROFISSIONAL III', ch: 18, tipo: 'VC_VE' },
  { id: 'c3_maneabilidade_3', nome: 'MANEABILIDADE III', ch: 18, tipo: 'VC_VE' },
  { id: 'c3_inteligencia_1', nome: 'INTELIGÊNCIA POLICIAL I', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_gestao_contemp_2', nome: 'GESTÃO CONTEMPORÂNEA II', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_gestao_logistica', nome: 'GESTÃO DE LOGÍSTICA', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_gestao_pessoas_2', nome: 'GESTÃO DE PESSOAS II', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_dir_ambiental_1', nome: 'DIREITO AMBIENTAL I', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_dir_adm_3', nome: 'DIREITO ADMINISTRATIVO III', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_dir_adm_disc_mil', nome: 'DIREITO ADMINISTRATIVO DISCIPLINAR MILITAR', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_dir_transito_1', nome: 'DIREITO DE TRÂNSITO I', ch: 54, tipo: '2VC' },
  { id: 'c3_dir_humanos_1', nome: 'DIREITO HUMANOS E AÇÕES AFIRMATIVAS I', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_dir_penal_3', nome: 'DIREITO PENAL III', ch: 108, tipo: '2VC' },
  { id: 'c3_dir_penal_mil_3', nome: 'DIREITO PENAL MILITAR III', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_dir_proc_penal_2', nome: 'DIREITO PROCESSUAL PENAL II', ch: 72, tipo: '2VC' },
  { id: 'c3_dir_proc_mil_2', nome: 'DIREITO PROCESSUAL MILITAR II', ch: 60, tipo: '2VC' },
  { id: 'c3_doutrina_comunitaria_1', nome: 'DOUTRINA DE POLÍCIA COMUNITÁRIA I', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_doutrina_po_3', nome: 'DOUTRINA DE POLÍCIA OSTENSIVA III', ch: 36, tipo: 'VC_VE' },
  { id: 'c3_defesa_pessoal_3', nome: 'DEFESA PESSOAL III', ch: 18, tipo: 'PRATICA_1VC' },
  { id: 'c3_forca_tatica', nome: 'FORÇA TÁTICA', ch: 30, tipo: 'VC_VE' },
  { id: 'c3_mpo_3', nome: 'MENOR POTENCIAL OFENSIVO III', ch: 18, tipo: 'PRATICA_1VC' },
  { id: 'c3_tiro_defensivo_3', nome: 'METODOLOGIA DE ENSINO DE TIRO DEFENSIVO NA PRESER', ch: 90, tipo: '2VC' },
  { id: 'c3_pop_3', nome: 'PROCEDIMENTO OPERACIONAL PADRÃO III', ch: 108, tipo: '2VC' },
  { id: 'c3_defesa_civil', nome: 'DOUTRINA DE DEFESA CIVIL', ch: 18, tipo: 'VC_VE' }
];

// 4º CFO - Base
export const MATERIAS_4CFO_PADRAO = [
  { id: 'c4_ed_fisica_4', nome: 'EDUCAÇÃO FÍSICA IV', ch: 144, tipo: 'EF' },
  { id: 'c4_tcc', nome: 'TRABALHO DE CONCLUSÃO DE CURSO', ch: 72, tipo: '2VC' },
  { id: 'c4_gestao_estrategica', nome: 'GESTÃO ESTRATÉGICA EM POLÍCIA OSTENSIVA', ch: 54, tipo: '2VC' },
  { id: 'c4_tiro_defensivo_4', nome: 'METODOLOGIA DE TIRO DEFENSIVO IV', ch: 72, tipo: '2VC' },
  { id: 'c4_estagio_supervisionado', nome: 'ESTÁGIO OPERACIONAL SUPERVISIONADO', ch: 90, tipo: '2VC' }
];

export const MESES_CONDUTA = [
  { id: 'mes_01', nome: 'Janeiro', abrev: 'Jan' },
  { id: 'mes_02', nome: 'Fevereiro', abrev: 'Fev' },
  { id: 'mes_03', nome: 'Março', abrev: 'Mar' },
  { id: 'mes_04', nome: 'Abril', abrev: 'Abr' },
  { id: 'mes_05', nome: 'Maio', abrev: 'Mai' },
  { id: 'mes_06', nome: 'Junho', abrev: 'Jun' },
  { id: 'mes_07', nome: 'Julho', abrev: 'Jul' },
  { id: 'mes_08', nome: 'Agosto', abrev: 'Ago' },
  { id: 'mes_09', nome: 'Setembro', abrev: 'Set' },
  { id: 'mes_10', nome: 'Outubro', abrev: 'Out' },
  { id: 'mes_11', nome: 'Novembro', abrev: 'Nov' },
  { id: 'mes_12', nome: 'Dezembro', abrev: 'Dez' }
];

export function obterGradePadrao(cfo, curriculo = 'antigo') {
  const cfoNum = parseInt(cfo, 10);
  if (cfoNum === 1) return MATERIAS_1CFO_NOVO;
  if (cfoNum === 2) return MATERIAS_2CFO_ANTIGO;
  if (cfoNum === 3) return MATERIAS_3CFO_ANTIGO;
  return MATERIAS_4CFO_PADRAO;
}
