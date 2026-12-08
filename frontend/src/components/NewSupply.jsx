import React, {useState} from 'react';
import OperationModal from './OperationModal';
import {api} from '../services/api';

export default function NewSupply({base,depot,onSaved}) {
  const [brand,setBrand]=useState('');
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState(null);
  const [close,setClose]=useState(0);
  if(!base || base.sku.startsWith('VAR-')) return null;

  async function save(event) {
    event.preventDefault();
    event.stopPropagation();
    setBusy(true);
    try {
      const result=await api.post('/transactions/insumos',{id_acopio:depot,id_base:base.id_insumo,marca:brand});
      await onSaved(result.id_insumo);
      setClose(n=>n+1);
    } catch(error) {
      setFeedback({type:'error',title:error.title,message:error.message});
    } finally {setBusy(false);}
  }

  return <OperationModal title="Usar otra marca" closeSignal={close} feedback={feedback} busy={busy} onOpen={()=>{setBrand('');setFeedback(null);}}>
    <form onSubmit={save}>
      <p>Usa esta opción si recibiste el mismo tipo de producto en la misma presentación. Si cambió el tamaño o el contenido, elige otra presentación del catálogo.</p>
      <p><strong>{base.nombre}</strong><br/>{base.presentacion} · {base.unidad_medida}</p>
      <label>Marca que figura en el envase<input required maxLength={60} value={brand} onChange={e=>setBrand(e.target.value)} /></label>
      <button className="btn btn-primary" disabled={busy || !brand.trim()}>Usar esta marca en el lote</button>
    </form>
  </OperationModal>;
}
