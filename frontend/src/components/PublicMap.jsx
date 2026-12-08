import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Building2, HeartHandshake, MapPin } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import 'leaflet/dist/leaflet.css';
import { api } from '../services/api';
import { formatInteger, formatNumber } from '../utils/format';

export default function PublicMap({ onNavigate }) {
  const container = useRef(null);
  const [selected, setSelected] = useState(null);
  const [points, setPoints] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        api
          .get('/public/mapa', { signal: controller.signal })
          .then((data) => setPoints(data.puntos))
          .catch(() => {
            if (!controller.signal.aborted) setFailed(true);
          });
      },
      { rootMargin: '200px' }
    );
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!points?.length) return;
    const map = L.map(container.current, {
      scrollWheelZoom: false,
      zoomSnap: 0.25
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19
    })
      .on('tileerror', () => setTilesFailed(true))
      .addTo(map);

    const locatedPoints = points.filter(
      (p) => Number.isFinite(Number(p.latitud)) && Number.isFinite(Number(p.longitud))
    );

    const locations = locatedPoints.map((point) => {
      const { tipo, nombre, direccion, estado, latitud, longitud, nombre_organizacion } = point;
      const location = [Number(latitud), Number(longitud)];
      const label = tipo === 'albergue' ? 'Albergue' : 'Punto de acopio';
      const card = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = nombre;
      const org = document.createElement('div');
      org.style.fontSize = '12px';
      org.style.color = '#842014';
      org.textContent = nombre_organizacion || '';
      const detail = document.createElement('div');
      detail.textContent = [label, estado, direccion].filter(Boolean).join(' · ');
      card.append(title, org, detail);
      const icon = L.divIcon({
        className: 'territory-pin ' + (tipo === 'albergue' ? 'shelter' : 'collection'),
        html: renderToStaticMarkup(
          <MapPin
            size={36}
            fill={tipo === 'albergue' ? '#c63e2a' : '#146456'}
            stroke="white"
            strokeWidth={1.6}
          />
        ),
        iconSize: [36, 36],
        iconAnchor: [18, 34],
        popupAnchor: [0, -30]
      });
      L.marker(location, { icon, title: nombre, alt: nombre })
        .addTo(map)
        .bindPopup(card)
        .on('click', () => setSelected(point));
      return location;
    });

    const fit = () => {
      map.invalidateSize();
      if (locations.length) {
        map.fitBounds(locations, { padding: [24, 24], maxZoom: 15, animate: false });
      }
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      map.remove();
    };
  }, [points]);

  const shelters = points?.filter((point) => point.tipo === 'albergue').length || 0;
  const depots = (points?.length || 0) - shelters;

  return (
    <section id="mapa" className="landing-territory" aria-labelledby="territory-title">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h2 id="territory-title">Red de ayuda humanitaria</h2>
          <p>
            Ubica los Puntos de Acopio para entregas físicas (control FEFO) y consulta las necesidades de cada albergue.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onNavigate?.('donar')}
        >
          <HeartHandshake size={16} /> Portal de Donantes
        </button>
      </div>

      <div aria-live="polite" className="territory-legend">
        {points?.length > 0 ? (
          <>
            <span>{formatInteger(shelters)} albergues</span>
            <span>{formatInteger(depots)} puntos de acopio</span>
          </>
        ) : failed ? (
          'No se pudieron consultar las ubicaciones.'
        ) : points ? (
          'Sin ubicaciones activas aún.'
        ) : (
          'Cargando ubicaciones…'
        )}
        {tilesFailed && ' Parte del mapa base no pudo cargarse.'}
      </div>

      <div className="territory-layout">
        <div ref={container} className="territory-map" aria-label="Mapa de ubicaciones humanitarias" />
        <aside
          className={selected ? 'territory-companion has-selection' : 'territory-companion'}
          aria-live="polite"
        >
          <img
            src={`${import.meta.env.BASE_URL}assets/aistudio/Mascota_ayni_c957da73.jpeg`}
            alt="La llamita Ayni"
          />
          {selected ? (
            <div className="territory-details">
              <p className="place-type">
                {selected.tipo === 'albergue' ? 'Albergue' : 'Punto de acopio'} · {selected.estado}
              </p>
              {selected.nombre_organizacion && (
                <span className="badge badge-info" style={{ marginBottom: '0.45rem' }}>
                  <Building2 size={12} /> {selected.nombre_organizacion}
                </span>
              )}
              <h3>{selected.nombre}</h3>
              <p>
                {selected.direccion}
                {selected.nombre_distrito ? ` · ${selected.nombre_distrito}` : ''}
              </p>
              <dl>
                {selected.tipo === 'albergue' && (
                  <>
                    <dt>Personas alojadas</dt>
                    <dd>
                      {formatInteger(selected.aforo_actual)} / {formatInteger(selected.capacidad_maxima)}
                    </dd>
                  </>
                )}
                <dt>Capacidad disponible de almacén</dt>
                <dd>{formatNumber(selected.capacidad_libre_kg)} kg</dd>
              </dl>

              <h4>Necesidades de insumos</h4>
              {selected.necesidades === null ? (
                <p>
                  Este Punto de Acopio recibe donaciones físicas para clasificación sanitaria y despacho FEFO a los albergues.
                </p>
              ) : selected.necesidades?.length ? (
                <ul>
                  {selected.necesidades.map((need, index) => (
                    <li key={index}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                        <strong>{need.nombre_insumo}</strong>
                        {need.nivel_semaforo && (
                          <span
                            className={`badge ${
                              need.nivel_semaforo === 'ROJO' ? 'badge-rojo' : 'badge-naranja'
                            }`}
                          >
                            {need.nivel_semaforo}
                          </span>
                        )}
                      </div>
                      <span>
                        Disponible: {formatNumber(need.stock_actual)} {need.unidad_medida}
                      </span>
                      <span>
                        Faltan {formatNumber(need.faltante)} {need.unidad_medida} para el mínimo de{' '}
                        {formatNumber(need.stock_minimo)}.
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Los insumos registrados no presentan faltantes respecto al stock mínimo.</p>
              )}

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', marginTop: '0.75rem' }}
                onClick={() =>
                  onNavigate?.(
                    'donar',
                    selected.tipo === 'acopio'
                      ? { id_acopio: selected.id }
                      : { id_albergue: selected.id, id_emergencia: selected.id_emergencia }
                  )
                }
              >
                <HeartHandshake size={16} />
                {selected.tipo === 'acopio'
                  ? 'Donar en este punto de acopio'
                  : 'Donar para apoyar este albergue'}
              </button>
            </div>
          ) : (
            <p className="territory-hint">
              Selecciona un marcador en el mapa para consultar la organización operadora, capacidad y necesidades.
            </p>
          )}
          <a href="#inicio">↑ Volver al inicio</a>
        </aside>
      </div>
    </section>
  );
}
