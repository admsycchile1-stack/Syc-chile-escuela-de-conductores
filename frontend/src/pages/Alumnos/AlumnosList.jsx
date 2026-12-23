import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import StudentFormDialog, { courseStates } from './StudentFormDialog';
import ExportStudentsDialog, { studentMonths as months } from './ExportStudentsDialog';
import './alumnos.css';
import { formatDate, formatCurrency } from '../../utils/formatters';
import {
  HiOutlinePlus, HiOutlineSearch, HiOutlinePencil, HiOutlineTrash,
  HiOutlineEye, HiOutlineSwitchVertical, HiOutlineArrowUp, HiOutlineArrowDown, HiOutlineChevronRight,
  HiOutlineDownload,
} from 'react-icons/hi';

const receiptLabel = (student) => {
  if (!student.total_pagos) return 'Sin pagos';
  const pending = student.pagos_pendientes_comprobante;
  return pending > 0 ? pending + (pending === 1 ? ' pendiente' : ' pendientes') : 'Al día';
};

const columns = [
  { key: 'nombre', label: 'Nombre', value: (student) => student.nombre },
  { key: 'instructor', label: 'Instructor', value: (student) => student.instructor?.nombre },
  { key: 'estado', label: 'Estado', value: (student) => courseStates[student.estado] },
  { key: 'comprobante', label: 'Comprobante', value: receiptLabel },
  { key: 'rut', label: 'RUT', value: (student) => student.rut?.replace(/[^0-9k]/gi, '') },
  { key: 'email', label: 'Correo', value: (student) => student.email },
  { key: 'edad', label: 'Edad', value: (student) => student.edad },
  { key: 'fecha_inicio', label: 'Inicio', value: (student) => student.fecha_inicio },
  { key: 'valor_curso', label: 'Valor curso', value: (student) => student.valor_curso == null ? null : Number(student.valor_curso) },
];

const collator = new Intl.Collator('es-CL', { numeric: true, sensitivity: 'base' });
const compareValues = (left, right, direction) => {
  const missingLeft = left == null || left === '';
  const missingRight = right == null || right === '';
  if (missingLeft || missingRight) return Number(missingLeft) - Number(missingRight);
  const order = typeof left === 'number' ? left - right : collator.compare(left, right);
  return direction === 'ascending' ? order : -order;
};

const PaymentReceiptLink = ({ alumno }) => {
  const label = receiptLabel(alumno);
  const tone = !alumno.total_pagos ? 'bg-dark-900 text-dark-300 border-dark-600' :
    alumno.pagos_pendientes_comprobante > 0 ? 'bg-amber-50 text-amber-800 border-amber-200' :
      'bg-emerald-50 text-emerald-800 border-emerald-200';
  return (
    <Link className={`students-receipt rounded-md border px-2 py-1 text-xs font-semibold ${tone}`}
      to={`/alumnos/${alumno.id}#pagos`} aria-label={`Comprobantes de ${alumno.nombre}: ${label}`}>
      {label} <HiOutlineChevronRight aria-hidden="true" />
    </Link>
  );
};

