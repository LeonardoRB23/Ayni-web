/**
 * Suite de verificación integral del Backend Ayni-web (Pasos 1, 2 y 3)
 * contra Oracle AI Database 26ai Free (FREEPDB1).
 */
const { startServer } = require('./server');
const { closePool } = require('./config/db');

async function runTests() {
  const server = await startServer();
  const baseUrl = 'http://localhost:4000';

  async function req(method, path, body = null, token = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : null
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  try {
    console.log('\n=== 1. VERIFICANDO PASO 1: HEALTH CHECK, LOGIN JWT Y MAPPER ORA-20001..20010 ===');
    const health = await req('GET', '/api/health');
    console.log('GET /api/health ->', health.status, JSON.stringify(health.data.database));
    if (!health.data.ok || health.data.database.invalid_objects !== 0) {
      throw new Error('Fallo en /api/health o existen objetos INVALID en FREEPDB1');
    }

    const login = await req('POST', '/api/auth/login', {
      email: 'admin.general@ayni.pe',
      password: 'Ayni2026!'
    });
    console.log('POST /api/auth/login ->', login.status, login.data.user?.nombre_completo, 'ROL:', login.data.user?.rol);
    if (login.status !== 200 || !login.data.token) {
      throw new Error('Fallo en login JWT');
    }
    const token = login.data.token;

    console.log('\n=== 2. VERIFICANDO PASO 2: ENDPOINTS GET DE LAS 6 VISTAS Y CATALOGOS ===');
    const endpointsGet = [
      '/api/catalogs/resumen-kpi',
      '/api/catalogs/maestros',
      '/api/catalogs/guias-despacho',
      '/api/catalogs/auditoria-forense',
      '/api/views/tablero-semaforo',
      '/api/views/cola-prioridad?id_albergue=1',
      '/api/views/trazabilidad-donaciones',
      '/api/views/kardex-auditable',
      '/api/views/alertas-vencimiento',
      '/api/views/padron-reunificacion'
    ];

    for (const ep of endpointsGet) {
      const r = await req('GET', ep, null, token);
      const count = r.data.total ?? (r.data.kpis ? 'KPI_OK' : 'CATALOG_OK');
      console.log(`GET ${ep} -> HTTP ${r.status} | registros=${count}`);
      if (r.status !== 200 || !r.data.ok) {
        throw new Error(`Fallo en endpoint GET ${ep}`);
      }
    }

    console.log('\n=== 3. VERIFICANDO PASO 3: ENDPOINTS TRANSACCIONALES (PAQUETES PL/SQL) ===');
    // 3.1. Verificar traducción limpia del bloqueo antifraude ORA-20003 a HTTP 409
    const fraude = await req(
      'POST',
      '/api/transactions/distribucion/entregas-familiares',
      {
        id_empadronamiento: 1,
        id_ciclo: 1,
        id_integrante_receptor: 1,
        tipo_entrega: 'RACION_DIARIA',
        id_usuario: 5,
        observacion: 'Prueba API antifraude',
        items: [{ id_insumo: 1, cantidad: 2 }]
      },
      token
    );
    console.log(
      'POST /api/transactions/distribucion/entregas-familiares (Antifraude) ->',
      `HTTP ${fraude.status}`,
      fraude.data.error?.oraCode,
      fraude.data.error?.domainCode
    );
    if (fraude.status !== 409 || fraude.data.error?.oraCode !== 'ORA-20003') {
      throw new Error('El mapper no tradujo ORA-20003 a HTTP 409 correctamente');
    }

    // 3.2. Verificar traducción de Stock FEFO Insuficiente ORA-20001 a HTTP 409 (50 unidades caben en el almacén pero no hay stock en Acopio 4)
    const sinStock = await req(
      'POST',
      '/api/transactions/logistica/despachos-fefo',
      {
        numero_guia: `GUI-ERR-${Date.now()}`,
        id_acopio: 4,
        id_albergue: 3,
        placa_vehiculo: 'ERR-001',
        conductor_nombre: 'Test Error Stock',
        id_usuario_despacha: 9,
        items: [{ id_insumo: 25, cantidad_solicitada: 50 }]
      },
      token
    );
    console.log(
      'POST /api/transactions/logistica/despachos-fefo (Stock FEFO Insuficiente) ->',
      `HTTP ${sinStock.status}`,
      sinStock.data.error?.oraCode,
      sinStock.data.error?.domainCode
    );
    if (sinStock.status !== 409 || sinStock.data.error?.oraCode !== 'ORA-20001') {
      throw new Error('El mapper no tradujo ORA-20001 a HTTP 409 correctamente');
    }

    console.log('\n[EXITO TOTAL] Todos los endpoints de los Pasos 1, 2 y 3 respondieron al 100% contra FREEPDB1.');
  } finally {
    server.close();
    await closePool();
  }
}

runTests().catch((err) => {
  console.error('Error en test_api:', err);
  process.exit(1);
});
