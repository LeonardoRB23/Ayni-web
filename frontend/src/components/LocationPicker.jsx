import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, Search } from 'lucide-react';
import { api } from '../services/api';
import { InfoTip } from './Tooltip';
import 'leaflet/dist/leaflet.css';

// Coordenadas de referencia de los 25 departamentos del Perú para movimiento instantáneo
const DEPT_CENTERS = {
  '01': [-6.2317, -77.8690], // AMAZONAS (Chachapoyas)
  '02': [-9.5278, -77.5278], // ANCASH (Huaraz)
  '03': [-13.6353, -72.8814], // APURIMAC (Abancay)
  '04': [-16.4090, -71.5375], // AREQUIPA
  '05': [-13.1631, -74.2236], // AYACUCHO
  '06': [-7.1617, -78.5128], // CAJAMARCA
  '07': [-12.0566, -77.1181], // CALLAO
  '08': [-13.5320, -71.9675], // CUSCO
  '09': [-12.7872, -74.9727], // HUANCAVELICA
  '10': [-9.9306, -76.2422], // HUANUCO
  '11': [-14.0678, -75.7286], // ICA
  '12': [-12.0651, -75.2049], // JUNIN (Huancayo)
  '13': [-8.1116, -79.0288], // LA LIBERTAD (Trujillo)
  '14': [-6.7714, -79.8409], // LAMBAYEQUE (Chiclayo)
  '15': [-12.0464, -77.0428], // LIMA
  '16': [-3.7491, -73.2538], // LORETO (Iquitos)
  '17': [-12.5933, -69.1891], // MADRE DE DIOS (Puerto Maldonado)
  '18': [-17.1933, -70.9350], // MOQUEGUA
  '19': [-10.6675, -76.2567], // PASCO (Cerro de Pasco)
  '20': [-5.1945, -80.6328], // PIURA
  '21': [-15.8402, -70.0219], // PUNO
  '22': [-6.0342, -76.9717], // SAN MARTIN (Moyobamba)
  '23': [-18.0146, -70.2536], // TACNA
  '24': [-3.5669, -80.4515], // TUMBES
  '25': [-8.3791, -74.5539]  // UCAYALI (Pucallpa)
};

