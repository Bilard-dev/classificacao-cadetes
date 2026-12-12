# Boletim & Conferência de Notas 2º CFO — Aspirantes 2028 (APMBB)

Aplicação provisória e isolada para os cadetes da **Turma Aspirantes 2028 (2º CFO)** conferirem suas notas calculadas a partir do SGE contra a média divulgada pela Administração e emitirem o **Documento Comprobatório em PDF**.

## 1. Como funciona para o Cadete
1. Acessa o site pelo GitHub Pages.
2. Informa o **RE** e confirma o **Nome Completo**.
3. Clica em **Importar do SGE** e cola a tabela de notas (reconhecimento das **29 matérias**, incluindo Educação Física II e aliases).
4. Lança os meses de **Conduta Escolar (P1)**.
5. Confere automaticamente no card **Conferência vs. Nota da Administração (2º CFO)** se a média calculada `(2×P2 + 1×P1) ÷ 3` bate com a nota oficial.
6. Emite o **Documento Comprobatório em PDF** e, se desejar, registra a conferência/divergência.

## 2. Como configurar o Supabase (2 minutos)
1. Crie um projeto gratuito em https://supabase.com.
2. No menu **SQL Editor**, cole e execute o arquivo [`supabase/schema.sql`](supabase/schema.sql).
3. Copie a **Project URL** e a **anon public key** em *Settings → API*.
4. Para testar localmente, crie um `.env` baseado em [`.env.example`](.env.example).
5. No GitHub (para publicar no GitHub Pages), cadastre os Secrets em *Settings → Secrets and variables → Actions*:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_ADMIN_PIN` (opcional; padrão `asp28admin`)

## 3. Como publicar de graça no GitHub Pages
1. Crie um repositório vazio na sua conta do GitHub (ex: `boletim-asp28`).
2. Envie este projeto para a branch `main`.
3. No repositório do GitHub, acesse **Settings → Pages → Source** e selecione **GitHub Actions**.
4. O workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) fará o build e publicará automaticamente em `https://<seu-usuario>.github.io/boletim-asp28/`.

## 4. Como carregar a lista completa dos Aspirantes 2028
- Você pode enviar a lista (RE, Nome Completo e Nota Admin 2º CFO) pelo **Painel Admin** (`⚙️ Área Admin` no rodapé do login, usando o PIN `asp28admin`) — colando texto ou subindo `.xlsx` — **ou** inserindo diretamente no array `ASP28_ROSTER_INICIAL` em [`src/data/asp28Roster.js`](src/data/asp28Roster.js).
- Quando a lista oficial estiver completa, altere `STRICT_ROSTER_ONLY = true` em `src/data/asp28Roster.js` para bloquear qualquer RE não listado.
