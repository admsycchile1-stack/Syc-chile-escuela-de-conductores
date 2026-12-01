import React, { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import api from '../../api/axios';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import { formatDate, formatCurrency, formatNumberInput, parseNumberInput } from '../../utils/formatters';
import FileDrop from '../../components/common/FileDrop';
import ContractDialog from './ContractDialog';
import DriveStudentCard from './DriveStudentCard';
import StudentFileLink from './StudentFileLink';
import StudentFormDialog from './StudentFormDialog';
import MoodleEnrollmentCard from './MoodleEnrollmentCard';
import { paymentMethods, paymentMethodLabel } from './paymentMethods';
import './alumnos.css';
import {
  HiOutlineArrowLeft, HiOutlineUser, HiOutlineAcademicCap, HiOutlinePencil,
  HiOutlineCalendar, HiOutlineCash, HiOutlineClipboardCheck, HiOutlinePlus,
  HiOutlineTrash, HiOutlineCheckCircle, HiOutlineXCircle,
  HiOutlineDocumentText, HiOutlineIdentification,
} from 'react-icons/hi';

const ProfileFields = ({ fields }) => (
  <dl className="student-profile-fields">
    {fields.map(([label, value]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value == null || value === '' ? <span className="text-dark-400">Sin registrar</span> : value}</dd>
      </div>
    ))}
  </dl>
);

const AlumnoDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const payments = useRef(null);
  const [alumno, setAlumno] = useState(null);
  const [examenes, setExamenes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPagoModal, setShowPagoModal] = useState(false);
  const [showContract, setShowContract] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [savedStudentId, setSavedStudentId] = useState(null);
  const [pagoForm, setPagoForm] = useState({ monto: '', fecha: '', metodo_pago: '' });
  const [comprobanteFile, setComprobanteFile] = useState(null);
  const [pagoError, setPagoError] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [uploads, setUploads] = useState({});
  const [driveRevision, setDriveRevision] = useState(0);
  const refreshDrive = () => setDriveRevision((current) => current + 1);

  const alumnoId = alumno?.id;
  useEffect(() => {
    if (hash !== '#pagos' || String(alumnoId) !== id) return;
    payments.current?.focus({ preventScroll: true });
    payments.current?.scrollIntoView({ block: 'start' });
  }, [hash, alumnoId, id]);

  const fetchAlumno = async () => {
    try {
      const res = await api.get(`/alumnos/${id}`);
      setAlumno(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const fetchExamenes = async () => {
    try {
      const res = await api.get(`/examenes/${id}`);
      setExamenes(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const handleProfileSaved = (updated) => {
    setAlumno((current) => {
      if (current?.id !== updated.id) return current;
      return {
        ...current,
        ...updated,
        saldo_pendiente: updated.valor_curso == null ? null : Number(updated.valor_curso) - Number(current.total_pagado || 0),
      };
    });
    setEditingStudentId(null);
    setSavedStudentId(updated.id);
    refreshDrive();
  };

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const [alumnoRes, examenesRes] = await Promise.all([
          api.get(`/alumnos/${id}`),
          api.get(`/examenes/${id}`),
        ]);

        setAlumno(alumnoRes.data);
        setExamenes(examenesRes.data);
      } catch (err) {
        console.error('Error:', err);
      } finally {
        setLoading(false);
      }
    };

    loadInitialData();
  }, [id]);

  const handleExamenToggle = async (field, value) => {
    try {
      const update = { [field]: value };
      if (value && !examenes[`${field}_fecha`]) {
        update[`${field}_fecha`] = new Date().toISOString().split('T')[0];
      }
      if (!value) {
        update[`${field}_fecha`] = null;
      }
      await api.put(`/examenes/${id}`, update);
      fetchExamenes();
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const handleExamenFecha = async (field, value) => {
    try {
      await api.put(`/examenes/${id}`, { [field]: value || null });
      fetchExamenes();
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const handlePagoSubmit = async (e) => {
    e.preventDefault();
    setPagoError('');
    setSavingPayment(true);
    try {
      const formData = new FormData();
      formData.append('alumno_id', id);
      formData.append('monto', parseNumberInput(pagoForm.monto));
      formData.append('fecha', pagoForm.fecha);
      formData.append('metodo_pago', pagoForm.metodo_pago);
      if (comprobanteFile) formData.append('comprobante', comprobanteFile);

      await api.post('/pagos', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setShowPagoModal(false);
      setPagoForm({ monto: '', fecha: '', metodo_pago: '' });
      setComprobanteFile(null);
      fetchAlumno();
      refreshDrive();
    } catch (err) {
      setPagoError(err.response?.data?.error || 'Error al registrar pago');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDeletePago = async (pagoId) => {
    if (!window.confirm('¿Eliminar este pago?')) return;
    try {
      await api.delete(`/pagos/${pagoId}`);
      fetchAlumno();
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const handleDocumentoUpload = async (tipo, file) => {
    setUploads((current) => ({ ...current, [tipo]: { busy: true } }));
    try {
      const formData = new FormData();
      formData.append('archivo', file);
      formData.append('tipoDocumento', tipo);
      
      const { data } = await api.post(`/alumnos/${id}/documentos`, formData);
      setAlumno((current) => ({ ...current, [tipo + '_url']: data.url }));
      refreshDrive();
      setUploads((current) => ({ ...current, [tipo]: {} }));
    } catch (err) {
      const error = err.response?.data?.error || 'No se pudo subir el documento.';
      setUploads((current) => ({ ...current, [tipo]: { error } }));
    }
  };

  const handleReceiptUpload = async (paymentId, file) => {
    setUploads((current) => ({ ...current, [paymentId]: { busy: true } }));
    try {
      const formData = new FormData();
      formData.append('comprobante', file);
      const { data } = await api.patch(`/pagos/${paymentId}/comprobante`, formData);
      setAlumno((current) => ({
        ...current,
        pagos: current.pagos.map((pago) => pago.id === paymentId ? data : pago),
      }));
      setUploads((current) => ({ ...current, [paymentId]: { message: 'Comprobante adjuntado.' } }));
      refreshDrive();
    } catch (err) {
      const error = err.response?.data?.error || 'No se pudo adjuntar el comprobante.';
      if (err.response?.status === 409) fetchAlumno();
      setUploads((current) => ({ ...current, [paymentId]: { error } }));
    }
  };

  const handleDocumentoDelete = async (tipo) => {
    const label = tipo === 'cedula' ? 'la cédula' : 'el contrato';
    if (!window.confirm(`¿Eliminar ${label} de este alumno?`)) return;

    try {
      await api.delete(`/alumnos/${id}/documentos/${tipo}`);
      fetchAlumno();
    } catch (err) {
      alert(err.response?.data?.error || 'Error al eliminar documento');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-10 h-10 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!alumno) {
    return (
      <div className="text-center py-12">
        <p className="text-dark-400">Alumno no encontrado</p>
        <button onClick={() => navigate('/alumnos')} className="btn-primary mt-4">Volver</button>
      </div>
    );
  }

  const examFields = [
    { key: 'psicotecnico_1', label: 'Psicotécnico 1' },
    { key: 'psicotecnico_2', label: 'Psicotécnico 2' },
    { key: 'psicotecnico_3', label: 'Psicotécnico 3' },
    { key: 'examen_teorico', label: 'Examen Teórico' },
    { key: 'examen_practico', label: 'Examen Práctico' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => navigate('/alumnos')} aria-label="Volver a Alumnos"
            className="p-2 rounded-xl text-dark-400 hover:text-dark-50 hover:bg-dark-800 transition-all">
            <HiOutlineArrowLeft className="text-xl" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <h1 className="page-title break-words">{alumno.nombre}</h1>
            <p className="text-dark-400 font-mono mt-1">RUT {alumno.rut}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={'/agenda?alumno=' + alumno.id} className="btn-secondary inline-flex items-center gap-2">
            <HiOutlineCalendar aria-hidden="true" /> Agendar clases
          </Link>
          <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={() => {
            setSavedStudentId(null);
            setEditingStudentId(id);
          }}>
            <HiOutlinePencil aria-hidden="true" /> Editar alumno
          </button>
        </div>
      </div>
      {savedStudentId === alumno.id && <p className="text-emerald-800 text-sm" role="status">Datos del alumno guardados.</p>}
      {editingStudentId === id && String(alumno.id) === id && (
        <StudentFormDialog key={id} student={alumno} onClose={() => setEditingStudentId(null)} onSaved={handleProfileSaved} />
      )}

      {/* Info Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Personal Info */}
        <section className="glass-card p-6 min-w-0">
          <h2 className="text-lg font-semibold text-dark-50 mb-3 flex items-center gap-2">
            <HiOutlineUser className="text-primary-400" aria-hidden="true" /> Datos personales
          </h2>
          {!alumno.nombre_detalle && <p className="text-dark-400 text-sm mb-2">Nombres y apellidos por separar.</p>}
          <ProfileFields fields={[
            ...(alumno.nombre_detalle ? [
              ['Nombres', alumno.nombre_detalle.nombres],
              ['Apellido paterno', alumno.nombre_detalle.apellido_paterno],
              ['Apellido materno', alumno.nombre_detalle.apellido_materno],
            ] : []),
            ['Correo electrónico', alumno.email || null],
            ['Teléfono', alumno.telefono || null],
            ['Dirección', alumno.direccion || null],
            ['Edad', alumno.edad],
          ]} />
        </section>
        <section className="glass-card p-6 min-w-0">
          <h2 className="text-lg font-semibold text-dark-50 mb-3 flex items-center gap-2">
            <HiOutlineAcademicCap className="text-primary-400" aria-hidden="true" /> Datos del curso
          </h2>
          <ProfileFields fields={[
            ['Estado del curso', <StatusBadge status={alumno.estado} />],
            ['Instructor', alumno.instructor?.nombre || 'Sin asignar'],
            ['Fecha de inicio', alumno.fecha_inicio && formatDate(alumno.fecha_inicio)],
            ['Fecha de término', alumno.fecha_termino && formatDate(alumno.fecha_termino)],
            ['Medio de pago', alumno.medio_pago ? paymentMethodLabel(alumno.medio_pago) : null],
            ['Valor del curso', alumno.valor_curso == null ? null : formatCurrency(alumno.valor_curso)],
          ]} />
        </section>

        <MoodleEnrollmentCard key={alumno.id} id={alumno.id} rut={alumno.rut} />
        {/* Documents Section */}
        <div className="glass-card p-6 lg:col-span-2">
          <h2 className="text-lg font-semibold text-dark-50 mb-4 flex items-center gap-2">
            <HiOutlineDocumentText className="text-amber-800" /> Documentos del Alumno
          </h2>
          <DriveStudentCard key={alumno.id} id={alumno.id} revision={driveRevision} onSynced={fetchAlumno} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-dark-900/50 p-4 rounded-xl border border-dark-700/30">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-dark-50 flex items-center gap-2">
                  <HiOutlineIdentification className="text-blue-800" /> Cédula de Identidad
                </span>
              </div>
              {alumno.cedula_url ? (
                <div className="flex items-center gap-2 mb-2">
                  <StudentFileLink reference={alumno.cedula_url} label="cédula" />
                  <button
                    type="button"
                    onClick={() => handleDocumentoDelete('cedula')}
                    className="text-red-800 hover:text-red-900 text-xs"
                  >
                    Eliminar
                  </button>
                </div>
              ) : (
                <span className="text-dark-500 text-sm block mb-2">No subida</span>
              )}
              <FileDrop label="Subir cédula" maxSizeMB={50} busy={uploads.cedula?.busy}
                onFile={(file) => handleDocumentoUpload('cedula', file)} />
              {uploads.cedula?.error && <p className="student-upload-error" role="alert">{uploads.cedula.error}</p>}
            </div>

            <div className="bg-dark-900/50 p-4 rounded-xl border border-dark-700/30">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-dark-50 flex items-center gap-2">
                  <HiOutlineDocumentText className="text-blue-800" /> Contrato
                </span>
              </div>
              {alumno.contrato_url ? (
                <div className="flex items-center gap-2 mb-2">
                  <StudentFileLink reference={alumno.contrato_url} label="contrato" />
                  <button
                    type="button"
                    onClick={() => handleDocumentoDelete('contrato')}
                    className="text-red-800 hover:text-red-900 text-xs"
                  >
                    Eliminar
                  </button>
                </div>
              ) : (
                <span className="text-dark-500 text-sm block mb-2">No subido</span>
              )}
              <FileDrop label="Subir contrato" maxSizeMB={50} busy={uploads.contrato?.busy}
                onFile={(file) => handleDocumentoUpload('contrato', file)} />
              {uploads.contrato?.error && <p className="student-upload-error" role="alert">{uploads.contrato.error}</p>}
              <button type="button" className="btn-secondary text-xs mt-2" onClick={() => setShowContract(true)}>
                Generar contrato
              </button>
            </div>
          </div>
        </div>

        {/* Financial Summary */}
        <div className="glass-card p-6">
          <h2 className="text-lg font-semibold text-dark-50 mb-4 flex items-center gap-2">
            <HiOutlineCash className="text-emerald-800" /> Resumen Financiero
          </h2>
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div className="bg-dark-900/50 rounded-xl p-4 text-center">
              <p className="text-dark-400 text-xs mb-1">Valor Curso</p>
              <p className="text-xl font-bold text-dark-50">{alumno.valor_curso ? formatCurrency(alumno.valor_curso) : '-'}</p>
            </div>
            <div className="bg-dark-900/50 rounded-xl p-4 text-center">
              <p className="text-dark-400 text-xs mb-1">Total Pagado</p>
              <p className="text-xl font-bold text-emerald-800">{formatCurrency(alumno.total_pagado || 0)}</p>
            </div>
            <div className="bg-dark-900/50 rounded-xl p-4 text-center col-span-2">
              <p className="text-dark-400 text-xs mb-1">Saldo Pendiente</p>
              <p className={`text-xl font-bold ${alumno.saldo_pendiente > 0 ? 'text-amber-800' : 'text-emerald-800'}`}>
                {alumno.saldo_pendiente !== null ? formatCurrency(alumno.saldo_pendiente) : '-'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Exams */}
      <div className="glass-card p-6">
        <h2 className="text-lg font-semibold text-dark-50 mb-4 flex items-center gap-2">
          <HiOutlineClipboardCheck className="text-blue-800" /> Exámenes
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {examenes && examFields.map(({ key, label }) => (
            <div key={key} className={`rounded-xl p-4 border transition-all ${
              examenes[key]
                ? 'bg-emerald-500/10 border-emerald-500/30'
                : 'bg-dark-900/50 border-dark-700/30'
            }`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-dark-200">{label}</span>
                <button onClick={() => handleExamenToggle(key, !examenes[key])}
                  className={`p-1.5 rounded-lg transition-all ${
                    examenes[key] ? 'text-emerald-800 hover:bg-emerald-500/20' : 'text-dark-500 hover:bg-dark-700'
                  }`}>
                  {examenes[key] ? <HiOutlineCheckCircle className="text-xl" /> : <HiOutlineXCircle className="text-xl" />}
                </button>
              </div>
              <input type="date" value={examenes[`${key}_fecha`] || ''}
                onChange={(e) => handleExamenFecha(`${key}_fecha`, e.target.value)}
                className="input-field text-sm py-1.5" />
            </div>
          ))}
        </div>
      </div>

      <section className="glass-card p-4 sm:p-6 student-payments" id="pagos" ref={payments} tabIndex={-1} aria-labelledby="pagos-titulo">
        <div className="flex items-center justify-between mb-4">
          <h2 id="pagos-titulo" className="text-lg font-semibold text-dark-50 flex items-center gap-2">
            <HiOutlineCash className="text-amber-800" /> Pagos
          </h2>
          <button onClick={() => { setShowPagoModal(true); setPagoError(''); }}
            className="btn-primary flex items-center gap-2 text-sm">
            <HiOutlinePlus /> Registrar Pago
          </button>
        </div>

        {alumno.pagos?.length === 0 ? (
          <p className="text-dark-500 text-center py-6">No hay pagos registrados</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dark-700/50">
                  <th className="table-header">Fecha</th>
                  <th className="table-header">Monto</th>
                  <th className="table-header">Método</th>
                  <th className="table-header">Comprobante</th>
                  <th className="table-header text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-700/30">
                {alumno.pagos?.map((pago) => (
                  <tr key={pago.id} className="hover:bg-dark-800/40 transition-colors">
                    <td className="table-cell">{formatDate(pago.fecha)}</td>
                    <td className="table-cell font-medium text-emerald-800">{formatCurrency(pago.monto)}</td>
                    <td className="table-cell">{paymentMethodLabel(pago.metodo_pago)}</td>
                    <td className="table-cell">
                      {pago.comprobante_url ? (
                        <StudentFileLink reference={pago.comprobante_url} label="comprobante" />
                      ) : (
                        <FileDrop label={'Adjuntar comprobante del pago del ' + formatDate(pago.fecha)} allowEmail
                          busy={uploads[pago.id]?.busy} onFile={(file) => handleReceiptUpload(pago.id, file)} />
                      )}
                      {uploads[pago.id]?.error && <p className="student-upload-error" role="alert">{uploads[pago.id].error}</p>}
                      {uploads[pago.id]?.message && <p className="text-primary-600 text-xs mt-1" role="status">{uploads[pago.id].message}</p>}
                    </td>
                    <td className="table-cell text-right">
                      <button onClick={() => handleDeletePago(pago.id)} aria-label="Eliminar pago" disabled={uploads[pago.id]?.busy}
                        className="p-2 rounded-lg text-dark-400 hover:text-red-800 hover:bg-red-500/10 transition-all">
                        <HiOutlineTrash />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showContract && <ContractDialog alumno={alumno} onGenerated={refreshDrive} onClose={() => setShowContract(false)} />}

      {/* Payment Modal */}
      <Modal isOpen={showPagoModal} onClose={() => { if (!savingPayment) setShowPagoModal(false); }} title="Registrar Pago">
        {pagoError && (
          <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-800 text-sm">{pagoError}</div>
        )}
        <form onSubmit={handlePagoSubmit} className="space-y-4">
          <div>
            <label className="label-field" htmlFor="payment-amount">Monto *</label>
            <input id="payment-amount" type="text" value={pagoForm.monto} onChange={(e) => setPagoForm({ ...pagoForm, monto: formatNumberInput(e.target.value) })}
              className="input-field" required placeholder="1.000" />
          </div>
          <div>
            <label className="label-field" htmlFor="payment-date">Fecha *</label>
            <input id="payment-date" type="date" value={pagoForm.fecha} onChange={(e) => setPagoForm({ ...pagoForm, fecha: e.target.value })}
              className="input-field" required />
          </div>
          <div>
            <label className="label-field" htmlFor="payment-method">Método de Pago</label>
            <select id="payment-method" value={pagoForm.metodo_pago} onChange={(e) => setPagoForm({ ...pagoForm, metodo_pago: e.target.value })}
              className="select-field">
              <option value="">Seleccionar</option>
              {paymentMethods.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="label-field">Comprobante</label>
            <FileDrop label="Seleccionar comprobante" file={comprobanteFile} allowEmail
              onFile={setComprobanteFile} busy={savingPayment} />
          </div>
          <div className="flex gap-3 pt-4 border-t border-dark-700/50">
            <button type="button" onClick={() => setShowPagoModal(false)} disabled={savingPayment} className="btn-secondary flex-1">Cancelar</button>
            <button type="submit" disabled={savingPayment} className="btn-primary flex-1">{savingPayment ? 'Guardando…' : 'Registrar Pago'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AlumnoDetail;