export default function LocationPicker({
  value,
  onChange,
  addressField = false,
  focusLocation = null
}) {
  const element = useRef(null);
  const mapRef = useRef(null);
  const marker = useRef(null);
  const callback = useRef(onChange);
  const pinCallback = useRef(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);

  callback.current = onChange;
  pinCallback.current = async (coords) => {
    const id = ++request.current;
    callback.current({ ...coords, ...(addressField ? { direccion: '' } : {}) });
    setError('');
    setBusy(true);
    try {
      const r = await api.get(
        `/admin/direccion-coordenadas?lat=${coords.latitud}&lon=${coords.longitud}`
      );
      if (id !== request.current) return;
      const place = r.resultados[0];
      if (place) {
        setQ(place.nombre);
        if (addressField) callback.current({ ...coords, direccion: place.nombre.slice(0, 255) });
      } else {
        setError('No encontramos dirección para este punto. Puedes escribirla manualmente.');
      }
    } catch (e) {
      if (id === request.current) setError(e.message);
    } finally {
      if (id === request.current) setBusy(false);
    }
  };

  useEffect(() => {
    const map = L.map(element.current, { scrollWheelZoom: false }).setView([-12.03, -76.9], 10);
    mapRef.current = map;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    map.on('click', (e) =>
      pinCallback.current({
        latitud: Number(e.latlng.lat.toFixed(7)),
        longitud: Number(e.latlng.lng.toFixed(7))
      })
    );
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(element.current);
    return () => {
      request.current++;
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      marker.current = null;
    };
  }, []);

  // Centrar y acercar el mapa automáticamente al elegir Departamento / Provincia / Distrito
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusLocation) return undefined;

    const { level, cod_departamento, departamento, provincia, distrito } = focusLocation;

    // 1. Movimiento instantáneo al departamento si es el nivel elegido
    if (level === 'departamento') {
      const coords = DEPT_CENTERS[cod_departamento];
      if (coords) {
        map.flyTo(coords, cod_departamento === '07' ? 12 : 8, { duration: 0.7 });
      }
      return undefined;
    }

    // 2. Para provincia o distrito, consultamos el geocodificador para acercar al punto exacto
    const queryParts =
      level === 'distrito'
        ? [distrito, provincia, departamento, 'Peru']
        : [provincia, departamento, 'Peru'];
    const queryText = queryParts.filter(Boolean).join(', ');
    if (!queryText) return undefined;

    const targetZoom = level === 'distrito' ? 13 : 10;
    const controller = new AbortController();

    api
      .get('/admin/buscar-direccion?q=' + encodeURIComponent(queryText), {
        signal: controller.signal
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        const first = res.resultados?.[0];
        if (first && Number.isFinite(Number(first.latitud)) && Number.isFinite(Number(first.longitud))) {
          map.flyTo([Number(first.latitud), Number(first.longitud)], targetZoom, { duration: 0.85 });
        } else if (DEPT_CENTERS[cod_departamento]) {
          map.flyTo(DEPT_CENTERS[cod_departamento], 9, { duration: 0.7 });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted && DEPT_CENTERS[cod_departamento]) {
          map.flyTo(DEPT_CENTERS[cod_departamento], 9, { duration: 0.7 });
        }
      });

    return () => controller.abort();
  }, [focusLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (
      value.latitud == null ||
      value.latitud === '' ||
      value.longitud == null ||
      value.longitud === ''
    ) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    const lat = Number(value.latitud);
    const lng = Number(value.longitud);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
      return;
    if (marker.current) {
      marker.current.setLatLng([lat, lng]);
    } else {
      const icon = L.divIcon({
        className: 'location-pin',
        html: '<span></span>',
        iconSize: [30, 38],
        iconAnchor: [15, 38]
      });
      marker.current = L.marker([lat, lng], { icon, draggable: true }).addTo(map);
      marker.current.on('dragend', () => {
        const p = marker.current.getLatLng();
        pinCallback.current({
          latitud: Number(p.lat.toFixed(7)),
          longitud: Number(p.lng.toFixed(7))
        });
      });
    }
  }, [value.latitud, value.longitud]);

  async function search() {
    if (q.trim().length < 3) return;
    const id = ++request.current;
    setBusy(true);
    setError('');
    setResults([]);
    try {
      const r = await api.get('/admin/buscar-direccion?q=' + encodeURIComponent(q.trim()));
      if (id !== request.current) return;
      setResults(r.resultados);
      if (!r.resultados.length) {
        setError(
          'No encontramos esa dirección. Agrega distrito y ciudad, o marca el lugar en el mapa.'
        );
      }
    } catch (e) {
      if (id === request.current) {
        setError(e.message || 'No se pudo buscar. Puedes marcar el lugar en el mapa.');
      }
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  function choose(place) {
    request.current++;
    setBusy(false);
    onChange({
      latitud: place.latitud,
      longitud: place.longitud,
      ...(addressField ? { direccion: place.nombre.slice(0, 255) } : {})
    });
    mapRef.current?.setView([place.latitud, place.longitud], 17);
    setResults([]);
    setQ(place.nombre);
  }

  return (
    <div className="location-picker form-section" style={{ marginBottom: 0 }}>
      <div className="form-section-title">
        <MapPin size={16} color="var(--accent)" />
        <span>Geolocalización en el mapa</span>
        <InfoTip text="Busca una dirección o haz clic directamente sobre el mapa. También puedes arrastrar el marcador rojo para ajustar el punto exacto." />
      </div>

      <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label style={{ flex: '1 1 220px' }}>
          <span>Buscar dirección o referencia en Perú</span>
          <input
            value={q}
            placeholder="Ej. Av. Arequipa 1200, Lince, Lima"
            onChange={(e) => {
              setQ(e.target.value);
              request.current++;
              setBusy(false);
              setResults([]);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                search();
              }
            }}
          />
        </label>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy || q.trim().length < 3}
          onClick={search}
        >
          <Search size={15} /> {busy ? 'Buscando…' : 'Buscar'}
        </button>
      </div>

      {error && (
        <p role="status" style={{ fontSize: '0.82rem', color: '#92251c', marginTop: '0.5rem' }}>
          {error}
        </p>
      )}

      {results.length > 0 && (
        <div className="operator-results" style={{ marginTop: '0.6rem' }}>
          {results.map((place, i) => (
            <button
              type="button"
              className="operator-option"
              key={i}
              onClick={() => choose(place)}
            >
              {place.nombre}
            </button>
          ))}
        </div>
      )}

      <div ref={element} className="location-picker-map" />

      <div className="form-grid" style={{ marginBottom: '0.35rem' }}>
        <label>
          <span>Latitud</span>
          <input
            required
            type="number"
            min="-90"
            max="90"
            step="any"
            placeholder="Ej. -12.046374"
            value={value.latitud ?? ''}
            onChange={(e) => onChange({ latitud: e.target.value, longitud: value.longitud })}
          />
        </label>
        <label>
          <span>Longitud</span>
          <input
            required
            type="number"
            min="-180"
            max="180"
            step="any"
            placeholder="Ej. -77.042793"
            value={value.longitud ?? ''}
            onChange={(e) => onChange({ longitud: e.target.value, latitud: value.latitud })}
          />
        </label>
      </div>
      <small>
        Direcciones:{' '}
        <a href="https://github.com/komoot/photon" target="_blank" rel="noreferrer">
          Photon
        </a>{' '}
        · © OpenStreetMap contributors
      </small>
    </div>
  );
}
