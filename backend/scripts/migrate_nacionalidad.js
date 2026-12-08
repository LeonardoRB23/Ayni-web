const db=require('../src/config/db'),fs=require('node:fs'),path=require('node:path');
async function migrate(){
 const directory=path.join(__dirname,'../../database');
 const ddl=fs.readFileSync(path.join(directory,'01_schema_ddl.sql'),'utf8');
 const createTable=ddl.match(/CREATE TABLE nacionalidad \([\s\S]*?\n\)/)[0];
 const inserts=fs.readFileSync(path.join(directory,'06_catalogo_nacionalidad.sql'),'utf8').split(/;\s*(?:\r?\n|$)/).map(s=>s.trim()).filter(s=>/^INSERT INTO nacionalidad/i.test(s));
 if(!(await db.query("SELECT 1 FROM user_tables WHERE table_name='NACIONALIDAD'")).rows.length)await db.query(createTable);
 await db.withTransaction(async conn=>{
   for(const insert of inserts){try{await conn.execute(insert);}catch(e){if(e.errorNum!==1)throw e;}}
   const count=await conn.execute('SELECT COUNT(*) AS N FROM nacionalidad');if(count.rows[0].N!==249)throw Error('Revisar catálogo');
   await conn.execute("UPDATE integrante SET nacionalidad='PE' WHERE UPPER(TRIM(nacionalidad))='PERUANA'");
   const unmatched=await conn.execute('SELECT COUNT(*) AS N FROM integrante i WHERE NOT EXISTS (SELECT 1 FROM nacionalidad n WHERE n.codigo=i.nacionalidad)');if(unmatched.rows[0].N)throw Error('Hay nacionalidades históricas pendientes de identificar');
 });
 await db.query("ALTER TABLE integrante MODIFY nacionalidad VARCHAR2(2 BYTE) DEFAULT 'PE'");
 if(!(await db.query("SELECT 1 FROM user_constraints WHERE constraint_name='FK_INT_NACIONALIDAD'")).rows.length)await db.query('ALTER TABLE integrante ADD CONSTRAINT fk_int_nacionalidad FOREIGN KEY(nacionalidad) REFERENCES nacionalidad(codigo)');
 const pkg=fs.readFileSync(path.join(directory,'05_packages_core.sql'),'utf8');
 for(const part of pkg.split(/^\s*\/\s*$/m)){const block=part.slice(part.indexOf('CREATE OR REPLACE'));if(/^CREATE OR REPLACE PACKAGE(?: BODY)? pkg_damnificados_reunificacion AS/i.test(block))await db.query(block.trim());}
 const errors=await db.query("SELECT text FROM user_errors WHERE name='PKG_DAMNIFICADOS_REUNIFICACION'");if(errors.rows.length)throw Error(JSON.stringify(errors.rows));
 console.log((await db.query('SELECT n.nombre,COUNT(*) AS integrantes FROM integrante i JOIN nacionalidad n ON n.codigo=i.nacionalidad GROUP BY n.nombre')).rows);
}
migrate().catch(e=>{console.error(e);process.exitCode=1;}).finally(db.closePool);
