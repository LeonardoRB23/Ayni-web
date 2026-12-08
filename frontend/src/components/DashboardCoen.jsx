import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  Building2,
  Map,
  PackageSearch,
  RefreshCw,
  Search,
  Truck,
  Users
} from 'lucide-react';
import CatalogSelect from './CatalogSelect';
import ConfirmationModal from './ConfirmationModal';
import ModuleTabs from './ModuleTabs';
import OperationModal from './OperationModal';
import OperationsMap from './OperationsMap';
import { KpiSkeleton, TableSkeleton } from './Skeleton';
import Tooltip, { InfoTip } from './Tooltip';
import { permissions } from '../services/permissions';
import { api } from '../services/api';
import { formatInteger, formatNumber, formatPercent } from '../utils/format';

export default function DashboardCoen({ maestros, user }) {
  const access = permissions(user);
  const [tab, setTab] = useState('panorama');
  const [manual, setManual] = useState(null);
  const [manualOpen, setManualOpen] = useState(0);
  const [manualClose, setManualClose] = useState(0);
  const [manualLevel, setManualLevel] = useState('ROJO');
  const [manualFeedback, setManualFeedback] = useState(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);

  const [kpiData, setKpiData] = useState(null);
  const [semaforosCount, setSemaforosCount] = useState({ ROJO: 0, NARANJA: 0, VERDE: 0 });
  const [tablero, setTablero] = useState([]);
  const [trazabilidad, setTrazabilidad] = useState([]);
  const [filtroNivel, setFiltroNivel] = useState('');
  const [filtroAlbergue, setFiltroAlbergue] = useState('');
  const [busquedaActa, setBusquedaActa] = useState('');
  const [loading, setLoading] = useState(true);

  const cargarTodo = async () => {
    setLoading(true);
    try {
      const qSem = new URLSearchParams();
      if (filtroNivel) qSem.set('nivel_semaforo', filtroNivel);
      if (filtroAlbergue) qSem.set('id_albergue', filtroAlbergue);

      const qTraz = new URLSearchParams();
      if (busquedaActa) qTraz.set('codigo_acta', busquedaActa);

      const [resKpi, resTab, resTraz] = await Promise.all([
        api.get('/catalogs/resumen-kpi'),
        api.get(`/views/tablero-semaforo?${qSem}`),
        api.get(`/views/trazabilidad-donaciones?${qTraz}`)
      ]);

      setKpiData(resKpi.kpis);
      setSemaforosCount(resKpi.semaforos || { ROJO: 0, NARANJA: 0, VERDE: 0 });
      setTablero(resTab.data || []);
      setTrazabilidad(resTraz.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, [filtroNivel, filtroAlbergue]);

  async function forceAlert(event) {
    event.preventDefault();
    setManualBusy(true);
    setManualFeedback(null);
    const target = manual;
    const nivel = manualLevel;
    try {
      await api.post('/operaciones/semaforos/' + target.id_semaforo, { nivel });
      setManualClose((v) => v + 1);
      await cargarTodo();
      setConfirmModal({
        title: 'Nivel de alerta actualizado',
        detail: `${target.nombre_albergue} · ${target.nombre_insumo}`,
        message: 'Se registró la alerta manual en el tablero de abastecimiento.',
        details: [
          { label: 'Albergue', value: target.nombre_albergue },
          { label: 'Insumo', value: target.nombre_insumo },
          { label: 'Nuevo nivel', value: nivel === 'ROJO' ? 'ROJO (Crítico)' : 'NARANJA (Alerta)' },
          { label: 'Origen', value: 'MANUAL' }
        ]
      });
    } catch (error) {
      setManualFeedback({ type: 'error', title: error.title || 'Error', message: error.message });
    } finally {
      setManualBusy(false);
    }
  }

  const renderBadgeSemaforo = (nivel) => {
    if (nivel === 'ROJO') {
      return (
        <Tooltip text="Stock en nivel crítico: requiere despacho inmediato">
          <span className="badge badge-rojo">● ROJO (CRÍTICO)</span>
        </Tooltip>
      );
    }
    if (nivel === 'NARANJA') {
      return (
        <Tooltip text="Stock por debajo del mínimo: programar reposición">
          <span className="badge badge-naranja">● NARANJA (ALERTA)</span>
        </Tooltip>
      );
    }
    return (
      <Tooltip text="Nivel de abastecimiento óptimo">
        <span className="badge badge-verde">● VERDE (ÓPTIMO)</span>
      </Tooltip>
    );
  };

  const tabs = [
    { id: 'panorama', label: 'Panorama y mapa', icon: Map },
    {
      id: 'abastecimiento',
      label: 'Abastecimiento de albergues',
      icon: Building2,
      badge: semaforosCount.ROJO > 0 ? formatInteger(semaforosCount.ROJO) : undefined,
      badgeTone: semaforosCount.ROJO > 0 ? 'danger' : ''
    },
    {
      id: 'seguimiento',
      label: 'Seguimiento de donaciones',
      icon: PackageSearch,
      badge: trazabilidad.length ? formatInteger(trazabilidad.length) : undefined
    }
  ];

  return (
    <>
      <ModuleTabs tabs={tabs} activeTab={tab} onChange={setTab}>
        {(current) => {
          if (current === 'panorama') {
            return (
              <div className="module-panel">
                {!kpiData && loading ? (
                  <KpiSkeleton count={4} />
                ) : (
                  <div className="kpi-grid">
                    <div className="kpi-card">
                      <div className="kpi-label">
                        <span>Personas Albergadas</span>
                        <Users size={16} color="var(--accent)" />
                      </div>
                      <div className="kpi-value">{formatInteger(kpiData?.total_personas_albergadas)}</div>
                      <div className="kpi-sub">
                        En {formatInteger(kpiData?.albergues_operativos ?? 0)} albergues abiertos (
                        {formatInteger(kpiData?.familias_activas ?? 0)} familias)
                      </div>
                    </div>

                    <div className="kpi-card" style={{ borderColor: 'rgba(239, 68, 68, 0.35)' }}>
                      <div className="kpi-label">
                        <span>Disponibilidad de suministros</span>
                        <InfoTip text="Conteo actual de alertas de inventario en albergues según umbrales crítico y mínimo." />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.2rem' }}>
                        <span className="badge badge-rojo">{formatInteger(semaforosCount.ROJO)} ROJO</span>
                        <span className="badge badge-naranja">{formatInteger(semaforosCount.NARANJA)} NAR</span>
                        <span className="badge badge-verde">{formatInteger(semaforosCount.VERDE)} VER</span>
                      </div>
                      <div className="kpi-sub">Estado de abastecimiento actualizado</div>
                    </div>

                    <div className="kpi-card">
                      <div className="kpi-label">
                        <span>Entregas y donaciones</span>
                        <Truck size={16} color="#166b50" />
                      </div>
                      <div className="kpi-value">{formatInteger(kpiData?.entregas_familiares_validas)}</div>
                      <div className="kpi-sub">
                        {formatInteger(kpiData?.donaciones_recibidas ?? 0)} actas recibidas •{' '}
                        {formatInteger(kpiData?.alertas_fefo_activas ?? 0)} alertas FEFO
                      </div>
                    </div>

                    <div className="kpi-card">
                      <div className="kpi-label">
                        <span>Movimientos de inventario</span>
                        <Activity size={16} color="#75509b" />
                      </div>
                      <div className="kpi-value">{formatInteger(kpiData?.movimientos_kardex)}</div>
                      <div className="kpi-sub">Registros auditables en Kardex</div>
                    </div>
                  </div>
                )}

                <OperationsMap catalog={maestros} />
              </div>
            );
          }

          if (current === 'abastecimiento') {
            return (
              <div className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <Building2 size={18} color="var(--accent)" />
                      Abastecimiento de albergues
                      <InfoTip text="Semáforo en tiempo real que compara el stock físico de cada albergue contra sus umbrales crítico y mínimo." />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 230 }}>
                      <CatalogSelect
                        label="Albergue"
                        placeholder="Todos los Albergues"
                        value={filtroAlbergue}
                        onChange={(e) => setFiltroAlbergue(e.target.value)}
                      >
                        <option value="">Todos los Albergues</option>
                        {(maestros?.albergues || []).map((a) => (
                          <option key={a.id_albergue} value={a.id_albergue}>
                            {a.nombre}
                          </option>
                        ))}
                      </CatalogSelect>
                    </div>

                    <select value={filtroNivel} onChange={(e) => setFiltroNivel(e.target.value)}>
                      <option value="">Todos los Niveles</option>
                      <option value="ROJO">Solo ROJO (Crítico)</option>
                      <option value="NARANJA">Solo NARANJA (Mínimo)</option>
                      <option value="VERDE">Solo VERDE (Abastecido)</option>
                    </select>

                    <Tooltip text="Recargar tablero de semáforos">
                      <button className="btn btn-secondary" onClick={cargarTodo} disabled={loading}>
                        <RefreshCw size={15} /> Actualizar
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {loading && !tablero.length ? (
                  <TableSkeleton rows={6} cols={8} />
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Semáforo</th>
                          <th>Albergue / Distrito</th>
                          <th>Aforo &amp; Ocupación</th>
                          <th>Capacidad Libre Almacén</th>
                          <th>Insumo</th>
                          <th>Stock Actual vs Umbrales</th>
                          <th>Origen</th>
                          <th>Encargado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tablero.map((row) => (
                          <tr key={`${row.id_albergue}-${row.id_insumo}`}>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'flex-start' }}>
                                {renderBadgeSemaforo(row.nivel_semaforo)}
                                {access.monitor && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    style={{ fontSize: '0.76rem', padding: '0.25rem 0.55rem', minHeight: 30 }}
                                    onClick={() => {
                                      setManual(row);
                                      setManualLevel('ROJO');
                                      setManualFeedback(null);
                                      setManualOpen((n) => n + 1);
                                    }}
                                  >
                                    Cambiar nivel
                                  </button>
                                )}
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 700 }}>{row.nombre_albergue}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                                {row.nombre_distrito} • <span className="mono">{row.codigo_sinpad}</span>
                              </div>
                            </td>
                            <td style={{ minWidth: 160 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                                <span>
                                  <strong>{formatInteger(row.aforo_actual)}</strong> /{' '}
                                  {formatInteger(row.capacidad_maxima)} pers.
                                </span>
                                <span className="mono">{formatPercent(row.pct_ocupacion_aforo)}</span>
                              </div>
                              <div className="progress-track">
                                <div
                                  className="progress-fill"
                                  style={{
                                    width: `${Math.min(100, Number(row.pct_ocupacion_aforo) || 0)}%`,
                                    background: row.pct_ocupacion_aforo > 85 ? 'var(--red)' : 'var(--accent)'
                                  }}
                                />
                              </div>
                            </td>
                            <td>
                              <div className="mono" style={{ fontSize: '0.78rem' }}>
                                {formatNumber(row.capacidad_libre_kg)} kg libres
                              </div>
                              <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                                {formatNumber(row.capacidad_libre_m3)} m³ libres
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{row.nombre_insumo}</div>
                              <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                {row.sku} • {row.categoria_insumo}
                              </div>
                            </td>
                            <td>
                              <div className="mono" style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                                {formatNumber(row.stock_actual)} {row.unidad_medida}
                              </div>
                              <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                Crít: {formatNumber(row.stock_critico)} | Mín: {formatNumber(row.stock_minimo)}
                              </div>
                            </td>
                            <td>
                              <Tooltip
                                text={
                                  row.origen_semaforo === 'MANUAL'
                                    ? 'Nivel fijado manualmente por un coordinador o monitor'
                                    : 'Calculado automáticamente por el motor de reglas'
                                }
                              >
                                <span className={`badge ${row.origen_semaforo === 'MANUAL' ? 'badge-purple' : 'badge-info'}`}>
                                  {row.origen_semaforo}
                                </span>
                              </Tooltip>
                            </td>
                            <td style={{ fontSize: '0.78rem' }}>{row.nombre_encargado}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          }

          return (
            <div className="card panel-card">
              <div className="card-header">
                <div>
                  <div className="card-title">
                    <PackageSearch size={18} color="#166b50" />
                    Seguimiento de donaciones
                    <InfoTip text="Trazabilidad completa de punta a punta: desde el acta de donación y lote FEFO hasta la familia u olla común beneficiaria." />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    placeholder="Buscar Acta (ej. ACT-2026-0001)…"
                    value={busquedaActa}
                    onChange={(e) => setBusquedaActa(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') cargarTodo();
                    }}
                  />
                  <button className="btn btn-primary" onClick={cargarTodo} disabled={loading}>
                    <Search size={15} /> Filtrar
                  </button>
                </div>
              </div>

              {loading && !trazabilidad.length ? (
                <TableSkeleton rows={6} cols={8} />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Acta Donación</th>
                        <th>Donante</th>
                        <th>Producto y lote</th>
                        <th>Vencimiento</th>
                        <th>Donado / Saldo Acopio</th>
                        <th>Guía / Albergue Destino</th>
                        <th>Etapa Actual</th>
                        <th>Destino Final</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trazabilidad.slice(0, 80).map((t, idx) => (
                        <tr key={`${t.id_det_donacion}-${t.id_det_asignacion || 'a'}-${t.id_dist_lote || idx}`}>
                          <td>
                            <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                              {t.codigo_acta}
                            </span>
                            <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                              {t.modalidad_entrega}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{t.nombre_donante}</div>
                            <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              {t.doc_tipo_donante}: {t.doc_num_donante}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{t.nombre_insumo}</div>
                            <div className="mono" style={{ fontSize: '0.73rem', color: '#915600' }}>
                              Lote: {t.nro_lote}
                            </div>
                          </td>
                          <td className="mono" style={{ fontSize: '0.78rem' }}>
                            {t.fecha_vencimiento ? String(t.fecha_vencimiento).slice(0, 10) : 'NO PERECIBLE'}
                          </td>
                          <td className="mono">
                            <div>
                              Donado: <strong>{formatNumber(t.cantidad_donada_lote)}</strong> {t.unidad_medida}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                              En Acopio: {formatNumber(t.saldo_lote_en_acopio)}
                            </div>
                          </td>
                          <td>
                            {t.numero_guia ? (
                              <>
                                <div className="mono" style={{ fontWeight: 600 }}>{t.numero_guia}</div>
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                                  {t.nombre_albergue_destino}
                                </div>
                              </>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                                En Punto de Acopio
                              </span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                t.etapa_actual_tramo === 'ENTREGA_FAMILIAR'
                                  ? 'badge-verde'
                                  : t.etapa_actual_tramo.startsWith('CONSUMO')
                                  ? 'badge-purple'
                                  : 'badge-info'
                              }`}
                            >
                              {t.etapa_actual_tramo.replaceAll('_', ' ')}
                            </span>
                          </td>
                          <td>
                            {t.codigo_familia_beneficiaria ? (
                              <div>
                                <span className="mono" style={{ fontWeight: 700, color: '#166b50' }}>
                                  {t.codigo_familia_beneficiaria}
                                </span>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                  Entrega #{formatInteger(t.id_entrega)} (
                                  {formatNumber(t.cantidad_consumida_tramo)} {t.unidad_medida})
                                </div>
                              </div>
                            ) : t.id_consumo ? (
                              <div>
                                <span style={{ fontWeight: 600, color: '#75509b' }}>
                                  {t.tipo_consumo} {t.turno_olla ? `(${t.turno_olla})` : ''}
                                </span>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                                  {t.raciones_preparadas > 0
                                    ? `${formatInteger(t.raciones_preparadas)} raciones`
                                    : 'Merma registrada'}{' '}
                                  ({formatNumber(t.cantidad_consumida_tramo)} {t.unidad_medida})
                                </div>
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                Disponible para reparto
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        }}
      </ModuleTabs>

      {access.monitor && (
        <OperationModal
          title="Cambiar nivel de alerta"
          trigger={false}
          openSignal={manualOpen}
          closeSignal={manualClose}
          busy={manualBusy}
          feedback={manualFeedback}
        >
          {manual && (
            <form onSubmit={forceAlert}>
              <p className="inline-note">
                <strong>{manual.nombre_albergue}</strong> · {manual.nombre_insumo}
              </p>
              <label>
                <span className="field-label-row">Nuevo nivel de alerta manual</span>
                <select value={manualLevel} onChange={(e) => setManualLevel(e.target.value)}>
                  <option value="ROJO">ROJO (Crítico)</option>
                  <option value="NARANJA">NARANJA (Alerta)</option>
                </select>
              </label>
              <div className="form-footer-actions">
                <button type="submit" className="btn btn-primary" disabled={manualBusy}>
                  <AlertOctagon size={16} />
                  {manualBusy ? 'Guardando…' : 'Guardar alerta'}
                </button>
              </div>
            </form>
          )}
        </OperationModal>
      )}

      <ConfirmationModal
        open={Boolean(confirmModal)}
        title={confirmModal?.title}
        detail={confirmModal?.detail}
        message={confirmModal?.message}
        details={confirmModal?.details}
        onClose={() => setConfirmModal(null)}
      />
    </>
  );
}