const AlumnosList = () => {
  const [alumnos, setAlumnos] = useState([]);
  const [instructores, setInstructores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterEstado, setFilterEstado] = useState('');
  const [filterMonth, setFilterMonth] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterInstructor, setFilterInstructor] = useState('');
  const [years, setYears] = useState([]);
  const [sort, setSort] = useState(null);
  const [pendingRows, setPendingRows] = useState({});
  const [listError, setListError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [editingAlumno, setEditingAlumno] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const refreshAlumnos = () => setReload((current) => current + 1);
  const hasFilters = Boolean(search || filterEstado || filterMonth || filterYear || filterInstructor);
  const availableYears = filterYear && !years.includes(Number(filterYear))
    ? [...years, Number(filterYear)].sort((a, b) => b - a) : years;

  const sortedStudents = useMemo(() => {
    const visible = alumnos.filter((alumno) => {
      if (filterEstado && alumno.estado !== filterEstado) return false;
      if (filterYear && alumno.fecha_inicio?.slice(0, 4) !== filterYear) return false;
      if (filterMonth && Number(alumno.fecha_inicio?.slice(5, 7)) !== Number(filterMonth)) return false;
      return !filterInstructor || (filterInstructor === 'sin_asignar'
        ? alumno.instructor_id == null : String(alumno.instructor_id) === filterInstructor);
    });
    if (!sort) return visible;
    const { value } = columns.find(({ key }) => key === sort.key);
    return [...visible].sort((a, b) => compareValues(value(a), value(b), sort.direction));
  }, [alumnos, filterEstado, filterMonth, filterYear, filterInstructor, sort]);

  const clearFilters = () => {
    setSearch('');
    setFilterEstado('');
    setFilterMonth('');
    setFilterYear('');
    setFilterInstructor('');
  };

  const sortBy = (key) => setSort((current) => ({
    key,
    direction: current?.key === key && current.direction === 'ascending' ? 'descending' : 'ascending',
  }));

  const changeStudent = async (alumno, field, value) => {
    setPendingRows((current) => ({ ...current, [alumno.id]: true }));
    setNotice('');
    setListError('');
    try {
      const { data } = await api.put('/alumnos/' + alumno.id, { [field]: value });
      setAlumnos((current) => current.map((student) => {
        if (student.id !== alumno.id) return student;
        return field === 'estado' ? { ...student, estado: data.estado } :
          { ...student, instructor_id: data.instructor_id, instructor: data.instructor };
      }));
      setNotice('Cambios guardados para ' + alumno.nombre + '.');
      refreshAlumnos();
    } catch (failure) {
      setListError(failure.response?.data?.error || 'No se pudo guardar el cambio de ' + alumno.nombre + '.');
    } finally {
      setPendingRows((current) => ({ ...current, [alumno.id]: false }));
    }
  };

  const fetchInstructores = async () => {
    try {
      const res = await api.get('/instructores');
      setInstructores(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const params = {
      search: search || undefined, estado: filterEstado || undefined, mes: filterMonth || undefined,
      anio: filterYear || undefined, instructor_id: filterInstructor || undefined,
    };
    api.get('/alumnos', { params, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setAlumnos(data); })
      .catch(() => { if (!controller.signal.aborted) setListError('No se pudo cargar el listado de alumnos.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [search, filterEstado, filterMonth, filterYear, filterInstructor, reload]);

  useEffect(() => {
    fetchInstructores();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/alumnos/anios-inicio', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setYears(data); })
      .catch(() => { if (!controller.signal.aborted) setListError('No se pudieron cargar los años de inicio.'); });
    return () => controller.abort();
  }, [reload]);

  const openCreate = () => {
    setEditingAlumno(null);
    setShowModal(true);
  };

  const openEdit = (alumno) => {
    setEditingAlumno(alumno);
    setShowModal(true);
  };

  const handleSaved = ({ moodle }) => {
    setShowModal(false);
    if (moodle?.configured) {
      setNotice(moodle.enrolled ? 'Alumno creado y matriculado en Moodle.'
        : 'Alumno creado. Matrícula en Moodle pendiente. ' + moodle.error);
    }
    refreshAlumnos();
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/alumnos/${deleteConfirm.id}`);
      setDeleteConfirm(null);
      refreshAlumnos();
    } catch (err) {
      console.error('Error:', err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Alumnos</h1>
          <p className="text-dark-400 mt-1">{sortedStudents.length} alumno(s) registrado(s)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="btn-success flex items-center gap-2"
            id="btn-exportar-alumnos"
          >
            <HiOutlineDownload className="text-lg" aria-hidden="true" /> Exportar alumnos
          </button>
          <button onClick={openCreate} className="btn-primary flex items-center gap-2" id="btn-crear-alumno">
            <HiOutlinePlus className="text-lg" /> Nuevo Alumno
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card p-4 students-filters">
        <div>
          <label htmlFor="alumnos-search" className="label-field">Buscar</label>
          <div className="relative">
            <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-500" aria-hidden="true" />
            <input id="alumnos-search" type="search" placeholder="Nombre, RUT o correo" value={search}
              onChange={(event) => setSearch(event.target.value)} className="input-field pl-10" />
          </div>
        </div>
        <div>
          <label htmlFor="alumnos-mes" className="label-field">Mes de inicio</label>
          <select id="alumnos-mes" className="select-field" value={filterMonth} onChange={(event) => setFilterMonth(event.target.value)}>
            <option value="">Todos los meses</option>
            {months.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="alumnos-anio" className="label-field">Año de inicio</label>
          <select id="alumnos-anio" className="select-field" value={filterYear} onChange={(event) => setFilterYear(event.target.value)}>
            <option value="">Todos los años</option>
            {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="alumnos-instructor" className="label-field">Instructor</label>
          <select id="alumnos-instructor" className="select-field" value={filterInstructor} onChange={(event) => setFilterInstructor(event.target.value)}>
            <option value="">Todos los instructores</option>
            <option value="sin_asignar">Sin asignar</option>
            {instructores.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="alumnos-estado" className="label-field">Estado</label>
          <select id="alumnos-estado" value={filterEstado} onChange={(event) => setFilterEstado(event.target.value)} className="select-field">
            <option value="">Todos los estados</option>
            {Object.entries(courseStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <button type="button" className="btn-secondary" disabled={!hasFilters} onClick={clearFilters}>Limpiar filtros</button>
      </div>

      {notice && <p role="status" className="text-sm font-semibold text-primary-600">{notice}</p>}
      {listError && <p role="alert" className="student-upload-error">{listError}</p>}
      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-10 h-10 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
        </div>
      ) : sortedStudents.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <p className="text-dark-400 text-lg">No se encontraron alumnos</p>
          <p className="text-dark-500 text-sm mt-1">{hasFilters ? 'Prueba con otros filtros.' : 'Crea un nuevo alumno para comenzar.'}</p>
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="students-scroll" tabIndex={0} role="region" aria-label="Tabla de alumnos">
            <table className="students-table">
              <thead>
                <tr className="border-b border-dark-700/50">
                  {columns.map(({ key, label }) => {
                    const direction = sort?.key === key ? sort.direction : undefined;
                    const Icon = direction === 'ascending' ? HiOutlineArrowUp : direction === 'descending' ? HiOutlineArrowDown : HiOutlineSwitchVertical;
                    return (
                      <th key={key} scope="col" className="table-header" aria-sort={direction}>
                        <button type="button" className="students-sort" onClick={() => sortBy(key)}>
                          {label} <Icon aria-hidden="true" />
                        </button>
                      </th>
                    );
                  })}
                  <th className="table-header text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-700/30">
                {sortedStudents.map((alumno) => (
                  <tr key={alumno.id} className="hover:bg-dark-800/40 transition-colors">
                    <th scope="row" className="table-cell students-name text-left font-semibold text-dark-50">{alumno.nombre}</th>
                    <td className="table-cell">
                      <select className="students-select" aria-label={'Instructor de ' + alumno.nombre}
                        value={alumno.instructor_id ?? ''} disabled={pendingRows[alumno.id]}
                        onChange={(event) => changeStudent(alumno, 'instructor_id', event.target.value ? Number(event.target.value) : null)}>
                        <option value="">Sin asignar</option>
                        {alumno.instructor && !instructores.some(({ id }) => id === alumno.instructor_id) && (
                          <option value={alumno.instructor_id}>{alumno.instructor.nombre}</option>
                        )}
                        {instructores.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                      </select>
                    </td>
                    <td className="table-cell">
                      <select className="students-select" data-status={alumno.estado} aria-label={'Estado del curso de ' + alumno.nombre}
                        value={alumno.estado} disabled={pendingRows[alumno.id]}
                        onChange={(event) => changeStudent(alumno, 'estado', event.target.value)}>
                        {Object.entries(courseStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                      </select>
                    </td>
                    <td className="table-cell"><PaymentReceiptLink alumno={alumno} /></td>
                    <td className="table-cell students-nowrap font-mono text-dark-300">{alumno.rut}</td>
                    <td className="table-cell students-email text-dark-300">{alumno.email || '—'}</td>
                    <td className="table-cell">{alumno.edad ?? '—'}</td>
                    <td className="table-cell students-nowrap text-dark-300">{formatDate(alumno.fecha_inicio)}</td>
                    <td className="table-cell students-nowrap text-dark-300">{formatCurrency(alumno.valor_curso)}</td>
                    <td className="table-cell text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link to={`/alumnos/${alumno.id}`}
                          className="p-2 rounded-lg text-dark-400 hover:text-primary-400 hover:bg-primary-500/10 transition-all"
                          title="Ver detalle">
                          <HiOutlineEye className="text-lg" />
                        </Link>
                        <button onClick={() => openEdit(alumno)}
                          className="p-2 rounded-lg text-dark-400 hover:text-amber-800 hover:bg-amber-500/10 transition-all"
                          title="Editar">
                          <HiOutlinePencil className="text-lg" />
                        </button>
                        <button onClick={() => setDeleteConfirm(alumno)}
                          className="p-2 rounded-lg text-dark-400 hover:text-red-800 hover:bg-red-500/10 transition-all"
                          title="Eliminar">
                          <HiOutlineTrash className="text-lg" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && <StudentFormDialog student={editingAlumno} instructors={instructores}
        onClose={() => setShowModal(false)} onSaved={handleSaved} />}

      {showExportModal && (
        <ExportStudentsDialog
          instructors={instructores}
          years={availableYears}
          initialMonth={filterMonth}
          initialYear={filterYear}
          initialInstructor={filterInstructor}
          initialEstado={filterEstado}
          onClose={() => setShowExportModal(false)}
          onExported={(message) => setNotice(message)}
        />
      )}

      <ConfirmDialog isOpen={!!deleteConfirm} onClose={() => setDeleteConfirm(null)} onConfirm={handleDelete}
        title="Eliminar Alumno" message={`¿Está seguro de eliminar a ${deleteConfirm?.nombre}? Se eliminarán también sus exámenes, pagos e ingresos asociados.`} />
    </div>
  );
};

export default AlumnosList;
