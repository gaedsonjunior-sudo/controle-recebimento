-- ============================================================
-- ÍNDICES DE DESEMPENHO — rode uma vez no Supabase (SQL Editor)
-- Seguro de repetir (IF NOT EXISTS). Não altera nem apaga dados.
-- O sistema agora filtra, ordena e pagina no banco, então
-- estes índices fazem diferença conforme a tabela cresce.
-- ============================================================

-- Ordenação padrão da tela (data mais recente primeiro) + desempate por id
CREATE INDEX IF NOT EXISTS idx_notas_data_id        ON notas_fiscais (data DESC, id);

-- Filtro por status e ordenação por outras colunas
CREATE INDEX IF NOT EXISTS idx_notas_status         ON notas_fiscais (status);
CREATE INDEX IF NOT EXISTS idx_notas_fiscal_id      ON notas_fiscais (fiscal_id);

-- Busca por parte do nome do fornecedor (ILIKE '%texto%')
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_notas_fornecedor_trgm ON notas_fiscais USING gin (fornecedor gin_trgm_ops);

-- Busca por parte do número da NF — SÓ se a coluna numero_nf for do tipo texto.
-- (Confira em Table Editor. Se for numérica, ignore esta linha.)
-- CREATE INDEX IF NOT EXISTS idx_notas_numero_trgm ON notas_fiscais USING gin (numero_nf gin_trgm_ops);

-- Login: busca de usuário por username e por e-mail
CREATE INDEX IF NOT EXISTS idx_usuarios_username    ON usuarios (username);
CREATE INDEX IF NOT EXISTS idx_usuarios_email       ON usuarios (email);

-- Dica: nas políticas RLS, prefira  (select auth.uid())  em vez de  auth.uid()
-- direto — assim o Postgres avalia uma vez por consulta, não uma vez por linha.
