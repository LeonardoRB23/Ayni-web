-- =============================================================================
-- AYNI WEB - run_all_seeds.sql (Oracle Database 26ai)
-- Ejecuta la precarga completa de Ubigeo INEI y Catálogo Logístico
-- Uso: sqlplus AYNI_WEB/AyniWeb2026@localhost:1521/FREEPDB1 @run_all_seeds.sql
-- =============================================================================
@@00_reset_and_prepare.sql
@@01_seed_ubigeo_inei.sql
@@02_seed_catalogo_logistico.sql
@@03_seed_organizaciones_superadmin.sql

SELECT 'DEPARTAMENTO'     AS tabla, COUNT(*) AS filas FROM departamento
UNION ALL SELECT 'PROVINCIA',        COUNT(*) FROM provincia
UNION ALL SELECT 'DISTRITO',         COUNT(*) FROM distrito
UNION ALL SELECT 'CATEGORIA_INSUMO', COUNT(*) FROM categoria_insumo
UNION ALL SELECT 'UNIDAD_MEDIDA',    COUNT(*) FROM unidad_medida
UNION ALL SELECT 'INSUMO',           COUNT(*) FROM insumo
UNION ALL SELECT 'ORGANIZACION',     COUNT(*) FROM organizacion WHERE eliminado = 0
UNION ALL SELECT 'SUPER_ADMIN',      COUNT(*) FROM usuario WHERE rol = 'SUPER_ADMIN' AND eliminado = 0;
