import React, { useEffect, useId, useMemo, useState } from 'react';
import { HiOutlineDownload } from 'react-icons/hi';
import api from '../../api/axios';
import Modal from '../../components/common/Modal';
import { exportStudentsReportToExcel, summarizeStudentsByInstructor } from '../../utils/excel';
import { courseStates } from './StudentFormDialog';

export const studentMonths = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const emptyStudents = [];

const ExportStudentsDialog = ({
  instructors = [],
  years = [],
  initialMonth = '',
  initialYear = '',
  initialInstructor = '',
  initialEstado = '',
  onClose,
  onExported,
}) => {
  const formId = useId();
  const now = new Date();
  const currentMonth = String(now.getMonth() + 1);
  const currentYear = String(now.getFullYear());

  const [period, setPeriod] = useState('month');
  const [month, setMonth] = useState(initialMonth ? String(Number(initialMonth)) : currentMonth);
  const [year, setYear] = useState(initialYear || currentYear);
  const [instructorId, setInstructorId] = useState(initialInstructor || '');
  const [estado, setEstado] = useState(initialEstado || '');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);

  const availableYears = useMemo(() => {
    const unique = new Set([Number(currentYear), ...years.map(Number)]);
    if (initialYear) unique.add(Number(initialYear));
    return Array.from(unique).filter(Number.isInteger).sort((a, b) => b - a);
  }, [years, currentYear, initialYear]);

  const queryKey = `${period}|${month}|${year}|${instructorId}|${estado}|${attempt}`;
  const current = result?.key === queryKey ? result : null;
  const loading = !current;
  const alumnos = current?.alumnos || emptyStudents;

  useEffect(() => {
    const controller = new AbortController();
    const params = {
      mes: period === 'month' ? month : undefined,
      anio: period === 'month' && year ? year : undefined,
      instructor_id: instructorId || undefined,
      estado: estado || undefined,
    };

    api.get('/alumnos', { params, signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setResult({ key: queryKey, alumnos: data, error: '' });
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setResult({
            key: queryKey,
            alumnos: [],
            error: failure.response?.data?.error || 'No se pudieron cargar los alumnos para exportar.',
          });
        }
      });

    return () => controller.abort();
  }, [period, month, year, instructorId, estado, attempt, queryKey]);

  const periodLabel = useMemo(() => {
    if (period === 'all') return 'Todos los alumnos';
    const monthName = studentMonths[Number(month) - 1] || `Mes ${month}`;
    return year ? `${monthName} ${year}` : `${monthName} (todos los años)`;
  }, [period, month, year]);

  const instructorLabel = useMemo(() => {
    if (!instructorId) return 'Todos';
    if (instructorId === 'sin_asignar') return 'Sin asignar';
    return instructors.find(({ id }) => String(id) === String(instructorId))?.nombre || 'Instructor seleccionado';
  }, [instructorId, instructors]);

  const estadoLabel = estado ? (courseStates[estado] || estado) : 'Todos';

  const instructorSummary = useMemo(
    () => summarizeStudentsByInstructor(alumnos),
    [alumnos]
  );

  const handleExport = (event) => {
    event.preventDefault();
    if (loading || current?.error || alumnos.length === 0) return;

    exportStudentsReportToExcel({
      alumnos,
      period,
      month: period === 'month' ? month : '',
      year: period === 'month' ? year : '',
      periodLabel,
      instructorLabel,
      estadoLabel,
    });

    onExported?.(`Reporte de alumnos exportado (${periodLabel}, ${alumnos.length} alumno(s)).`);
    onClose();
  };

  return (
    <Modal isOpen title="Exportar alumnos" size="md" onClose={onClose}>
      <form onSubmit={handleExport} className="space-y-4">
        <p className="text-sm text-dark-400">
          Descarga un reporte en Excel con los alumnos y el instructor asignado a cada uno.
          La selección mensual filtra por fecha de inicio.
        </p>

        <div>
          <label className="label-field" htmlFor={`${formId}-period`}>Período</label>
          <select
            id={`${formId}-period`}
            className="select-field"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            <option value="month">Por mes</option>
            <option value="all">Todos los alumnos</option>
          </select>
        </div>

        {period === 'month' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label-field" htmlFor={`${formId}-month`}>Mes de inicio</label>
              <select
                id={`${formId}-month`}
                className="select-field"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              >
                {studentMonths.map((label, index) => (
                  <option key={label} value={String(index + 1)}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field" htmlFor={`${formId}-year`}>Año de inicio</label>
              <select
                id={`${formId}-year`}
                className="select-field"
                value={year}
                onChange={(event) => setYear(event.target.value)}
              >
                <option value="">Todos los años</option>
                {availableYears.map((itemYear) => (
                  <option key={itemYear} value={String(itemYear)}>{itemYear}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label-field" htmlFor={`${formId}-instructor`}>Instructor</label>
            <select
              id={`${formId}-instructor`}
              className="select-field"
              value={instructorId}
              onChange={(event) => setInstructorId(event.target.value)}
            >
              <option value="">Todos los instructores</option>
              <option value="sin_asignar">Sin asignar</option>
              {instructors.map(({ id, nombre }) => (
                <option key={id} value={String(id)}>{nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-field" htmlFor={`${formId}-estado`}>Estado</label>
            <select
              id={`${formId}-estado`}
              className="select-field"
              value={estado}
              onChange={(event) => setEstado(event.target.value)}
            >
              <option value="">Todos los estados</option>
              {Object.entries(courseStates).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-dark-700 bg-dark-900/60 p-4 space-y-3">
          {loading ? (
            <p role="status" className="text-sm text-dark-400">Cargando resumen del período…</p>
          ) : current.error ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm font-medium text-red-800">{current.error}</p>
              <button
                type="button"
                className="btn-secondary text-sm py-1.5 px-3"
                onClick={() => setAttempt((value) => value + 1)}
              >
                Volver a intentar
              </button>
            </div>
          ) : alumnos.length === 0 ? (
            <p className="text-sm text-dark-400">
              No hay alumnos registrados para <strong>{periodLabel}</strong> con los filtros seleccionados.
            </p>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <p className="text-sm font-semibold text-dark-50">
                  {alumnos.length} {alumnos.length === 1 ? 'alumno encontrado' : 'alumnos encontrados'}
                </p>
                <span className="text-xs font-medium text-dark-400">{periodLabel}</span>
              </div>
              <div className="border-t border-dark-700 pt-2">
                <p className="text-xs font-semibold text-dark-400 mb-1.5">Resumen por instructor asignado</p>
                <ul className="space-y-1 max-h-36 overflow-y-auto text-sm">
                  {instructorSummary.map(({ nombre, total, sinAsignar }) => (
                    <li key={nombre} className="flex items-center justify-between gap-2">
                      <span className={sinAsignar ? 'text-dark-400 italic' : 'text-dark-200'}>{nombre}</span>
                      <span className="font-semibold text-dark-50 tabular-nums">{total}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-dark-700/50">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-success inline-flex items-center gap-2"
            disabled={loading || Boolean(current?.error) || alumnos.length === 0}
          >
            <HiOutlineDownload className="text-lg" aria-hidden="true" />
            Descargar Excel
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default ExportStudentsDialog;
