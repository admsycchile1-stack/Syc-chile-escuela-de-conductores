import React, { useEffect, useId, useMemo, useState } from 'react';
import { HiOutlineDownload } from 'react-icons/hi';
import api from '../../api/axios';
import Modal from '../../components/common/Modal';
import { exportStudentsReportToExcel, summarizeInstructorMetrics } from '../../utils/excel';
import { courseStates } from './StudentFormDialog';

export const studentMonths = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const emptyStudents = [];
const emptyBlocks = [];
const formatCount = new Intl.NumberFormat('es-CL');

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
  const bloquesMensuales = current?.bloquesMensuales || emptyBlocks;

  useEffect(() => {
    const controller = new AbortController();
    const monthParam = period === 'month' ? month : undefined;
    const yearParam = period === 'month' && year ? year : undefined;
    const studentParams = {
      mes: monthParam,
      anio: yearParam,
      instructor_id: instructorId || undefined,
      estado: estado || undefined,
    };
    const blockParams = {
      mes: monthParam,
      anio: yearParam,
      instructor_id: instructorId || undefined,
    };

    Promise.all([
      api.get('/alumnos', { params: studentParams, signal: controller.signal }),
      api.get('/agenda/bloques-mensuales', { params: blockParams, signal: controller.signal }),
    ])
      .then(([studentsRes, blocksRes]) => {
        if (!controller.signal.aborted) {
          setResult({
            key: queryKey,
            alumnos: studentsRes.data,
            bloquesMensuales: blocksRes.data,
            error: '',
          });
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setResult({
            key: queryKey,
            alumnos: emptyStudents,
            bloquesMensuales: emptyBlocks,
            error: failure.response?.data?.error || 'No se pudieron cargar los datos para exportar.',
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
    () => summarizeInstructorMetrics(alumnos, bloquesMensuales),
    [alumnos, bloquesMensuales]
  );

  const blockTotals = useMemo(
    () => bloquesMensuales.reduce((totals, item) => {
      const realizados = Number(item.bloques_realizados || 0);
      const noAsistio = Number(item.bloques_no_asistio || 0);
      const aPagar = item.bloques_a_pagar != null ? Number(item.bloques_a_pagar) : realizados + noAsistio;
      return {
        realizados: totals.realizados + realizados,
        noAsistio: totals.noAsistio + noAsistio,
        aPagar: totals.aPagar + aPagar,
        agendados: totals.agendados + Number(item.bloques_agendados || 0),
      };
    }, { realizados: 0, noAsistio: 0, aPagar: 0, agendados: 0 }),
    [bloquesMensuales]
  );

  const hasExportableData = alumnos.length > 0 || blockTotals.aPagar > 0 || blockTotals.agendados > 0;

  const handleExport = (event) => {
    event.preventDefault();
    if (loading || current?.error || !hasExportableData) return;

    exportStudentsReportToExcel({
      alumnos,
      bloquesMensuales,
      period,
      month: period === 'month' ? month : '',
      year: period === 'month' ? year : '',
      periodLabel,
      instructorLabel,
      estadoLabel,
    });

    onExported?.(
      `Reporte exportado (${periodLabel}: ${alumnos.length} alumno(s), ${formatCount.format(blockTotals.aPagar)} bloque(s) a pagar).`
    );
    onClose();
  };

  return (
    <Modal isOpen title="Exportar alumnos" size="lg" onClose={onClose}>
      <form onSubmit={handleExport} className="space-y-4">
        <p className="text-sm text-dark-400">
          Descarga un reporte en Excel con los alumnos, el instructor asignado y los bloques
          realizados por mes (incluyendo inasistencias pagadas al instructor).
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
          ) : !hasExportableData ? (
            <p className="text-sm text-dark-400">
              No hay alumnos ni bloques registrados para <strong>{periodLabel}</strong> con los filtros seleccionados.
            </p>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <p className="text-sm font-semibold text-dark-50">
                  {alumnos.length} {alumnos.length === 1 ? 'alumno encontrado' : 'alumnos encontrados'}
                  {' · '}
                  {formatCount.format(blockTotals.aPagar)} {blockTotals.aPagar === 1 ? 'bloque a pagar' : 'bloques a pagar'}
                </p>
                <span className="text-xs font-medium text-dark-400">{periodLabel}</span>
              </div>
              {instructorSummary.length > 0 && (
                <div className="border-t border-dark-700 pt-2">
                  <p className="text-xs font-semibold text-dark-400 mb-2">
                    Resumen por instructor (alumnos y bloques del período)
                  </p>
                  <div className="overflow-x-auto max-h-48 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-dark-700 text-xs text-dark-400">
                          <th scope="col" className="py-1.5 pr-3 text-left font-semibold">Instructor</th>
                          <th scope="col" className="py-1.5 px-2 text-right font-semibold">Alumnos</th>
                          <th scope="col" className="py-1.5 px-2 text-right font-semibold">Realizados</th>
                          <th scope="col" className="py-1.5 px-2 text-right font-semibold">Inasist.</th>
                          <th scope="col" className="py-1.5 pl-2 text-right font-semibold">A pagar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-dark-700/50">
                        {instructorSummary.map(({
                          nombre, totalAlumnos, bloquesRealizados, bloquesNoAsistio, bloquesAPagar, sinAsignar,
                        }) => (
                          <tr key={nombre}>
                            <th scope="row" className={`py-1.5 pr-3 text-left font-medium ${sinAsignar ? 'text-dark-400 italic' : 'text-dark-200'}`}>
                              {nombre}
                            </th>
                            <td className="py-1.5 px-2 text-right tabular-nums text-dark-200">
                              {formatCount.format(totalAlumnos)}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular-nums text-dark-200">
                              {bloquesRealizados == null ? '—' : formatCount.format(bloquesRealizados)}
                            </td>
                            <td className="py-1.5 px-2 text-right tabular-nums text-dark-200">
                              {bloquesNoAsistio == null ? '—' : formatCount.format(bloquesNoAsistio)}
                            </td>
                            <td className="py-1.5 pl-2 text-right tabular-nums font-semibold text-dark-50">
                              {bloquesAPagar == null ? '—' : formatCount.format(bloquesAPagar)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-dark-700 font-semibold text-dark-50">
                          <th scope="row" className="pt-2 pr-3 text-left">Total</th>
                          <td className="pt-2 px-2 text-right tabular-nums">{formatCount.format(alumnos.length)}</td>
                          <td className="pt-2 px-2 text-right tabular-nums">{formatCount.format(blockTotals.realizados)}</td>
                          <td className="pt-2 px-2 text-right tabular-nums">{formatCount.format(blockTotals.noAsistio)}</td>
                          <td className="pt-2 pl-2 text-right tabular-nums">{formatCount.format(blockTotals.aPagar)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <p className="text-xs text-dark-400 mt-2">
                    &ldquo;A pagar&rdquo; suma los bloques realizados más las inasistencias registradas en la agenda.
                  </p>
                </div>
              )}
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
            disabled={loading || Boolean(current?.error) || !hasExportableData}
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
