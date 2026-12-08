import React, { useEffect, useState } from 'react';
import {
  FileJson,
  Lock,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import ModuleTabs from './ModuleTabs';
import { TableSkeleton } from './Skeleton';
import Tooltip, { InfoTip } from './Tooltip';
import { api } from '../services/api';
import { formatInteger, formatSigned } from '../utils/format';

const auditOpTips = {
  I: 'Inserción de un nuevo registro',
  U: 'Actualización de un registro existente',
  D: 'Eliminación de un registro'
};

export default function AuditoriaForenseView() {
  const [tab, setTab] = useState('kardex');
  const [kardex, setKardex] = useState([]);
  const [auditoriaJson, setAuditoriaJson] = useState([]);
  const [logsError, setLogsError] = useState([]);
  const [filtroTipoMov, setFiltroTipoMov] = useState('');
  const [loading, setLoading] = useState(true);

  const cargarAuditoria = async () => {
    setLoading(true);
    try {
      const qKardex = filtroTipoMov ? `?tipo_mov=${filtroTipoMov}` : '';
      const [resKardex, resForense] = await Promise.all([
        api.get(`/views/kardex-auditable${qKardex}`),
        api.get('/catalogs/auditoria-forense')
      ]);
      setKardex(resKardex.data || []);
      setAuditoriaJson(resForense.auditoria_json || []);
      setLogsError(resForense.logs_error || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarAuditoria();
  }, [filtroTipoMov]);

  const formatJsonShort = (raw) => {
    if (!raw) return 'NULL';
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch (_) {
      return String(raw);
    }
  };

  const tabs = [
    {
      id: 'kardex',
      label: 'Movimientos (Kardex)',
      icon: Lock,
      badge: kardex.length ? formatInteger(kardex.length) : undefined
    },
    {
      id: 'cambios',
      label: 'Historial de cambios',
      icon: FileJson,
      badge: auditoriaJson.length ? formatInteger(auditoriaJson.length) : undefined
    },
    {
      id: 'incidencias',
      label: 'Registro de incidencias',
      icon: ShieldAlert,
      badge: logsError.length ? formatInteger(logsError.length) : undefined,
      badgeTone: logsError.length ? 'danger' : ''
    }
  ];

  return (
    <ModuleTabs tabs={tabs} activeTab={tab} onChange={setTab}>
      {(current) => {
        if (current === 'kardex') {
          return (
            <div className="card panel-card">
              <div className="card-header">
                <div>
                  <div className="card-title">
                    <Lock size={18} color="#166b50" />
                    Movimientos de inventario
                    <InfoTip text="Libro Kardex inmutable que registra cada entrada, salida, merma o ajuste de inventario." />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <select value={filtroTipoMov} onChange={(e) => setFiltroTipoMov(e.target.value)}>
                    <option value="">Todos los Tipos de Movimiento</option>
                    <option value="INGRESO_ACOPIO">INGRESO_ACOPIO (+1)</option>
                    <option value="SALIDA_ACOPIO">SALIDA_ACOPIO (-1)</option>
                    <option value="ENTRADA_ALBERGUE">ENTRADA_ALBERGUE (+1)</option>
                    <option value="SALIDA_ENTREGA">SALIDA_ENTREGA (-1)</option>
                    <option value="SALIDA_OLLA">SALIDA_OLLA (-1)</option>
                    <option value="MERMA">MERMA (-1)</option>
                    <option value="AJUSTE">AJUSTE (+1/-1)</option>
                  </select>

                  <Tooltip text="Recargar movimientos del Kardex">
                    <button className="btn btn-secondary" onClick={cargarAuditoria} disabled={loading}>
                      <RefreshCw size={15} /> Actualizar
                    </button>
                  </Tooltip>
                </div>
              </div>

              {loading && !kardex.length ? (
                <TableSkeleton rows={6} cols={8} />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>N.º mov.</th>
                        <th>Tipo de movimiento</th>
                        <th>Cambio de stock</th>
                        <th>Lugar</th>
                        <th>Insumo</th>
                        <th>Lote</th>
                        <th>Documento</th>
                        <th>Registrado por</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kardex.map((k) => (
                        <tr key={k.id_movimiento}>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            #{formatInteger(k.id_movimiento)}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                k.tipo_mov === 'MERMA'
                                  ? 'badge-rojo'
                                  : k.tipo_mov === 'AJUSTE'
                                  ? 'badge-purple'
                                  : k.signo > 0
                                  ? 'badge-verde'
                                  : 'badge-info'
                              }`}
                            >
                              {k.tipo_mov.replaceAll('_', ' ')}
                            </span>
                          </td>
                          <td
                            className="mono"
                            style={{
                              fontWeight: 800,
                              color: k.impacto_neto_stock > 0 ? '#166b50' : '#b3261e'
                            }}
                          >
                            {formatSigned(k.impacto_neto_stock, k.unidad_medida)}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{k.nombre_ubicacion}</div>
                            <div
                              className="mono"
                              style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}
                            >
                              {k.tipo_ubicacion} #{formatInteger(k.id_ubicacion)}
                            </div>
                          </td>
                          <td>
                            <div>{k.nombre_insumo}</div>
                            <div
                              className="mono"
                              style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}
                            >
                              {k.sku}
                            </div>
                          </td>
                          <td className="mono" style={{ color: '#915600', fontSize: '0.77rem' }}>
                            {k.nro_lote_referencia}
                          </td>
                          <td className="mono" style={{ fontSize: '0.76rem' }}>
                            {k.documento_respaldo}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{k.nombre_responsable}</div>
                            <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--accent)' }}>
                              {k.rol_responsable}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        }

        if (current === 'cambios') {
          return (
            <div className="card panel-card">
              <div className="card-header">
                <div>
                  <div className="card-title">
                    <FileJson size={18} color="var(--accent)" />
                    Historial de cambios
                    <InfoTip text="Auditoría forense en formato JSON que conserva el estado anterior y posterior de cada operación." />
                  </div>
                </div>
                <Tooltip text="Recargar auditoría JSON">
                  <button className="btn btn-secondary" onClick={cargarAuditoria} disabled={loading}>
                    <RefreshCw size={15} /> Actualizar
                  </button>
                </Tooltip>
              </div>

              {loading && !auditoriaJson.length ? (
                <TableSkeleton rows={6} cols={4} />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Registro y tabla</th>
                        <th>Acción</th>
                        <th>Datos anteriores</th>
                        <th>Datos después del cambio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditoriaJson.map((a) => (
                        <tr key={a.id_aud}>
                          <td>
                            <div className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                              #{formatInteger(a.id_aud)} {a.tabla}
                            </div>
                            <div
                              className="mono"
                              style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}
                            >
                              PK: {a.pk_valor} • {a.usuario_bd}
                            </div>
                          </td>
                          <td>
                            <Tooltip text={auditOpTips[a.operacion] || a.operacion}>
                              <span
                                className={`badge ${
                                  a.operacion === 'I'
                                    ? 'badge-verde'
                                    : a.operacion === 'U'
                                    ? 'badge-naranja'
                                    : 'badge-rojo'
                                }`}
                              >
                                {a.operacion}
                              </span>
                            </Tooltip>
                          </td>
                          <td>
                            <pre
                              className="mono"
                              style={{
                                fontSize: '0.72rem',
                                background: 'var(--bg-input)',
                                padding: '0.45rem',
                                borderRadius: 6,
                                maxWidth: 360,
                                overflowX: 'auto'
                              }}
                            >
                              {formatJsonShort(a.valor_antes)}
                            </pre>
                          </td>
                          <td>
                            <pre
                              className="mono"
                              style={{
                                fontSize: '0.72rem',
                                background: 'var(--bg-input)',
                                padding: '0.45rem',
                                borderRadius: 6,
                                maxWidth: 360,
                                overflowX: 'auto',
                                color: '#166b50'
                              }}
                            >
                              {formatJsonShort(a.valor_despues)}
                            </pre>
                          </td>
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
                  <ShieldAlert size={18} color="#b3261e" />
                  Registro de incidencias
                  <InfoTip text="Bitácora autónoma de errores, bloqueos antifraude y validaciones de negocio rechazadas por Oracle." />
                </div>
              </div>
              <Tooltip text="Recargar bitácora de incidencias">
                <button className="btn btn-secondary" onClick={cargarAuditoria} disabled={loading}>
                  <RefreshCw size={15} /> Actualizar
                </button>
              </Tooltip>
            </div>

            {loading && !logsError.length ? (
              <TableSkeleton rows={6} cols={4} />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>N.º de incidencia</th>
                      <th>Código</th>
                      <th>Origen</th>
                      <th>Descripción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logsError.map((l) => (
                      <tr key={l.id_log}>
                        <td className="mono" style={{ fontWeight: 700 }}>
                          #{formatInteger(l.id_log)}
                        </td>
                        <td>
                          <span className="badge badge-rojo mono">{l.codigo_error}</span>
                        </td>
                        <td className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent)' }}>
                          {l.modulo}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: '0.83rem', color: '#92251c' }}>
                            {l.mensaje}
                          </div>
                          {l.traza && (
                            <div
                              className="mono"
                              style={{
                                fontSize: '0.72rem',
                                color: 'var(--text-secondary)',
                                marginTop: '0.2rem'
                              }}
                            >
                              {String(l.traza).slice(0, 180)}
                            </div>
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
  );
}
