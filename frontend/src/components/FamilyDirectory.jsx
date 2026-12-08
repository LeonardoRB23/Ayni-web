import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { CardListSkeleton } from './Skeleton';
import { formatInteger } from '../utils/format';

export default function FamilyDirectory() {
  const [q, setQ] = useState('');
  const [families, setFamilies] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState(null);
  const [members, setMembers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    const timer = setTimeout(
      () =>
        api
          .get('/operaciones/familias?q=' + encodeURIComponent(q))
          .then((res) => {
            if (active) {
              setFamilies(res.data);
              setError('');
              setLoadingList(false);
            }
          })
          .catch((err) => {
            if (active) {
              setError(err.message);
              setLoadingList(false);
            }
          }),
      260
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q]);

  useEffect(() => {
    let active = true;
    setMembers(null);
    if (selected) {
      api
        .get('/catalogs/familias/' + selected.id_familia + '/integrantes')
        .then((res) => {
          if (active) setMembers(res.integrantes);
        })
        .catch((err) => {
          if (active) setError(err.message);
        });
    }
    return () => {
      active = false;
    };
  }, [selected]);

  return (
    <section className="card panel-card">
      <div className="card-header">
        <div>
          <div className="card-title">Familias de mi zona</div>
          <div className="card-subtitle">
            Consulta el padrón familiar y los integrantes autorizados a recoger ayuda.
          </div>
        </div>
        <div style={{ minWidth: 260, flex: '0 1 360px' }}>
          <input
            aria-label="Buscar por DNI, nombre o código de familia"
            placeholder="Buscar por DNI, nombre o código (ej. FAM-2026-001)…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ width: '100%' }}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="alert-banner alert-error">
          {error}
        </p>
      )}

      <div className="family-directory">
        <div className="family-list">
          {loadingList ? (
            <CardListSkeleton count={4} />
          ) : families.length ? (
            families.map((f) => (
              <button
                type="button"
                className="operator-option"
                key={f.id_empadronamiento}
                aria-pressed={selected?.id_familia === f.id_familia}
                onClick={() => setSelected(f)}
              >
                <strong className="mono">{f.codigo_familia}</strong>
                <span>{f.representante}</span>
                <span>
                  {f.albergue} · {f.numero_carpa || 'Sin carpa'}
                </span>
                <small>
                  {f.estado_familia} · Vulnerabilidad {formatInteger(f.puntaje_vulnerabilidad)} / 100
                </small>
              </button>
            ))
          ) : (
            <p style={{ color: 'var(--text-secondary)' }}>
              No hay familias que coincidan en tu zona.
            </p>
          )}
        </div>

        <div className="family-detail-pane" aria-live="polite">
          {selected ? (
            <>
              <h3 className="mono" style={{ marginBottom: '0.75rem' }}>
                {selected.codigo_familia}
              </h3>
              {!members ? (
                <CardListSkeleton count={3} />
              ) : (
                members.map((m) => (
                  <article className="member-summary" key={m.id_integrante}>
                    <strong>
                      {m.nombres} {m.apellidos}
                    </strong>
                    <p>
                      {formatInteger(m.edad_anios)} años ·{' '}
                      {m.tipo_documento === 'INDOCUMENTADO_TEMP'
                        ? 'Sin documento'
                        : m.tipo_documento + ' ' + m.num_documento}
                    </p>
                    <p>
                      {m.parentesco}{' '}
                      {m.es_receptor_autorizado === 1 && '· Autorizado para recibir ayuda'}
                    </p>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      {[
                        m.es_gestante && 'Gestante',
                        m.tiene_discapacidad && 'Discapacidad',
                        m.enfermedad_cronica && 'Enfermedad crónica',
                        m.necesidades_especiales
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Sin condiciones especiales registradas'}
                    </p>
                  </article>
                ))
              )}
            </>
          ) : (
            <p className="inline-note">
              Selecciona una familia de la lista izquierda para consultar a sus integrantes.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function FamilySearch({ label, state, onSelect }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (q.trim().length < 3) {
      setItems([]);
      return;
    }
    const timer = setTimeout(
      () =>
        api
          .get('/operaciones/familias?q=' + encodeURIComponent(q))
          .then((res) => {
            if (active) {
              const matches = res.data.filter((f) => f.estado_familia === state);
              setItems(matches);
              setError('');
              if (matches.length === 1) {
                setSelected(matches[0].id_familia);
                onSelect(matches[0].id_familia);
              }
            }
          })
          .catch((err) => {
            if (active) setError(err.message);
          }),
      300
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, state]);

  return (
    <div>
      <label>
        <span className="field-label-row">{label}</span>
        <input
          value={q}
          placeholder="DNI, apellido o código (mín. 3 caracteres)…"
          onChange={(e) => {
            setQ(e.target.value);
            setSelected(null);
            onSelect(0);
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="operator-results" style={{ marginTop: '0.5rem' }}>
        {q.trim().length >= 3 && !items.length && (
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            No hay familias coincidentes en tu zona con el estado requerido.
          </p>
        )}
        {items.map((f) => (
          <button
            key={f.id_familia}
            type="button"
            className="operator-option"
            aria-pressed={selected === f.id_familia}
            onClick={() => {
              setSelected(f.id_familia);
              onSelect(f.id_familia);
            }}
          >
            <strong className="mono">{f.codigo_familia}</strong>
            <span>{f.representante}</span>
            <span>
              {f.albergue} · {f.estado_familia}
            </span>
          </button>
        ))}
      </div>
      {selected && <SelectedFamily id={selected} />}
    </div>
  );
}

function SelectedFamily({ id }) {
  const [members, setMembers] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setMembers([]);
    setError('');
    api
      .get('/catalogs/familias/' + id + '/integrantes')
      .then((r) => {
        if (active) setMembers(r.integrantes);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <div className="member-summary" aria-live="polite" style={{ marginTop: '0.6rem' }}>
      <strong>Familia seleccionada</strong>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        members.map((m) => (
          <p key={m.id_integrante}>
            {m.nombres} {m.apellidos} · {m.num_documento || 'Sin documento'}
          </p>
        ))
      )}
    </div>
  );
}
