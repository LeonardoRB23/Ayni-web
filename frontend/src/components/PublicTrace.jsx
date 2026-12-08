import React, { useState } from 'react';
import { api } from '../services/api';

export default function PublicTrace() {
  const [query,setQuery]=useState('');
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function search(event) {
    event.preventDefault();setBusy(true);setError('');setResult(null);
    try { const response=await api.post('/public/trazabilidad',{consulta:query});setResult(response.lotes); }
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <main className="public-trace">
    <a href="#inicio">← Volver a Ayni</a>
    <h1>El recorrido de tu ayuda</h1>
    <p>Consulta tu aporte con el código completo del acta o tu documento.</p>
    <form onSubmit={search} className="trace-search">
      <label>Acta o documento<input required minLength={6} maxLength={40} value={query} onChange={e=>setQuery(e.target.value)} placeholder="ACT-2026-… o documento" /></label>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Consultando…':'Consultar aporte'}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {result && !result.length && <p>No se encontraron aportes con ese dato.</p>}
    {result?.map((lot,index)=><article key={index} className="card">
      <h2>{lot.codigo_acta} · {lot.insumo}</h2>
      <ol className="trace-timeline">
        <li><h3>Recibido en {lot.acopio}</h3><p>{lot.donado} {lot.unidad} · {lot.fecha_recepcion ? new Date(lot.fecha_recepcion).toLocaleDateString('es-PE') : 'Fecha por confirmar'}</p></li>
        <li><h3>Reserva en acopio</h3><p>{lot.reserva} {lot.unidad} disponibles.</p></li>
        {lot.despachos.map((shipment,i)=><li key={i}><h3>{shipment.albergue}</h3>
          <p>Guía {shipment.guia} · {shipment.enviado} {lot.unidad} enviados · {shipment.recibido} recibidos</p>
          {shipment.fecha && <p>{new Date(shipment.fecha).toLocaleDateString('es-PE')}</p>}
          {shipment.destinos.map((end,j)=><p key={j}>{end.cantidad} {lot.unidad} · {end.familia ? 'Familia '+end.familia : end.uso?.replaceAll('_',' ')} {end.turno || ''}{end.fecha && ' · '+new Date(end.fecha).toLocaleDateString('es-PE')}</p>)}
          {!shipment.destinos.length && <p>Pendiente de distribución final.</p>}
        </li>)}
      </ol>
    </article>)}
  </main>;
}
