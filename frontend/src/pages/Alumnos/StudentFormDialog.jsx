import React, { useEffect, useId, useState } from 'react';
import api from '../../api/axios';
import Modal from '../../components/common/Modal';
import { formatRut, formatNumberInput, parseNumberInput } from '../../utils/formatters';
import { paymentMethods } from './paymentMethods';

export const courseStates = { en_curso: 'En curso', finalizado: 'Finalizado', abandonado: 'Abandonado' };

const initialForm = (student) => ({
  nombres: student?.nombre_detalle?.nombres ?? '',
  apellido_paterno: student?.nombre_detalle?.apellido_paterno ?? '',
  apellido_materno: student?.nombre_detalle?.apellido_materno ?? '',
  rut: formatRut(student?.rut),
  email: student?.email ?? '',
  edad: student?.edad ?? '',
  direccion: student?.direccion ?? '',
  telefono: student?.telefono ?? '',
  fecha_inicio: student?.fecha_inicio ?? '',
  fecha_termino: student?.fecha_termino ?? '',
  instructor_id: student?.instructor_id == null ? '' : String(student.instructor_id),
  medio_pago: student?.medio_pago ?? '',
  valor_curso: student?.valor_curso == null ? '' : formatNumberInput(String(student.valor_curso)),
  estado: student?.estado || 'en_curso',
});

const personalFields = [
  { name: 'nombres', label: 'Nombres', maxLength: 150, wide: true },
  { name: 'apellido_paterno', label: 'Apellido paterno', maxLength: 150 },
  { name: 'apellido_materno', label: 'Apellido materno', maxLength: 150 },
  { name: 'rut', label: 'RUT', maxLength: 20, required: true, placeholder: '12.345.678-9', format: formatRut },
  { name: 'email', label: 'Correo electrónico', type: 'email', maxLength: 150 },
  { name: 'telefono', label: 'Teléfono', type: 'tel', maxLength: 20 },
  { name: 'direccion', label: 'Dirección', maxLength: 255 },
  { name: 'edad', label: 'Edad', type: 'number', min: 0, max: 120 },
];

const courseFields = [
  { name: 'fecha_inicio', label: 'Fecha de inicio', type: 'date' },
  { name: 'fecha_termino', label: 'Fecha de término', type: 'date' },
  { name: 'valor_curso', label: 'Valor del curso', placeholder: '120.000', maxLength: 10, inputMode: 'numeric', format: formatNumberInput },
];

const StudentFormDialog = ({ student, instructors, onClose, onSaved }) => {
  const formId = useId();
  const [initial] = useState(() => initialForm(student));
  const [form, setForm] = useState(initial);
  const [fetchedInstructors, setFetchedInstructors] = useState([]);
  const [instructorMessage, setInstructorMessage] = useState(instructors ? '' : 'Cargando instructores…');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (instructors) return undefined;
    const controller = new AbortController();
    api.get('/instructores', { signal: controller.signal })
      .then(({ data }) => {
        setFetchedInstructors(data);
        setInstructorMessage('');
      })
      .catch(() => {
        if (!controller.signal.aborted) setInstructorMessage('No se pudo cargar la lista de instructores.');
      });
    return () => controller.abort();
  }, [instructors]);

  const options = instructors || fetchedInstructors;
  const legacyName = student && !student.nombre_detalle;
  const givenNamesRequired = !legacyName || Boolean(form.apellido_paterno.trim() || form.apellido_materno.trim());
  const keepCurrentInstructor = initial.instructor_id && !options.some(({ id }) => String(id) === initial.instructor_id);
  const keepCurrentPayment = initial.medio_pago && !paymentMethods.some(({ value }) => value === initial.medio_pago);
  const change = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const close = () => { if (!saving) onClose(); };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (givenNamesRequired && !form.nombres.trim()) {
      setError('Ingresa los nombres del alumno.');
      return;
    }
    const values = Object.fromEntries(Object.entries(form)
      .filter(([field, value]) => !student || String(value) !== String(initial[field]))
      .map(([field, value]) => [field, field === 'valor_curso' ? parseNumberInput(value) || null : String(value).trim() || null]));
    if (student && Object.keys(values).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      const { data } = student ? await api.put('/alumnos/' + student.id, values) : await api.post('/alumnos', values);
      onSaved(data);
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudieron guardar los datos del alumno.');
    } finally {
      setSaving(false);
    }
  };

  const field = ({ name, label, type = 'text', format, wide, ...props }) => {
    const required = name === 'nombres' ? givenNamesRequired : props.required;
    return (
      <label key={name} className={wide ? 'sm:col-span-2' : undefined}>
        <span className="label-field">{label}{required && ' *'}</span>
        <input {...props} name={name} required={required} type={type} className="input-field" value={form[name]}
          onChange={(event) => change(name, format ? format(event.target.value) : event.target.value)} />
      </label>
    );
  };

  return (
    <Modal isOpen title={student ? 'Editar alumno' : 'Nuevo alumno'} size="lg" onClose={close}>
      {error && <p className="student-upload-error mb-4" role="alert">{error}</p>}
      <form onSubmit={submit} className="space-y-5">
        <fieldset disabled={saving}>
          <legend className="font-semibold mb-3">Datos personales</legend>
          {legacyName && (
            <p className="mb-3 text-sm text-dark-400 break-words">
              Nombre registrado <strong className="text-dark-50">{student.nombre}</strong>.
              {' '}Completa los campos separados si quieres actualizarlo.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{personalFields.map(field)}</div>
        </fieldset>
        <fieldset disabled={saving} className="border-t border-dark-700/50 pt-4">
          <legend className="font-semibold pr-3">Datos del curso</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {courseFields.map(field)}
            <div>
              <label className="label-field" htmlFor={formId + '-instructor'}>Instructor</label>
              <select id={formId + '-instructor'} value={form.instructor_id}
                aria-describedby={instructorMessage ? formId + '-instructors-status' : undefined}
                onChange={(event) => change('instructor_id', event.target.value)} className="select-field">
                <option value="">Sin asignar</option>
                {keepCurrentInstructor && (
                  <option value={initial.instructor_id}>{student.instructor?.nombre || 'Instructor actual'}</option>
                )}
                {options.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
              </select>
              {instructorMessage && <span id={formId + '-instructors-status'} className="text-dark-400 text-xs" role="status">{instructorMessage}</span>}
            </div>
            <div>
              <label className="label-field" htmlFor={formId + '-payment'}>Medio de pago</label>
              <select id={formId + '-payment'} value={form.medio_pago}
                onChange={(event) => change('medio_pago', event.target.value)} className="select-field">
                <option value="">Sin registrar</option>
                {keepCurrentPayment && <option value={initial.medio_pago}>{initial.medio_pago}</option>}
                {paymentMethods.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div>
              <label className="label-field" htmlFor={formId + '-state'}>Estado del curso</label>
              <select id={formId + '-state'} value={form.estado}
                onChange={(event) => change('estado', event.target.value)} className="select-field">
                {Object.entries(courseStates).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-dark-700/50">
          <button type="button" onClick={close} className="btn-secondary" disabled={saving}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : student ? 'Guardar cambios' : 'Crear alumno'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default StudentFormDialog;
