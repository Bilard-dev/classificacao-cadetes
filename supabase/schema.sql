-- ============================================================================
-- SCHEMA PROVISÓRIO SUPABASE — CONFERÊNCIA DE NOTAS 2º CFO (ASPIRANTES 2028)
-- ============================================================================
-- Cole e execute este script no SQL Editor do seu projeto Supabase.
-- Leva menos de 10 segundos para deixar tudo pronto.

-- 1. Lista oficial dos Aspirantes 2028 + Notas divulgadas pela Administração
CREATE TABLE IF NOT EXISTS public.cadetes_asp28 (
  re TEXT PRIMARY KEY, -- Formato padrão: 123456-7 ou 123456-A
  qra TEXT,
  nome_completo TEXT NOT NULL,
  cia TEXT DEFAULT '2º CFO',
  nota_admin_2cfo NUMERIC(6,3),
  classificacao_admin_2cfo INTEGER,
  nota_1cfo NUMERIC(6,3),
  classificacao_1cfo INTEGER,
  atualizado_em TIMESTAMPTZ DEFAULT now()
);

-- 2. Notas individuais preenchidas/importadas do SGE por cada cadete (2º CFO)
CREATE TABLE IF NOT EXISTS public.notas_cadete_2cfo (
  re TEXT PRIMARY KEY,
  qra TEXT,
  nome_completo TEXT,
  notas_disciplinas JSONB NOT NULL DEFAULT '{}'::jsonb,
  condutas_meses JSONB NOT NULL DEFAULT '[]'::jsonb,
  materias_preenchidas INTEGER NOT NULL DEFAULT 0,
  meses_conduta INTEGER NOT NULL DEFAULT 0,
  nota_admin_informada NUMERIC(6,3),
  nota_calculada_p2 NUMERIC(6,3),
  nota_calculada_p1 NUMERIC(6,3),
  nota_calculada_2cfo NUMERIC(6,3),
  diferenca NUMERIC(6,3),
  status_conferencia TEXT DEFAULT 'pendente',
  ultima_sincronizacao_sge TIMESTAMPTZ,
  atualizado_em TIMESTAMPTZ DEFAULT now()
);

-- 3. Registro de conferências concluídas e divergências apontadas pelos cadetes
CREATE TABLE IF NOT EXISTS public.conferencias_divergencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  re TEXT NOT NULL,
  nome_completo TEXT NOT NULL,
  nota_admin_2cfo NUMERIC(6,3),
  nota_calculada_2cfo NUMERIC(6,3),
  nota_p2 NUMERIC(6,3),
  nota_p1 NUMERIC(6,3),
  diferenca NUMERIC(6,3),
  status TEXT NOT NULL DEFAULT 'divergencia', -- 'conferido_ok' | 'divergencia'
  justificativa TEXT,
  codigo_comprovante TEXT,
  criado_em TIMESTAMPTZ DEFAULT now()
);

-- Índices úteis para consulta rápida
CREATE INDEX IF NOT EXISTS idx_conf_re ON public.conferencias_divergencias (re);
CREATE INDEX IF NOT EXISTS idx_conf_status ON public.conferencias_divergencias (status);

-- RLS (Row Level Security) — Configuração simples para operação provisória
ALTER TABLE public.cadetes_asp28 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notas_cadete_2cfo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conferencias_divergencias ENABLE ROW LEVEL SECURITY;

-- Políticas permissivas para site estático provisório via anon key
DROP POLICY IF EXISTS "Leitura publica cadetes_asp28" ON public.cadetes_asp28;
CREATE POLICY "Leitura publica cadetes_asp28" ON public.cadetes_asp28
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Escrita admin cadetes_asp28" ON public.cadetes_asp28;
CREATE POLICY "Escrita admin cadetes_asp28" ON public.cadetes_asp28
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso notas_cadete_2cfo" ON public.notas_cadete_2cfo;
CREATE POLICY "Acesso notas_cadete_2cfo" ON public.notas_cadete_2cfo
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Acesso conferencias_divergencias" ON public.conferencias_divergencias;
CREATE POLICY "Acesso conferencias_divergencias" ON public.conferencias_divergencias
  FOR ALL USING (true) WITH CHECK (true);

-- Permissões explícitas de schema e tabelas para as roles da API (anon / authenticated)
-- Essencial em projetos novos do Supabase (ou chaves sb_publishable_...) para evitar erro 42501
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cadetes_asp28 TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notas_cadete_2cfo TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.conferencias_divergencias TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
