const fs=require('fs'),path=require('path'),db=require('../src/config/db');
(async()=>{try{
 const columns=await db.query("SELECT column_name FROM user_tab_columns WHERE table_name='CICLO_AYUDA' AND column_name='NOMBRE'");
 if(!columns.rows.length)await db.query('ALTER TABLE ciclo_ayuda ADD nombre VARCHAR2(150 CHAR)');
 await db.query('ALTER TABLE ciclo_ayuda DROP CONSTRAINT ck_ciclo_tipo');
 await db.query("ALTER TABLE ciclo_ayuda ADD CONSTRAINT ck_ciclo_tipo CHECK (tipo_ayuda IN ('RACION_DIARIA','DESAYUNO_OLLA','ALMUERZO_OLLA','CENA_OLLA','SUPLEMENTO_OLLA','KIT_ABRIGO','KIT_HIGIENE','KIT_SALUD','OTRO'))");
 const sql=fs.readFileSync(path.join(__dirname,'../../database/04_triggers.sql'),'utf8');
 await db.query(sql.slice(sql.indexOf('CREATE OR REPLACE TRIGGER trg_ddon_vencimiento')).replace(/\/\s*$/,''));
 const errors=await db.query("SELECT text FROM user_errors WHERE name='TRG_DDON_VENCIMIENTO'");if(errors.rows.length)throw new Error(JSON.stringify(errors.rows));
 await db.withTransaction(async conn=>{await conn.execute("UPDATE insumo SET es_perecible=1 WHERE sku='ALM-ARR-001'");});
 console.log('PASS migration: cycle names, supplement cycle, expiration trigger');
}catch(e){console.error(e);process.exitCode=1;}finally{await db.closePool();}})();
