import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Inbox,
  Mail,
  PackageCheck,
  PackagePlus,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Truck,
  XCircle
} from 'lucide-react';
import CatalogSelect from './CatalogSelect';
import ConfirmationModal from './ConfirmationModal';
import DonationLot, { newLot, donationLine } from './DonationLot';
import InventoryLines, { useInventory } from './InventoryLines';
import ModuleTabs from './ModuleTabs';
import NewDonor from './NewDonor';
import OperationModal from './OperationModal';
import ReceiptForm from './ReceiptForm';
import { TableSkeleton } from './Skeleton';
import Tooltip, { InfoTip } from './Tooltip';
import { permissions } from '../services/permissions';
import { api } from '../services/api';
import { formatInteger, formatNumber } from '../utils/format';

export default function LogisticaMacroView({ maestros, user, onGlobalRefresh }) {
  const access = permissions(user);
  const [tab, setTab] = useState(() => (access.logistics ? 'donaciones' : 'guias'));
  const [donorSearch, setDonorSearch] = useState('');
  const [needs, setNeeds] = useState([]);
  const [recent, setRecent] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [reviewReq, setReviewReq] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(0);
  const [reviewClose, setReviewClose] = useState(0);
  const [reviewLots, setReviewLots] = useState([]);
  const [reviewObs, setReviewObs] = useState('');
  const [busyReqId, setBusyReqId] = useState(null);
  const [guideKey, setGuideKey] = useState(() => crypto.randomUUID());
  const [donationKey, setDonationKey] = useState(() => crypto.randomUUID());
  const [alertasFefo, setAlertasFefo] = useState([]);
  const [guias, setGuias] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [donModalClose, setDonModalClose] = useState(0);
  const [confirmModal, setConfirmModal] = useState(null);

  const [donForm, setDonForm] = useState({
    codigo_acta: 'Se asignará al guardar',
    id_donante: '',
    id_acopio: maestros?.acopios?.[0]?.id_acopio || '',
    modalidad_entrega: !access.logistics && access.directShelterDonation ? 'DIRECTA_ALBERGUE' : 'DEJA_EN_ACOPIO',
    id_emergencia_destino: '',
    id_albergue_destino: !access.logistics && access.directShelterDonation ? (maestros?.albergues?.[0]?.id_albergue || '') : '',
    observaciones: ''
  });

  function searchDonor(value) {
    setDonorSearch(value);
    const matches = maestros.donantes.filter((d) => d.num_documento === value.trim());
    setDonForm((current) => ({
      ...current,
      id_donante: matches.length === 1 ? matches[0].id_donante : ''
    }));
  }

  const [lotesDon, setLotesDon] = useState([newLot()]);

  const [guiaForm, setGuiaForm] = useState({
    numero_guia: 'Se asignará al guardar',
    id_acopio: maestros?.acopios?.[0]?.id_acopio || 1,
    id_albergue: maestros?.albergues?.[0]?.id_albergue || 1,
    placa_vehiculo: '',
    conductor_nombre: '',
    observacion: ''
  });
  const [itemsGuia, setItemsGuia] = useState([
    { id_insumo: maestros?.insumos?.[0]?.id_insumo || 1, cantidad_solicitada: 1 }
  ]);
  const depotStock = useInventory('acopio', access.logistics ? guiaForm.id_acopio : null);

  useEffect(() => {
    setItemsGuia([{ id_insumo: '', cantidad_solicitada: '' }]);
  }, [guiaForm.id_acopio]);

  const [tramosAsignados, setTramosAsignados] = useState([]);

  const cargarDatosLogistica = async () => {
    setInitialLoading(true);
    try {
      const [resAlertas, resGuias] = await Promise.all([
        api.get('/views/alertas-vencimiento'),
        api.get('/catalogs/guias-despacho')
      ]);
      const [donations, reqRes] = access.logistics
        ? await Promise.all([
            api.get('/transactions/logistica/donaciones'),
            api.get('/transactions/logistica/solicitudes-donacion')
          ])
        : [{ data: [] }, { data: [] }];
      setRecent(donations.data || []);
      setPendingRequests(reqRes.data || []);
      if (access.logistics) {
        setNeeds(
          (await api.get('/views/tablero-semaforo')).data.filter((row) =>
            ['ROJO', 'NARANJA'].includes(row.nivel_semaforo)
          )
        );
      }
      setAlertasFefo(resAlertas.data || []);
      setGuias(
        (resGuias.data || []).filter(
          (g) =>
            access.superAdmin ||
            (access.orgAdmin &&
              (g.id_org_acopio === user.id_organizacion ||
                g.id_org_albergue === user.id_organizacion)) ||
            user.asignaciones?.some(
              (a) => a.id_acopio === g.id_acopio || a.id_albergue === g.id_albergue
            )
        )
      );
    } catch (_) {
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    cargarDatosLogistica();
  }, []);

  const handleRegistrarDonacion = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    const donanteObj = (maestros?.donantes || []).find(
      (d) => Number(d.id_donante) === Number(donForm.id_donante)
    );
    const acopioObj = (maestros?.acopios || []).find(
      (a) => Number(a.id_acopio) === Number(donForm.id_acopio)
    );
    const totalUnidades = lotesDon.reduce((s, l) => s + Number(l.cantidad || 0), 0);

    try {
      const res = await api.post('/transactions/logistica/donaciones', {
        ...donForm,
        id_usuario_recibe: user?.id_usuario || 9,
        lotes: lotesDon.map((lot) => donationLine(lot, maestros.insumos)),
        clave_idempot: donationKey
      });
      setDonModalClose((v) => v + 1);
      setConfirmModal({
        title: 'Donación registrada',
        detail: `Acta ${res.codigo_acta}`,
        message: 'Los lotes ingresaron correctamente al inventario del centro de acopio.',
        details: [
          { label: 'Código de acta', value: res.codigo_acta, mono: true },
          { label: 'Donante', value: donanteObj?.nombre || 'Registrado' },
          { label: 'Centro de acopio', value: acopioObj?.nombre || '' },
          { label: 'Modalidad', value: donForm.modalidad_entrega.replaceAll('_', ' ') },
          {
            label: 'Lotes ingresados',
            value: res.lotes_generados?.length
              ? `${res.lotes_generados.join(', ')} (${formatNumber(totalUnidades)} u.)`
              : `${formatInteger(lotesDon.length)} lotes (${formatNumber(totalUnidades)} u.)`,
            mono: Boolean(res.lotes_generados?.length)
          }
        ]
      });
      setDonationKey(crypto.randomUUID());
      setLotesDon([newLot()]);
      setDonForm({
        ...donForm,
        codigo_acta: 'Se asignará al guardar',
        observaciones: ''
      });
      await cargarDatosLogistica();
      if (onGlobalRefresh) onGlobalRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        oraCode: err.oraCode,
        domainCode: err.domainCode,
        title: err.title || 'No se pudo registrar la donación',
        message: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDespacharGuia = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    setTramosAsignados([]);
    const acopioObj = (maestros?.acopios || []).find(
      (a) => Number(a.id_acopio) === Number(guiaForm.id_acopio)
    );
    const albergueObj = (maestros?.albergues || []).find(
      (al) => Number(al.id_albergue) === Number(guiaForm.id_albergue)
    );
    try {
      const res = await api.post('/transactions/logistica/despachos-fefo', {
        ...guiaForm,
        id_usuario_despacha: user?.id_usuario || 9,
        items: itemsGuia,
        clave_idempot: guideKey
      });
      depotStock.reload();
      setItemsGuia([{ id_insumo: '', cantidad_solicitada: '' }]);
      const tramos = res.tramos_fefo || [];
      setTramosAsignados(tramos);
      setConfirmModal({
        title: 'Guía despachada (FEFO)',
        detail: `Guía ${res.numero_guia}`,
        message: 'El envío quedó en tránsito y el albergue ya puede confirmar su recepción.',
        details: [
          { label: 'Número de guía', value: res.numero_guia, mono: true },
          { label: 'Centro de origen', value: acopioObj?.nombre || '' },
          { label: 'Albergue destino', value: albergueObj?.nombre || '' },
          { label: 'Vehículo / Conductor', value: [guiaForm.placa_vehiculo, guiaForm.conductor_nombre].filter(Boolean).join(' · ') || 'No especificado' },
          { label: 'Tramos FEFO asignados', value: `${formatInteger(tramos.length)} lotes` }
        ]
      });
      setGuideKey(crypto.randomUUID());
      setGuiaForm({
        ...guiaForm,
        numero_guia: 'Se asignará al guardar',
        placa_vehiculo: '',
        conductor_nombre: '',
        observacion: ''
      });
      await cargarDatosLogistica();
      if (onGlobalRefresh) onGlobalRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        oraCode: err.oraCode,
        domainCode: err.domainCode,
        title: err.title || 'No se pudo despachar la guía',
        message: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  const openReviewModal = (reqItem) => {
    setFeedback(null);
    setReviewReq(reqItem);
    setReviewLots(
      (reqItem.lotes || []).map((l) => ({
        ...l,
        cantidad_real: String(l.cantidad),
        fecha_vencimiento_real: l.fecha_vencimiento || ''
      }))
    );
    setReviewObs(reqItem.observaciones || '');
    setReviewOpen((v) => v + 1);
  };

  const handleAcceptRequest = async (e) => {
    e.preventDefault();
    if (!reviewReq) return;
    setBusyReqId(reviewReq.id_donacion);
    setFeedback(null);
    try {
      const res = await api.post(
        `/transactions/logistica/solicitudes-donacion/${reviewReq.id_donacion}/aceptar`,
        {
          observaciones: reviewObs,
          lotes_recibidos: reviewLots.map((l) => ({
            id_det_donacion: l.id_det_donacion,
            cantidad: Number(l.cantidad_real),
            fecha_vencimiento: l.es_perecible ? l.fecha_vencimiento_real || null : null
          }))
        }
      );
      const acceptedDonante = reviewReq.donante_nombre;
      setReviewClose((v) => v + 1);
      setReviewReq(null);
      setConfirmModal({
        title: 'Recepción física confirmada',
        detail: `Acta ${res.codigo_acta}`,
        message: res.message,
        details: [
          { label: 'Donante', value: acceptedDonante },
          { label: 'Código de acta', value: res.codigo_acta, mono: true },
          {
            label: 'Lotes ingresados a stock',
            value: (res.lotes_aceptados || []).join(', '),
            mono: true
          }
        ]
      });
      depotStock.reload();
      await cargarDatosLogistica();
      if (onGlobalRefresh) await onGlobalRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        oraCode: err.oraCode,
        title: err.title || 'No se pudo confirmar la recepción',
        message: err.message
      });
    } finally {
      setBusyReqId(null);
    }
  };

  const handleRejectRequest = async (reqItem) => {
    setBusyReqId(reqItem.id_donacion);
    setFeedback(null);
    try {
      const res = await api.post(
        `/transactions/logistica/solicitudes-donacion/${reqItem.id_donacion}/rechazar`,
        { motivo: 'No recibida / cancelada por el centro de acopio' }
      );
      setConfirmModal({
        title: 'Solicitud cancelada',
        detail: `Código ${res.codigo_acta}`,
        message: res.message,
        details: [
          { label: 'Donante', value: reqItem.donante_nombre },
          { label: 'Impacto en inventario', value: 'Ninguno (0 unidades ingresadas)' }
        ]
      });
      await cargarDatosLogistica();
    } catch (err) {
      setFeedback({
        type: 'error',
        title: err.title || 'No se pudo cancelar la solicitud',
        message: err.message
      });
    } finally {
      setBusyReqId(null);
    }
  };

  const inTransitCount = guias.filter((g) => g.estado === 'EN_TRANSITO').length;

  const needsTone = needs.some((n) => n.nivel_semaforo === 'ROJO') ? 'danger' : needs.length ? 'warning' : '';
  const alertsTone = alertasFefo.some((a) => a.nivel_alerta_fefo === 'VENCIDO')
    ? 'danger'
    : alertasFefo.length
    ? 'warning'
    : '';

  // Gestor de acopio: solicitudes web pendientes, recibir donaciones presenciales, despachar y seguir envíos.
  // Jefe de albergue: una sola página para recibir guías y donaciones directas.
  const tabs = access.logistics
    ? [
        {
          id: 'solicitudes',
          label: 'Solicitudes web',
          icon: Inbox,
          badge: pendingRequests.length ? formatInteger(pendingRequests.length) : undefined,
          badgeTone: pendingRequests.length ? 'warning' : ''
        },
        {
          id: 'donaciones',
          label: 'Recibir donaciones',
          icon: PackagePlus,
          badge: recent.length ? formatInteger(recent.length) : undefined
        },
        {
          id: 'despacho',
          sections: ['necesidades', 'despacho'],
          label: 'Despachar ayuda',
          icon: Truck,
          badge: needs.length ? formatInteger(needs.length) : undefined,
          badgeTone: needsTone
        },
        {
          id: 'guias',
          sections: ['guias', 'alertas'],
          label: 'Envíos y vencimientos',
          icon: PackageCheck,
          badge: inTransitCount || alertasFefo.length ? formatInteger(inTransitCount + alertasFefo.length) : undefined,
          badgeTone: alertsTone === 'danger' ? 'danger' : inTransitCount || alertasFefo.length ? 'warning' : ''
        }
      ]
    : [
        {
          id: 'guias',
          sections: access.directShelterDonation ? ['guias', 'donaciones'] : ['guias'],
          label: 'Recibir envíos',
          icon: PackageCheck
        }
      ];

  const feedbackBanner = feedback && (
    <div
      className="alert-banner alert-error"
      style={{ flexShrink: 0, marginBottom: '0.75rem' }}
      role="alert"
    >
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
        <AlertTriangle size={20} />
        <div>
          <div style={{ fontWeight: 700 }}>
            {feedback.oraCode && <span className="mono">[{feedback.oraCode}] </span>}
            {feedback.title}
          </div>
          <div style={{ fontSize: '0.84rem', marginTop: '0.15rem' }}>{feedback.message}</div>
        </div>
      </div>
      <button
        className="btn btn-secondary"
        onClick={() => setFeedback(null)}
        style={{ padding: '0.25rem 0.6rem' }}
      >
        Cerrar
      </button>
    </div>
  );

  return (
    <>
      <ModuleTabs
        tabs={tabs}
        activeTab={tab}
        onChange={(next) => {
          setFeedback(null);
          setTab(next);
          if (next === 'despacho') depotStock.reload();
        }}
      >
        {(current) => {
          if (current === 'solicitudes' && access.logistics) {
            return (
              <div className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <Inbox size={18} color="var(--accent)" />
                      Solicitudes de donación recibidas desde la web
                    </div>
                    <div className="card-subtitle">
                      Contacta al donante y confirma la recepción física cuando entregue los bienes. Recién al aceptar se suman al inventario y al Kardex.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={cargarDatosLogistica}
                    disabled={initialLoading}
                  >
                    <RefreshCw size={15} /> Actualizar
                  </button>
                </div>

                {feedbackBanner}

                {initialLoading && !pendingRequests.length ? (
                  <TableSkeleton rows={4} cols={5} />
                ) : !pendingRequests.length ? (
                  <div className="inline-note" style={{ textAlign: 'center', padding: '1.5rem' }}>
                    No hay solicitudes de donación pendientes de entrega física en tu centro de acopio.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: '0.9rem' }}>
                    {pendingRequests.map((req) => (
                      <article
                        key={req.id_donacion}
                        style={{
                          border: '1px solid var(--border)',
                          borderRadius: 14,
                          padding: '1rem 1.1rem',
                          background: '#fffcf9'
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: '0.75rem',
                            flexWrap: 'wrap',
                            marginBottom: '0.7rem'
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <strong className="mono" style={{ fontSize: '0.95rem', color: 'var(--accent)' }}>
                                {req.codigo_acta}
                              </strong>
                              <span className="badge badge-naranja">PENDIENTE DE ENTREGA FÍSICA</span>
                              <span className="badge badge-info">
                                {req.modalidad_entrega === 'RECOJO' ? 'Solicita recojo' : 'Entrega en acopio'}
                              </span>
                            </div>
                            <div style={{ fontWeight: 700, fontSize: '1rem', marginTop: '0.35rem' }}>
                              {req.donante_nombre}{' '}
                              <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                                ({req.tipo_documento} {req.num_documento})
                              </span>
                            </div>
                            <div
                              style={{
                                display: 'flex',
                                gap: '0.9rem',
                                flexWrap: 'wrap',
                                marginTop: '0.3rem',
                                fontSize: '0.84rem'
                              }}
                            >
                              {req.donante_telefono && (
                                <a
                                  href={`tel:${req.donante_telefono}`}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#166b50', fontWeight: 700 }}
                                >
                                  <Phone size={14} /> {req.donante_telefono}
                                </a>
                              )}
                              {req.donante_email && (
                                <a
                                  href={`mailto:${req.donante_email}`}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#2563eb', fontWeight: 600 }}
                                >
                                  <Mail size={14} /> {req.donante_email}
                                </a>
                              )}
                              {req.fecha_estimada_llegada && (
                                <span style={{ color: 'var(--text-secondary)' }}>
                                  Entrega estimada: <strong className="mono">{req.fecha_estimada_llegada}</strong>
                                </span>
                              )}
                            </div>
                            {req.observaciones && (
                              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
                                Nota: {req.observaciones}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-success"
                              disabled={busyReqId === req.id_donacion}
                              onClick={() => openReviewModal(req)}
                            >
                              <CheckCircle2 size={15} /> Confirmar recepción física
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              disabled={busyReqId === req.id_donacion}
                              onClick={() => handleRejectRequest(req)}
                            >
                              <XCircle size={15} /> Cancelar
                            </button>
                          </div>
                        </div>

                        <div className="table-wrap" style={{ marginTop: '0.5rem' }}>
                          <table>
                            <thead>
                              <tr>
                                <th>Lote asignado</th>
                                <th>Insumo ofrecido</th>
                                <th>Cantidad ofrecida</th>
                                <th>Vencimiento</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(req.lotes || []).map((l) => (
                                <tr key={l.id_det_donacion}>
                                  <td className="mono">{l.nro_lote}</td>
                                  <td>
                                    <strong>{l.nombre_insumo}</strong>{' '}
                                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                      ({l.presentacion})
                                    </span>
                                  </td>
                                  <td className="mono">
                                    {formatNumber(l.cantidad)} {l.unidad_medida}
                                  </td>
                                  <td className="mono">{l.fecha_vencimiento || 'No perecible'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                <OperationModal
                  trigger={false}
                  openSignal={reviewOpen}
                  closeSignal={reviewClose}
                  title={reviewReq ? `Confirmar recepción física · ${reviewReq.codigo_acta}` : 'Confirmar recepción física'}
                  feedback={feedback}
                  busy={Boolean(busyReqId)}
                >
                  {reviewReq && (
                    <form onSubmit={handleAcceptRequest}>
                      <div className="inline-note" style={{ marginBottom: '0.9rem' }}>
                        <strong>Donante:</strong> {reviewReq.donante_nombre} ({reviewReq.donante_telefono || 'Sin teléfono'}).<br />
                        Verifica las cantidades que llegaron físicamente (pon <strong>0</strong> si un insumo no llegó). Solo los montos confirmados aquí ingresarán al inventario y al Kardex.
                      </div>

                      <div style={{ display: 'grid', gap: '0.7rem', marginBottom: '0.9rem' }}>
                        {reviewLots.map((l, idx) => (
                          <div
                            key={l.id_det_donacion}
                            className="form-grid"
                            style={{
                              padding: '0.75rem',
                              border: '1px solid var(--border)',
                              borderRadius: 10,
                              background: '#fffaf7',
                              marginBottom: 0
                            }}
                          >
                            <div className="form-field-wide">
                              <div style={{ fontWeight: 700 }}>{l.nombre_insumo}</div>
                              <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                                Lote {l.nro_lote} · Ofrecido: {formatNumber(l.cantidad)} {l.unidad_medida}
                              </div>
                            </div>
                            <label>
                              <span className="field-label-row">Cantidad recibida ({l.unidad_medida})</span>
                              <input
                                type="number"
                                required
                                min="0"
                                step={l.permite_fraccion ? '0.01' : '1'}
                                value={l.cantidad_real}
                                onChange={(e) =>
                                  setReviewLots((rows) =>
                                    rows.map((r, i) =>
                                      i === idx ? { ...r, cantidad_real: e.target.value } : r
                                    )
                                  )
                                }
                              />
                            </label>
                            {l.es_perecible === 1 && (
                              <label>
                                <span className="field-label-row">Vencimiento verificado</span>
                                <input
                                  type="date"
                                  required={Number(l.cantidad_real) > 0}
                                  value={l.fecha_vencimiento_real}
                                  onChange={(e) =>
                                    setReviewLots((rows) =>
                                      rows.map((r, i) =>
                                        i === idx ? { ...r, fecha_vencimiento_real: e.target.value } : r
                                      )
                                    )
                                  }
                                />
                              </label>
                            )}
                          </div>
                        ))}
                      </div>

                      <label style={{ display: 'block', marginBottom: '1rem' }}>
                        <span className="field-label-row">Observaciones de recepción (opcional)</span>
                        <input
                          type="text"
                          maxLength={255}
                          value={reviewObs}
                          onChange={(e) => setReviewObs(e.target.value)}
                          placeholder="Ej. Verificado en buen estado sanitario…"
                        />
                      </label>

                      <div className="form-footer-actions">
                        <button
                          type="submit"
                          className="btn btn-success"
                          disabled={busyReqId === reviewReq.id_donacion}
                        >
                          <CheckCircle2 size={16} />
                          {busyReqId === reviewReq.id_donacion
                            ? 'Confirmando ingreso…'
                            : 'Aceptar y sumar al inventario'}
                        </button>
                      </div>
                    </form>
                  )}
                </OperationModal>
              </div>
            );
          }

          if (current === 'donaciones' && (access.logistics || access.directShelterDonation)) {
            return (
              <div className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <PackagePlus size={18} color="var(--accent)" />
                      Donaciones recibidas
                    </div>
                    <div className="card-subtitle">
                      Registra actas de donación y consulta los últimos ingresos al acopio.
                    </div>
                  </div>

                  <OperationModal
                    onOpen={() => setFeedback(null)}
                    closeSignal={donModalClose}
                    title="Registrar donación"
                    feedback={feedback}
                    busy={loading}
                  >
                    <form onSubmit={handleRegistrarDonacion}>
                      <div className="form-section">
                        <div className="form-section-title">
                          <span className="form-step-badge">1</span>
                          <span>Donante y centro receptor</span>
                        </div>
                        <div style={{ marginBottom: '0.85rem' }}>
                          <NewDonor
                            onSaved={async (id, savedDonor) => {
                              if (onGlobalRefresh) await onGlobalRefresh();
                              setDonorSearch('');
                              setDonForm((currentForm) => ({ ...currentForm, id_donante: id }));
                              setConfirmModal({
                                title: 'Donante registrado',
                                detail: savedDonor?.nombre || '',
                                message: 'El donante ya quedó seleccionado para esta acta.',
                                duration: 2800,
                                details: [
                                  { label: 'Documento', value: `${savedDonor?.tipo_documento} ${savedDonor?.num_documento}`, mono: true },
                                  { label: 'Tipo', value: savedDonor?.tipo_donante?.replaceAll('_', ' ') }
                                ]
                              });
                            }}
                          />
                        </div>

                        <div className="form-grid" style={{ marginBottom: 0 }}>
                          <div className="form-group">
                            <label className="field-label-row">
                              <span>Número del acta</span>
                              <InfoTip text="Correlativo autogenerado por el sistema al guardar." />
                            </label>
                            <input
                              type="text"
                              value={maestros?.codes?.codigo_acta || donForm.codigo_acta}
                              readOnly
                              required
                            />
                          </div>

                          <div className="form-group">
                            <label className="field-label-row">Buscar donante por documento o nombre</label>
                            <input
                              value={donorSearch}
                              onChange={(e) => searchDonor(e.target.value)}
                              placeholder="Ej. 20131370645 o Cruz Roja"
                            />
                          </div>

                          <div className="form-group form-field-wide">
                            <label className="field-label-row">Donante seleccionado</label>
                            <select
                              required
                              value={donForm.id_donante}
                              onChange={(e) =>
                                setDonForm({ ...donForm, id_donante: Number(e.target.value) })
                              }
                            >
                              <option value="">Selecciona un donante de la lista</option>
                              {(maestros?.donantes || [])
                                .filter(
                                  (d) =>
                                    d.id_donante === donForm.id_donante ||
                                    (d.nombre + ' ' + d.num_documento)
                                      .toLowerCase()
                                      .includes(donorSearch.toLowerCase())
                                )
                                .map((d) => (
                                  <option key={d.id_donante} value={d.id_donante}>
                                    {d.nombre} ({d.num_documento})
                                  </option>
                                ))}
                            </select>
                          </div>

                          <div className="form-group form-field-wide">
                            <label className="field-label-row">
                              <span>Centro que recibe la donación</span>
                              {donForm.modalidad_entrega === 'DIRECTA_ALBERGUE' && (
                                <InfoTip text="Si se recibe en la puerta de un albergue sin acopio seleccionado, se vinculará automáticamente al acopio principal o de Recepción Directa de tu organización." />
                              )}
                            </label>
                            {donForm.modalidad_entrega === 'DIRECTA_ALBERGUE' && !access.logistics ? (
                              <input
                                readOnly
                                value="Automático (Punto de Acopio / Recepción Directa de mi organización)"
                              />
                            ) : (
                              <CatalogSelect
                                label="Centro de acopio"
                                placeholder="Buscar o seleccionar centro de acopio…"
                                disabled={!access.superAdmin && (maestros?.acopios?.length || 0) <= 1}
                                value={donForm.id_acopio}
                                onChange={(e) =>
                                  setDonForm({ ...donForm, id_acopio: Number(e.target.value) })
                                }
                              >
                                {(maestros?.acopios || []).map((a) => (
                                  <option key={a.id_acopio} value={a.id_acopio}>
                                    {a.nombre}
                                  </option>
                                ))}
                              </CatalogSelect>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="form-section">
                        <div className="form-section-title">
                          <span className="form-step-badge">2</span>
                          <span>Modalidad y destino de la donación</span>
                        </div>
                        <div className="form-grid" style={{ marginBottom: 0 }}>
                          <label>
                            <span className="field-label-row">¿Cómo se entrega la donación?</span>
                            <select
                              value={donForm.modalidad_entrega}
                              onChange={(e) =>
                                setDonForm({
                                  ...donForm,
                                  modalidad_entrega: e.target.value,
                                  id_albergue_destino: ''
                                })
                              }
                            >
                              <option value="DEJA_EN_ACOPIO">Entrega en acopio</option>
                              <option value="RECOJO">Recojo</option>
                              <option value="DIRECTA_ALBERGUE">Directa a albergue</option>
                            </select>
                          </label>
                          <div className="form-group">
                            <span className="field-label-row">
                              Emergencia destino{' '}
                              {donForm.modalidad_entrega !== 'DIRECTA_ALBERGUE' && '(opcional)'}
                            </span>
                            <CatalogSelect
                              label="Emergencia"
                              placeholder="Sin destino específico"
                              required={donForm.modalidad_entrega === 'DIRECTA_ALBERGUE'}
                              value={donForm.id_emergencia_destino}
                              onChange={(e) =>
                                setDonForm({
                                  ...donForm,
                                  id_emergencia_destino: e.target.value,
                                  id_albergue_destino: ''
                                })
                              }
                            >
                              <option value="">Sin destino específico</option>
                              {maestros?.emergencias?.map((e) => (
                                <option key={e.id_emergencia} value={e.id_emergencia}>
                                  {e.nombre}
                                </option>
                              ))}
                            </CatalogSelect>
                          </div>
                          {donForm.modalidad_entrega === 'DIRECTA_ALBERGUE' && (
                            <div className="form-group form-field-wide">
                              <span className="field-label-row">Albergue destino</span>
                              <CatalogSelect
                                label="Albergue"
                                placeholder="Seleccionar albergue destino…"
                                required
                                value={donForm.id_albergue_destino}
                                onChange={(e) =>
                                  setDonForm({ ...donForm, id_albergue_destino: e.target.value })
                                }
                              >
                                <option value="">Selecciona</option>
                                {maestros?.albergues
                                  ?.filter(
                                    (a) => a.id_emergencia === Number(donForm.id_emergencia_destino)
                                  )
                                  .map((a) => (
                                    <option key={a.id_albergue} value={a.id_albergue}>
                                      {a.nombre}
                                    </option>
                                  ))}
                              </CatalogSelect>
                            </div>
                          )}
                          <label className="form-field-wide">
                            <span className="field-label-row">Observaciones (opcional)</span>
                            <textarea
                              rows={2}
                              maxLength={255}
                              placeholder="Ej. Donación recibida en cajas selladas, buen estado de conservación…"
                              value={donForm.observaciones}
                              onChange={(e) =>
                                setDonForm({ ...donForm, observaciones: e.target.value })
                              }
                            />
                          </label>
                        </div>
                      </div>

                      <div className="form-section">
                        <div className="form-section-title">
                          <span className="form-step-badge">3</span>
                          <span>Productos y lotes recibidos ({formatInteger(lotesDon.length)})</span>
                        </div>

                        {lotesDon.map((lot, idx) => (
                          <DonationLot
                            key={idx}
                            lot={lot}
                            masters={maestros}
                            index={idx}
                            actaPreview={maestros?.codes?.codigo_acta}
                            update={(patch) =>
                              setLotesDon((rows) =>
                                rows.map((row, i) => (i === idx ? { ...row, ...patch } : row))
                              )
                            }
                            remove={
                              lotesDon.length > 1
                                ? () => setLotesDon((rows) => rows.filter((_, i) => i !== idx))
                                : null
                            }
                          />
                        ))}
                      </div>

                      <div className="form-footer-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setLotesDon([...lotesDon, newLot()])}
                        >
                          <Plus size={15} /> Agregar otro producto
                        </button>

                        <button type="submit" className="btn btn-primary" disabled={loading}>
                          <PackagePlus size={16} />
                          {loading ? 'Guardando…' : 'Guardar donación'}
                        </button>
                      </div>
                    </form>
                  </OperationModal>
                </div>

                {feedbackBanner}

                {initialLoading ? (
                  <TableSkeleton rows={6} cols={5} />
                ) : (
                  <div className="table-wrap">
                    {recent.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Acta</th>
                            <th>Donante</th>
                            <th>Fecha</th>
                            <th>Centro de acopio</th>
                            <th>Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recent.map((d) => (
                            <tr key={d.id_donacion}>
                              <td className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                                {d.codigo_acta}
                              </td>
                              <td style={{ fontWeight: 600 }}>{d.donante}</td>
                              <td className="mono">
                                {new Date(d.fecha_registro).toLocaleDateString('es-PE')}
                              </td>
                              <td>{d.acopio}</td>
                              <td>
                                <span className="badge badge-verde">{d.estado}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p style={{ padding: '1rem' }}>
                        Aún no hay donaciones registradas en este acopio.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          }

          if (current === 'despacho' && access.logistics) {
            return (
              <section className="card admin-form-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <Truck size={18} color="#166b50" />
                      Despachar ayuda a albergue
                      <InfoTip text="Trazabilidad FEFO (First Expired, First Out): el sistema elige automáticamente los lotes con vencimiento más próximo." />
                    </div>
                    <div className="card-subtitle">
                      Define ruta, vehículo y cantidades solicitadas para generar una guía de despacho.
                    </div>
                  </div>
                </div>

                <div className="admin-form-body">
                  {feedbackBanner}

                  <form onSubmit={handleDespacharGuia}>
                    <div className="admin-split-form">
                      <div className="form-section" style={{ marginBottom: 0 }}>
                        <div className="form-section-title">
                          <span className="form-step-badge">1</span>
                          <span>Ruta y transporte</span>
                        </div>
                        <div className="form-grid" style={{ marginBottom: 0 }}>
                          <div className="form-group">
                            <label className="field-label-row">Número de Guía</label>
                            <input
                              type="text"
                              value={maestros?.codes?.numero_guia || guiaForm.numero_guia}
                              readOnly
                              required
                            />
                          </div>

                          <div className="form-group form-field-wide">
                            <label className="field-label-row">Centro desde donde sale la ayuda</label>
                            <CatalogSelect
                              label="Centro de acopio"
                              placeholder="Seleccionar centro de acopio…"
                              disabled={!access.all}
                              value={guiaForm.id_acopio}
                              onChange={(e) =>
                                setGuiaForm({ ...guiaForm, id_acopio: Number(e.target.value) })
                              }
                            >
                              {(maestros?.acopios || []).map((a) => (
                                <option key={a.id_acopio} value={a.id_acopio}>
                                  {a.nombre}
                                </option>
                              ))}
                            </CatalogSelect>
                          </div>

                          <div className="form-group form-field-wide">
                            <label className="field-label-row">
                              <span>Albergue destino (Red Humanitaria Global)</span>
                              <InfoTip text="Puedes despachar a cualquier albergue activo de la red, incluso si pertenece a otra organización. Solo la organización dueña del albergue podrá confirmar la recepción." />
                            </label>
                            <CatalogSelect
                              label="Albergue"
                              placeholder="Seleccionar albergue destino…"
                              value={guiaForm.id_albergue}
                              onChange={(e) =>
                                setGuiaForm({ ...guiaForm, id_albergue: Number(e.target.value) })
                              }
                            >
                              {(maestros?.albergues || [])
                                .filter((al) => al.estado !== 'CERRADO')
                                .sort(
                                  (a, b) =>
                                    (needs.find((n) => n.id_albergue === a.id_albergue)
                                      ?.orden_criticidad || 99) -
                                    (needs.find((n) => n.id_albergue === b.id_albergue)
                                      ?.orden_criticidad || 99)
                                )
                                .map((al) => (
                                  <option key={al.id_albergue} value={al.id_albergue}>
                                    {al.nombre}
                                    {al.nombre_organizacion ? ` · ${al.nombre_organizacion}` : ''}
                                  </option>
                                ))}
                            </CatalogSelect>
                          </div>

                          <div className="form-group">
                            <label className="field-label-row">Placa del vehículo</label>
                            <input
                              type="text"
                              placeholder="Ej. ABC-456"
                              value={guiaForm.placa_vehiculo}
                              onChange={(e) =>
                                setGuiaForm({ ...guiaForm, placa_vehiculo: e.target.value })
                              }
                            />
                          </div>

                          <div className="form-group">
                            <label className="field-label-row">Nombre del conductor</label>
                            <input
                              placeholder="Ej. Carlos Mendoza Rojas"
                              value={guiaForm.conductor_nombre}
                              onChange={(e) =>
                                setGuiaForm({ ...guiaForm, conductor_nombre: e.target.value })
                              }
                            />
                          </div>

                          <div className="form-group form-field-wide">
                            <label className="field-label-row">Observación del despacho (opcional)</label>
                            <textarea
                              rows={2}
                              maxLength={255}
                              placeholder="Ej. Envío urgente por desabastecimiento de agua y víveres…"
                              value={guiaForm.observacion}
                              onChange={(e) =>
                                setGuiaForm({ ...guiaForm, observacion: e.target.value })
                              }
                            />
                          </div>
                        </div>
                      </div>

                      <div className="form-section" style={{ marginBottom: 0 }}>
                        <div className="form-section-title">
                          <span className="form-step-badge">2</span>
                          <span>Insumos solicitados</span>
                        </div>
                        <InventoryLines
                          inventory={depotStock}
                          items={itemsGuia}
                          onChange={setItemsGuia}
                          quantity="cantidad_solicitada"
                        />

                        {tramosAsignados.length > 0 && (
                          <div
                            style={{
                              marginTop: '1rem',
                              padding: '0.85rem',
                              background: '#faf5f0',
                              borderRadius: 12,
                              border: '1px solid var(--border)'
                            }}
                          >
                            <div
                              style={{
                                fontSize: '0.8rem',
                                fontWeight: 700,
                                color: '#166b50',
                                marginBottom: '0.4rem'
                              }}
                            >
                              Últimos lotes asignados (FEFO):
                            </div>
                            {tramosAsignados.map((tr) => (
                              <div
                                key={tr.id_det_asignacion}
                                className="mono"
                                style={{ fontSize: '0.76rem', padding: '0.2rem 0' }}
                              >
                                • {tr.nombre_insumo} → Lote <strong>{tr.nro_lote}</strong> (Vence:{' '}
                                {tr.fecha_vencimiento
                                  ? String(tr.fecha_vencimiento).slice(0, 10)
                                  : 'N/A'}
                                ) → <strong>{formatNumber(tr.cantidad_enviada)}</strong> u.
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="form-footer-actions">
                      <button
                        type="submit"
                        className="btn btn-success"
                        disabled={
                          loading ||
                          depotStock.loading ||
                          !depotStock.data.length ||
                          !itemsGuia.length
                        }
                      >
                        <Send size={16} />
                        {loading ? 'Despachando…' : 'Despachar ayuda'}
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            );
          }

          if (current === 'necesidades' && access.logistics) {
            return (
              <section className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <Flame size={18} color="#b3261e" />
                      Necesidades prioritarias de albergues
                    </div>
                    <div className="card-subtitle">
                      Albergues con stock por debajo del umbral mínimo o crítico.
                    </div>
                  </div>
                  <Tooltip text="Actualizar alertas desde Oracle">
                    <button className="btn btn-secondary" onClick={cargarDatosLogistica}>
                      <RefreshCw size={15} /> Actualizar
                    </button>
                  </Tooltip>
                </div>

                {initialLoading ? (
                  <TableSkeleton rows={6} cols={5} />
                ) : (
                  <div className="table-wrap">
                    {needs.length ? (
                      <table>
                        <thead>
                          <tr>
                            <th>Albergue</th>
                            <th>Insumo</th>
                            <th>Alerta</th>
                            <th>Cantidad que falta</th>
                            <th>Capacidad libre</th>
                          </tr>
                        </thead>
                        <tbody>
                          {needs.map((row) => (
                            <tr key={row.id_albergue + '-' + row.id_insumo}>
                              <td style={{ fontWeight: 600 }}>{row.nombre_albergue}</td>
                              <td>{row.nombre_insumo}</td>
                              <td>
                                <Tooltip
                                  text={
                                    row.nivel_semaforo === 'ROJO'
                                      ? 'Nivel crítico: requiere reposición inmediata'
                                      : 'Nivel mínimo: programar reposición pronta'
                                  }
                                >
                                  <span
                                    className={`badge ${
                                      row.nivel_semaforo === 'ROJO' ? 'badge-rojo' : 'badge-naranja'
                                    }`}
                                  >
                                    {row.nivel_semaforo}
                                  </span>
                                </Tooltip>
                              </td>
                              <td className="mono" style={{ fontWeight: 700 }}>
                                {formatNumber(Math.max(0, row.stock_minimo - row.stock_actual))}{' '}
                                {row.unidad_medida}
                              </td>
                              <td className="mono">
                                {formatNumber(row.capacidad_libre_kg)} kg ·{' '}
                                {formatNumber(row.capacidad_libre_m3)} m³
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p style={{ padding: '1rem' }}>No hay alertas de abastecimiento.</p>
                    )}
                  </div>
                )}
              </section>
            );
          }

          if (current === 'guias') {
            return (
              <div className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <PackageCheck size={18} color="var(--accent)" />
                      Envíos y recepción de ayuda
                    </div>
                    <div className="card-subtitle">
                      Seguimiento de guías despachadas y confirmación física en albergue.
                    </div>
                  </div>
                  <Tooltip text="Recargar listado de guías">
                    <button className="btn btn-secondary" onClick={cargarDatosLogistica}>
                      <RefreshCw size={15} /> Actualizar
                    </button>
                  </Tooltip>
                </div>

                {feedbackBanner}

                {initialLoading ? (
                  <TableSkeleton rows={6} cols={6} />
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>N° Guía</th>
                          <th>Origen → Albergue destino</th>
                          <th>Vehículo / Conductor</th>
                          <th>Estado</th>
                          <th>Lotes enviados</th>
                          <th>Recepción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {guias.map((g) => (
                          <tr key={g.id_asignacion}>
                            <td>
                              <span className="mono" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                                {g.numero_guia}
                              </span>
                            </td>
                            <td>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                De: {g.nombre_acopio}
                                {g.nombre_org_acopio ? ` (${g.nombre_org_acopio})` : ''}
                              </div>
                              <div style={{ fontWeight: 700 }}>
                                A: {g.nombre_albergue}
                                {g.nombre_org_albergue ? ` (${g.nombre_org_albergue})` : ''}
                              </div>
                              {g.id_org_acopio && g.id_org_albergue && g.id_org_acopio !== g.id_org_albergue && (
                                <span className="badge badge-purple" style={{ marginTop: '0.25rem' }}>
                                  Despacho inter-organización
                                </span>
                              )}
                            </td>
                            <td style={{ fontSize: '0.79rem' }}>
                              <span className="mono">{g.placa_vehiculo || '—'}</span> •{' '}
                              {g.conductor_nombre || 'Sin conductor'}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  g.estado === 'RECIBIDA'
                                    ? 'badge-verde'
                                    : g.estado === 'RECIBIDA_CON_MERMA'
                                    ? 'badge-naranja'
                                    : 'badge-info'
                                }`}
                              >
                                {g.estado.replaceAll('_', ' ')}
                              </span>
                            </td>
                            <td>
                              {(g.detalles || []).map((d) => (
                                <div
                                  key={d.id_det_asignacion}
                                  className="mono"
                                  style={{ fontSize: '0.74rem' }}
                                >
                                  • {d.nombre_insumo} [{d.nro_lote}]: Env=
                                  {formatNumber(d.cantidad_enviada)} | Rec=
                                  {formatNumber(d.cantidad_recibida)} | Disp=
                                  {formatNumber(d.cantidad_disponible)}
                                </div>
                              ))}
                            </td>
                            <td>
                              {access.distribute &&
                              g.estado === 'EN_TRANSITO' &&
                              (access.superAdmin || g.id_org_albergue === user.id_organizacion) ? (
                                <ReceiptForm
                                  guide={g}
                                  onSuccess={async (summary) => {
                                    await cargarDatosLogistica();
                                    await onGlobalRefresh?.();
                                    setConfirmModal({
                                      title: 'Recepción confirmada',
                                      detail: `Guía ${summary.guide.numero_guia}`,
                                      message:
                                        'El inventario del albergue fue actualizado con las cantidades recibidas.',
                                      details: [
                                        { label: 'Albergue', value: summary.guide.nombre_albergue },
                                        {
                                          label: 'Total recibido',
                                          value: `${formatNumber(summary.totalReceived)} de ${formatNumber(summary.totalSent)} u.`
                                        },
                                        {
                                          label: 'Diferencia / Merma',
                                          value:
                                            summary.missing > 0
                                              ? `-${formatNumber(summary.missing)} u.`
                                              : 'Sin merma (100% conforme)'
                                        }
                                      ]
                                    });
                                  }}
                                />
                              ) : g.estado === 'EN_TRANSITO' ? (
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                  Esperando confirmación de {g.nombre_org_albergue || 'albergue destino'}
                                </span>
                              ) : (
                                <span>{g.estado.replaceAll('_', ' ')}</span>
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
          }

          return (
            <div className="card panel-card">
              <div className="card-header">
                <div>
                  <div className="card-title">
                    <Clock size={18} color="#915600" />
                    Alertas de vencimiento (FEFO)
                  </div>
                  <div className="card-subtitle">
                    Lotes vencidos o próximos a vencer en centros de acopio y albergues.
                  </div>
                </div>
                <Tooltip text="Recargar alertas de vencimiento">
                  <button className="btn btn-secondary" onClick={cargarDatosLogistica}>
                    <RefreshCw size={15} /> Actualizar
                  </button>
                </Tooltip>
              </div>

              {initialLoading ? (
                <TableSkeleton rows={6} cols={8} />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Nivel Alerta</th>
                        <th>Ubicación</th>
                        <th>Almacén</th>
                        <th>Insumo</th>
                        <th>N° Lote</th>
                        <th>Vencimiento</th>
                        <th>Días Restantes</th>
                        <th>Saldo disponible</th>
                        <th>Documento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alertasFefo.map((al, i) => (
                        <tr key={`${al.tipo_ubicacion}-${al.id_registro_lote}-${i}`}>
                          <td>
                            <Tooltip
                              text={
                                al.nivel_alerta_fefo === 'VENCIDO'
                                  ? 'Lote expirado: bloqueado para entrega o despacho'
                                  : al.nivel_alerta_fefo === 'CRITICO_7_DIAS'
                                  ? 'Vence en 7 días o menos: priorizar salida inmediata'
                                  : 'Próximo a vencer: monitorear rotación FEFO'
                              }
                            >
                              <span
                                className={`badge ${
                                  al.nivel_alerta_fefo === 'VENCIDO'
                                    ? 'badge-rojo'
                                    : al.nivel_alerta_fefo === 'CRITICO_7_DIAS'
                                    ? 'badge-naranja'
                                    : 'badge-info'
                                }`}
                              >
                                {al.nivel_alerta_fefo.replaceAll('_', ' ')}
                              </span>
                            </Tooltip>
                          </td>
                          <td className="mono" style={{ fontSize: '0.76rem' }}>
                            {al.tipo_ubicacion}
                          </td>
                          <td style={{ fontWeight: 600 }}>{al.nombre_ubicacion}</td>
                          <td>
                            <div>{al.nombre_insumo}</div>
                            <div
                              className="mono"
                              style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}
                            >
                              {al.sku}
                            </div>
                          </td>
                          <td className="mono" style={{ fontWeight: 700, color: '#915600' }}>
                            {al.nro_lote}
                          </td>
                          <td className="mono">{String(al.fecha_vencimiento).slice(0, 10)}</td>
                          <td
                            className="mono"
                            style={{
                              fontWeight: 700,
                              color: al.dias_para_vencer < 0 ? '#b3261e' : '#915600'
                            }}
                          >
                            {formatInteger(al.dias_para_vencer)} días
                          </td>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            {formatNumber(al.saldo_comprometido)} {al.unidad_medida}
                          </td>
                          <td className="mono" style={{ fontSize: '0.76rem' }}>
                            {al.documento_origen}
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

      <ConfirmationModal
        open={Boolean(confirmModal)}
        title={confirmModal?.title}
        detail={confirmModal?.detail}
        message={confirmModal?.message}
        details={confirmModal?.details}
        duration={confirmModal?.duration ?? 4000}
        onClose={() => setConfirmModal(null)}
      />
    </>
  );
}
