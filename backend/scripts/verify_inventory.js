const assert=require('node:assert/strict');
const db=require('../src/config/db');
const {availableInventory,validateInventory}=require('../src/middleware/inventory');
const {issueToken}=require('../src/middleware/auth');
(async()=>{let server;try{
 const user=(await db.query("SELECT * FROM usuario WHERE email='encargado.sanpedro@ayni.pe'")).rows[0];
 const depot=(await db.query("SELECT * FROM usuario WHERE email='almacen.central@ayni.pe'")).rows[0];
 const coordinator=(await db.query("SELECT * FROM usuario WHERE email='coord.chosica@ayni.pe'")).rows[0];
 server=require('../src/server').app.listen(0);await new Promise(resolve=>server.once('listening',resolve));
 async function get(path,account=user){const r=await fetch('http://localhost:'+server.address().port+'/api'+path,{headers:{Authorization:'Bearer '+issueToken(account)}});return {status:r.status,...await r.json()};}
 const stock=await availableInventory('albergue',1);assert.ok(stock.length);assert.ok(stock.every(i=>i.disponible>0));
 await validateInventory('albergue',1,[{id_insumo:stock[0].id_insumo,cantidad:stock[0].disponible}]);
 await assert.rejects(()=>validateInventory('albergue',1,[{id_insumo:stock[0].id_insumo,cantidad:stock[0].disponible},{id_insumo:stock[0].id_insumo,cantidad:0.01}]),e=>e.status===400);
 await assert.rejects(()=>validateInventory('albergue',1,[]),e=>e.status===400);
 await assert.rejects(()=>validateInventory('albergue',1,[{id_insumo:999999,cantidad:1}]),e=>e.status===400);
 const notFood=stock.find(i=>i.apto_olla_comun!==1);if(notFood)await assert.rejects(()=>validateInventory('albergue',1,[{id_insumo:notFood.id_insumo,cantidad:1}],'cantidad',true),e=>e.status===400);
 assert.equal((await get('/operaciones/inventario/albergue/1')).status,200);assert.equal((await get('/operaciones/inventario/albergue/7')).status,403);
 const summary=await get('/operaciones/resumen-acopio',depot);assert.equal(summary.status,200);assert.ok(summary.sedes.every(s=>s.id_acopio===1));assert.equal((await get('/operaciones/inventario/acopio/2',depot)).status,403);
 const name=await get('/operaciones/familias?q=Maria',coordinator);assert.equal(name.status,200);assert.ok(name.data.length);assert.ok(name.data.every(f=>f.id_albergue===1));
 console.log('PASS: available inventory, aggregated quantity limits, empty/unavailable/ineligible supplies, site permissions, depot dashboard and family name search');
}catch(e){console.error(e);process.exitCode=1;}finally{if(server)server.close();await db.closePool();}})();
