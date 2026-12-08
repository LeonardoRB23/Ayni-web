import React from 'react';

export function Skeleton({ width = '100%', height = 16, radius = 8, style = {} }) {
  return (
    <span
      className="skeleton"
      aria-hidden="true"
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}

export function KpiSkeleton({ count = 4 }) {
  return (
    <div className="kpi-grid" aria-busy="true" aria-label="Cargando indicadores">
      {Array.from({ length: count }).map((_, i) => (
        <div className="kpi-card" key={i}>
          <div className="kpi-label">
            <Skeleton width="62%" height={13} />
            <Skeleton width={18} height={18} radius={6} />
          </div>
          <Skeleton width="44%" height={28} style={{ marginTop: 4 }} />
          <Skeleton width="80%" height={12} style={{ marginTop: 4 }} />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 6 }) {
  return (
    <div className="table-wrap" aria-busy="true" aria-label="Cargando tabla de datos">
      <table>
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, c) => (
              <th key={c}>
                <Skeleton width={c === 0 ? 70 : '75%'} height={12} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <td key={c}>
                  <Skeleton
                    width={c === 0 ? '65%' : c % 2 === 0 ? '85%' : '55%'}
                    height={14}
                  />
                  {c < 3 && (
                    <Skeleton
                      width="45%"
                      height={10}
                      style={{ marginTop: 6, opacity: 0.7 }}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FormSkeleton({ fields = 6 }) {
  return (
    <div className="card admin-form-card" aria-busy="true" aria-label="Cargando formulario">
      <div className="card-header">
        <div style={{ width: '100%' }}>
          <Skeleton width="28%" height={22} />
          <Skeleton width="48%" height={13} style={{ marginTop: 8 }} />
        </div>
      </div>
      <div className="form-grid" style={{ marginTop: 12 }}>
        {Array.from({ length: fields }).map((_, i) => (
          <div className="form-group" key={i}>
            <Skeleton width="45%" height={12} />
            <Skeleton width="100%" height={44} radius={10} />
          </div>
        ))}
      </div>
      <div style={{ marginTop: 18 }}>
        <Skeleton width={190} height={44} radius={10} />
      </div>
    </div>
  );
}

export function CardListSkeleton({ count = 4 }) {
  return (
    <div className="skeleton-list" aria-busy="true" aria-label="Cargando lista">
      {Array.from({ length: count }).map((_, i) => (
        <div className="skeleton-list-item" key={i}>
          <Skeleton width="45%" height={16} />
          <Skeleton width="72%" height={13} style={{ marginTop: 8 }} />
          <Skeleton width="35%" height={11} style={{ marginTop: 6 }} />
        </div>
      ))}
    </div>
  );
}

export function AppWorkspaceSkeleton() {
  return (
    <div className="module-workspace" aria-busy="true" aria-label="Cargando módulo">
      <div className="module-tabs">
        <Skeleton width={140} height={36} radius={10} />
        <Skeleton width={165} height={36} radius={10} />
        <Skeleton width={150} height={36} radius={10} />
      </div>
      <KpiSkeleton count={4} />
      <div className="card panel-card">
        <TableSkeleton rows={5} cols={5} />
      </div>
    </div>
  );
}
