import CatalogSelect from './CatalogSelect';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatInteger, formatNumber } from '../utils/format';

export default function OperationsMap({catalog}) {
  const host = useRef(null);
  const map = useRef(null);
  const [touch,setTouch]=useState(()=>window.matchMedia('(pointer: coarse)').matches);
  const [exploring,setExploring]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia('(pointer: coarse)');
    const update=()=>{setTouch(media.matches);setExploring(false);};
    media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  },[]);
  const [filter,setFilter] = useState('Todas');
  const [selection,setSelection] = useState('');
  const sites = useMemo(() => [
    ...catalog.albergues.map(s => ({...s,key:'a'+s.id_albergue,type:'Albergue'})),
    ...catalog.acopios.map(s => ({...s,key:'c'+s.id_acopio,type:'Acopio'}))
  ].filter(s => filter==='Todas' || s.type===filter), [catalog.albergues,catalog.acopios,filter]);
  const located = useMemo(()=>sites.filter(s=>Number.isFinite(s.latitud)&&Number.isFinite(s.longitud)),[sites]);
  const selected = sites.find(s=>s.key===selection);
  function fit() {
    if(located.length) map.current?.fitBounds(located.map(s=>[s.latitud,s.longitud]),{padding:[32,32],maxZoom:15});
  }
  useEffect(()=>{
    const instance=L.map(host.current,{scrollWheelZoom:false}).setView([-12,-76.9],10);
    map.current=instance;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(instance);
    const observer=new ResizeObserver(()=>instance.invalidateSize());
    observer.observe(host.current);
    return ()=>{observer.disconnect();instance.remove();map.current=null;};
  },[]);
  useEffect(()=>{
    const enabled=!touch || exploring;
    for(const handler of [map.current.dragging,map.current.touchZoom,map.current.doubleClickZoom]){
      if(enabled)handler.enable();else handler.disable();
    }
  },[touch,exploring]);
  useEffect(()=>{
    const layer=L.layerGroup().addTo(map.current);
    for(const site of located){
      const icon=L.divIcon({className:'ops-pin '+(site.type==='Acopio'?'depot':'shelter'),html:'<span></span>',iconSize:[28,34],iconAnchor:[14,32]});
      L.marker([site.latitud,site.longitud],{icon,title:site.nombre,alt:site.nombre}).on('click',()=>setSelection(site.key)).addTo(layer);
    }
    fit();
    return ()=>layer.remove();
  },[located]);
  useEffect(()=>{
    if(selected && located.includes(selected))map.current.setView([selected.latitud,selected.longitud],15);
  },[selected,located]);
  return <section className="card ops-map"><header><h2>Mapa de operaciones</h2><button className="btn btn-secondary" disabled={!located.length} onClick={()=>{setSelection('');fit();}}>Ver todas las sedes</button></header>
    <div className="ops-map-layout"><div className="ops-map-frame">{touch && <button type="button" aria-pressed={exploring} className="btn btn-primary ops-explore" onClick={()=>setExploring(v=>!v)}>{exploring?'Terminar exploración':'Explorar mapa'}</button>}<div className={'ops-canvas'+(touch&&!exploring?' scroll-map':'')} ref={host} aria-label="Mapa interactivo de sedes"/></div>
    <div className="ops-details"><label>Tipo de sede<select value={filter} onChange={e=>{setFilter(e.target.value);setSelection('');}}>{['Todas','Albergue','Acopio'].map(t=><option key={t}>{t}</option>)}</select></label>
    <div className="form-group" style={{ marginBottom: '.8rem' }}><span className="field-label-row">Sede</span><CatalogSelect label="Sede" value={selected?.key||''} onChange={e=>setSelection(e.target.value)}><option value="">Seleccionar sede</option>{sites.map(s=><option key={s.key} value={s.key}>{s.nombre}</option>)}</CatalogSelect></div>
    <div aria-live="polite">{selected?<><h3>{selected.nombre}</h3><p>{selected.direccion} · {selected.nombre_distrito}</p><p>{selected.type==='Albergue'?`Ocupación: ${formatInteger(selected.aforo_actual)} de ${formatInteger(selected.capacidad_maxima)} personas`:`Inventario: ${formatNumber(selected.peso_actual_kg)} de ${formatNumber(selected.capacidad_max_kg)} kg`}</p>{!located.includes(selected)&&<p>Ubicación pendiente de registro.</p>}</>:<p>{located.length ? 'Toca un marcador para consultar la sede.' : 'No hay sedes con coordenadas para este filtro.'}</p>}</div></div></div></section>;
}
