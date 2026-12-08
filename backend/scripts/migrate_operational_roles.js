const { query, withTransaction, closePool } = require('../src/config/db');
const fs = require('node:fs');
const path = require('node:path');

async function addColumn(table, name, ddl) {
  const existing = await query('SELECT COUNT(*) AS total FROM user_tab_columns WHERE table_name = :t AND column_name = :c', {t:table,c:name});
  if (!existing.rows[0].total) await query(ddl);
}
async function replaceCheck(table, name, expression) {
  const existing = await query('SELECT COUNT(*) AS total FROM user_constraints WHERE constraint_name = :name', {name});
  if (existing.rows[0].total) await query(`ALTER TABLE ${table} DROP CONSTRAINT ${name}`);
  await query(`ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK (${expression})`);
}
async function migrate() {
  await addColumn('USUARIO','REQUIERE_CAMBIO_CLAVE','ALTER TABLE usuario ADD requiere_cambio_clave NUMBER(1) DEFAULT 0 NOT NULL');
  await query('ALTER TABLE usuario MODIFY requiere_cambio_clave DEFAULT 1');
  await replaceCheck('usuario','CK_USU_CAMBIO_CLAVE','requiere_cambio_clave IN (0,1)');
  await addColumn('EMERGENCIA','LATITUD','ALTER TABLE emergencia ADD latitud NUMBER(10,7)');
  await addColumn('EMERGENCIA','LONGITUD','ALTER TABLE emergencia ADD longitud NUMBER(10,7)');
  await replaceCheck('emergencia','CK_EMERG_COORD',"(latitud IS NULL AND longitud IS NULL) OR (latitud IS NOT NULL AND longitud IS NOT NULL AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)");
  await replaceCheck('asignacion_operador','CK_ASIGOP_VIGENCIA','activo = 1 OR fecha_hasta IS NOT NULL');
  if (!process.argv.includes('--prepare')) {
    const decision = process.argv.find(v => v.startsWith('--auditors='))?.split('=')[1];
    if (!['deactivate','promote'].includes(decision)) throw new Error('Specify --auditors=deactivate or --auditors=promote');
    await replaceCheck('usuario','CK_USU_ROL',"rol IN ('ADMIN','COORDINADOR','EMPADRONADOR','GESTOR_ACOPIO','JEFE_ALBERGUE','PROMOTOR','ALMACENERO','ENCARGADO','AUDITOR')");
    await withTransaction(async conn => {
      await conn.execute("UPDATE usuario SET activo = 0 WHERE rol = 'AUDITOR' AND :disable = 1", {disable: decision === 'deactivate' ? 1 : 0});
      await conn.execute("UPDATE usuario SET rol = CASE rol WHEN 'PROMOTOR' THEN 'EMPADRONADOR' WHEN 'ALMACENERO' THEN 'GESTOR_ACOPIO' WHEN 'ENCARGADO' THEN 'JEFE_ALBERGUE' WHEN 'AUDITOR' THEN 'ADMIN' ELSE rol END WHERE rol IN ('PROMOTOR','ALMACENERO','ENCARGADO','AUDITOR')");
    });
    await replaceCheck('usuario','CK_USU_ROL',"rol IN ('ADMIN','COORDINADOR','EMPADRONADOR','GESTOR_ACOPIO','JEFE_ALBERGUE')");
  }
  // Recompile just the enrollment package, preserving its other behavior.
  const sql = fs.readFileSync(path.join(__dirname,'../../database/05_packages_core.sql'),'utf8');
  const blocks = sql.split(/^\s*\/\s*$/m).map(block => block.slice(block.indexOf('CREATE OR REPLACE'))).filter(block => /^CREATE OR REPLACE PACKAGE(?: BODY)? pkg_damnificados_reunificacion AS/i.test(block));
  for (const block of blocks) await query(block.trim());
  const errors = await query("SELECT name,line,text FROM user_errors WHERE name='PKG_DAMNIFICADOS_REUNIFICACION'");
  if (errors.rows.length) throw new Error(JSON.stringify(errors.rows));
  console.log('Migration completed');
}
migrate().catch(error => { console.error(error); process.exitCode=1; }).finally(closePool);
