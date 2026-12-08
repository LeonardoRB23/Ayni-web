import React, { useEffect, useState } from 'react';
import { Map, Package, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { InventoryTable } from './InventoryLines';
import ModuleTabs from './ModuleTabs';
import OperationsMap from './OperationsMap';
import { KpiSkeleton, TableSkeleton } from './Skeleton';
import Tooltip from './Tooltip';
import { formatInteger, formatNumber } from '../utils/format';

export default function DepotDashboard({ catalog }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [tab, setTab] = useState('acopio');

  async function load() {
    setBusy(true);
    try {
      setData(await api.get('/operaciones/resumen-acopio'));
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const supplies = new Set(data?.sedes.flatMap((s) => s.suministros.map((i) => i.id_insumo)) || []).size;

  const tabs = [
    { id: 'acopio', label: 'Mi centro de acopio', icon: Package },
    { id: 'mapa', label: 'Mapa de operaciones', icon: Map }
  ];

  return (
    <ModuleTabs tabs={tabs} activeTab={tab} onChange={setTab}>
      {(current) =>
        current === 'mapa' ? (
          <OperationsMap catalog={catalog} />
        ) : (
          <div className="module-panel">
            {error && (
              <p role="alert" className="alert-banner alert-error">
                {error}
              </p>
            )}

            {!data && busy ? (
              <KpiSkeleton count={4} />
            ) : (
              <div className="kpi-grid">
                {[
                  ['Suministros disponibles', supplies],
                  ['Donaciones recibidas', data?.kpis.donaciones],
                  ['Guías en tránsito', data?.kpis.guias_en_transito],
                  ['Alertas de vencimiento', data?.kpis.alertas]
                ].map(([label, value]) => (
                  <div className="kpi-card" key={label}>
                    <div className="kpi-label">{label}</div>
                    <div className="kpi-value">{data ? formatInteger(value) : '—'}</div>
                  </div>
                ))}
              </div>
            )}

            <section className="card panel-card">
              <div className="card-header">
                <div>
                  <div className="card-title">Inventario disponible para despacho</div>
                </div>
                <Tooltip text="Actualizar resumen del acopio">
                  <button className="btn btn-secondary" onClick={load} disabled={busy}>
                    <RefreshCw size={15} /> Actualizar
                  </button>
                </Tooltip>
              </div>
              <div className="panel-scroll">
                {!data && busy ? (
                  <TableSkeleton rows={5} cols={3} />
                ) : (
                  <>
                    {data?.sedes.map((s) => (
                      <div key={s.id_acopio} style={{ marginBottom: '1rem' }}>
                        <h3 style={{ marginBottom: '0.25rem' }}>{s.nombre}</h3>
                        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' }}>
                          Espacio libre: <strong className="mono">{formatNumber(Math.max(0, s.capacidad_max_kg - s.peso_actual_kg))} kg</strong> ·{' '}
                          <strong className="mono">{formatNumber(Math.max(0, s.capacidad_m3 - s.volumen_actual_m3))} m³</strong>
                        </p>
                        <InventoryTable items={s.suministros} />
                      </div>
                    ))}
                    {data && !data.sedes.length && (
                      <p className="inline-note">No tienes un centro de acopio asignado con turno vigente.</p>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        )
      }
    </ModuleTabs>
  );
}
