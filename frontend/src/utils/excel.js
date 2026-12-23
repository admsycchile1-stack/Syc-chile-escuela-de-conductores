import { formatCurrency, formatDate, formatRut } from './formatters';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const createWorksheetSection = (title, headers, rows, textColumnIndexes = []) => {
  const textColumns = new Set(textColumnIndexes);
  const headerHtml = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('');
  const rowsHtml = rows
    .map((row) => `<tr>${row.map((cell, index) => {
      const classAttr = textColumns.has(index) ? ' class="text-cell"' : '';
      return `<td${classAttr}>${escapeHtml(cell)}</td>`;
    }).join('')}</tr>`)
    .join('');

  return `
    <table>
      <tr><th colspan="${headers.length}" class="section-title">${escapeHtml(title)}</th></tr>
      <tr>${headerHtml}</tr>
      ${rowsHtml || `<tr><td colspan="${headers.length}">Sin datos</td></tr>`}
    </table>
  `;
};

const downloadExcelHtml = (html, filename) => {
  const blob = new Blob(['\uFEFF', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

export const exportFinancialReportToExcel = ({ year, resumenMensual = [], egresosPorCategoria = [] }) => {
  const totalIngresos = resumenMensual.reduce((sum, item) => sum + Number(item.ingresos || 0), 0);
  const totalEgresos = resumenMensual.reduce((sum, item) => sum + Number(item.egresos || 0), 0);
  const balance = totalIngresos - totalEgresos;

  const resumenGeneral = createWorksheetSection(
    `Resumen Financiero ${year}`,
    ['Concepto', 'Monto'],
    [
      ['Total Ingresos', formatCurrency(totalIngresos)],
      ['Total Egresos', formatCurrency(totalEgresos)],
      ['Balance', formatCurrency(balance)],
      ['Generado', new Date().toLocaleString('es-CL')],
    ]
  );

  const resumenMensualTable = createWorksheetSection(
    'Detalle Mensual',
    ['Mes', 'Ingresos', 'Egresos', 'Balance'],
    resumenMensual.map((item) => [
      item.nombre,
      formatCurrency(item.ingresos),
      formatCurrency(item.egresos),
      formatCurrency(item.balance),
    ])
  );

  const categoriasTable = createWorksheetSection(
    'Egresos por Categoria',
    ['Categoria', 'Total'],
    egresosPorCategoria.map((item) => [item.categoria, formatCurrency(item.total)])
  );

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="UTF-8" />
        <style>
          body { font-family: Arial, sans-serif; }
          table { border-collapse: collapse; margin-bottom: 24px; width: 100%; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          th { background: #e2e8f0; }
          .section-title { background: #c7d2fe; font-size: 16px; font-weight: bold; }
        </style>
      </head>
      <body>
        ${resumenGeneral}
        ${resumenMensualTable}
        ${categoriasTable}
      </body>
    </html>
  `;

  downloadExcelHtml(html, `reporte-financiero-${year}.xls`);
};

export const exportFuelReportToExcel = ({
  fechaDesde,
  fechaHasta,
  fecha_desde,
  fecha_hasta,
  patente,
  registros = [],
}) => {
  const normalizedFechaDesde = fecha_desde || fechaDesde || '';
  const normalizedFechaHasta = fecha_hasta || fechaHasta || '';
  const totalLitros = registros.reduce((sum, item) => sum + Number(item.litros || 0), 0);
  const totalPrecio = registros.reduce((sum, item) => sum + Number(item.precio_cargado || 0), 0);
  const totalKilometros = registros.reduce((sum, item) => sum + Number(item.kilometros_recorridos || 0), 0);
  const rendimientoPromedio = totalLitros > 0 ? totalKilometros / totalLitros : 0;
  const costoPromedioPorKm = totalKilometros > 0 ? totalPrecio / totalKilometros : 0;

  const resumenGeneral = createWorksheetSection(
    'Reporte de Combustible',
    ['Concepto', 'Valor'],
    [
      ['Patente', patente || 'Todas'],
      ['Fecha desde', normalizedFechaDesde || '-'],
      ['Fecha hasta', normalizedFechaHasta || '-'],
      ['Total litros', totalLitros.toFixed(2)],
      ['Total cargado', formatCurrency(totalPrecio)],
      ['Total kilometros', new Intl.NumberFormat('es-CL').format(totalKilometros)],
      ['Rendimiento promedio (km/l)', rendimientoPromedio.toFixed(2)],
      ['Costo promedio por km', formatCurrency(costoPromedioPorKm)],
      ['Generado', new Date().toLocaleString('es-CL')],
    ]
  );

  const detalle = createWorksheetSection(
    'Detalle diario',
    ['Fecha', 'Patente', 'Litros', 'Precio cargado', 'Km recorridos', 'Rendimiento km/l', 'Costo por km'],
    registros.map((item) => [
      item.fecha || '',
      item.patente || '',
      Number(item.litros || 0).toFixed(2),
      formatCurrency(item.precio_cargado || 0),
      new Intl.NumberFormat('es-CL').format(item.kilometros_recorridos || 0),
      Number(item.rendimiento_km_litro || 0).toFixed(2),
      formatCurrency(item.costo_por_km || 0),
    ])
  );

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="UTF-8" />
        <style>
          body { font-family: Arial, sans-serif; }
          table { border-collapse: collapse; margin-bottom: 24px; width: 100%; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          th { background: #e2e8f0; }
          .section-title { background: #bfdbfe; font-size: 16px; font-weight: bold; }
        </style>
      </head>
      <body>
        ${resumenGeneral}
        ${detalle}
      </body>
    </html>
  `;

  downloadExcelHtml(html, `reporte-combustible-${new Date().toISOString().split('T')[0]}.xls`);
};

const studentCollator = new Intl.Collator('es-CL', { numeric: true, sensitivity: 'base' });

const courseStateLabels = {
  en_curso: 'En curso',
  finalizado: 'Finalizado',
  abandonado: 'Abandonado',
};

const paymentMethodLabels = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  via_online: 'Vía Online',
  otro: 'Otro',
};

const studentReceiptSummary = (alumno) => {
  if (!alumno.total_pagos) return 'Sin pagos';
  const pending = Number(alumno.pagos_pendientes_comprobante || 0);
  return pending > 0 ? `${pending} ${pending === 1 ? 'pendiente' : 'pendientes'}` : 'Al día';
};

export const summarizeStudentsByInstructor = (alumnos = []) => {
  const counts = new Map();
  let unassigned = 0;

  alumnos.forEach((alumno) => {
    const instructorName = alumno.instructor?.nombre?.trim();
    if (!instructorName) {
      unassigned += 1;
      return;
    }
    counts.set(instructorName, (counts.get(instructorName) || 0) + 1);
  });

  const rows = Array.from(counts.entries())
    .sort(([left], [right]) => studentCollator.compare(left, right))
    .map(([nombre, total]) => ({ nombre, total, sinAsignar: false }));

  if (unassigned > 0) {
    rows.push({ nombre: 'Sin asignar', total: unassigned, sinAsignar: true });
  }

  return rows;
};

export const studentsReportFilename = ({ period = 'month', month, year } = {}) => {
  if (period === 'month' && month) {
    const paddedMonth = String(month).padStart(2, '0');
    return year ? `reporte-alumnos-${year}-${paddedMonth}.xls` : `reporte-alumnos-mes-${paddedMonth}.xls`;
  }
  if (year) return `reporte-alumnos-${year}.xls`;
  return 'reporte-alumnos-todos.xls';
};

export const buildStudentsReportHtml = ({
  alumnos = [],
  periodLabel = 'Todos los meses',
  instructorLabel = 'Todos',
  estadoLabel = 'Todos',
  generatedAt = new Date(),
}) => {
  const sortedAlumnos = [...alumnos].sort((left, right) => {
    const leftDate = left.fecha_inicio || '';
    const rightDate = right.fecha_inicio || '';
    if (leftDate !== rightDate) {
      if (!leftDate) return 1;
      if (!rightDate) return -1;
      return leftDate.localeCompare(rightDate);
    }
    return studentCollator.compare(left.nombre || '', right.nombre || '');
  });

  const instructorSummary = summarizeStudentsByInstructor(sortedAlumnos);
  const sinInstructor = sortedAlumnos.filter((alumno) => !alumno.instructor?.nombre?.trim()).length;
  const conInstructor = sortedAlumnos.length - sinInstructor;
  const enCurso = sortedAlumnos.filter((alumno) => alumno.estado === 'en_curso').length;
  const finalizados = sortedAlumnos.filter((alumno) => alumno.estado === 'finalizado').length;
  const abandonados = sortedAlumnos.filter((alumno) => alumno.estado === 'abandonado').length;

  const resumenGeneral = createWorksheetSection(
    `Reporte de Alumnos - ${periodLabel}`,
    ['Concepto', 'Valor'],
    [
      ['Período', periodLabel],
      ['Instructor filtrado', instructorLabel],
      ['Estado filtrado', estadoLabel],
      ['Total de alumnos', sortedAlumnos.length],
      ['Con instructor asignado', conInstructor],
      ['Sin instructor asignado', sinInstructor],
      ['En curso', enCurso],
      ['Finalizados', finalizados],
      ['Abandonados', abandonados],
      ['Generado', generatedAt.toLocaleString('es-CL')],
    ]
  );

  const resumenInstructores = createWorksheetSection(
    'Alumnos por Instructor Asignado',
    ['Instructor asignado', 'Cantidad de alumnos'],
    instructorSummary.map(({ nombre, total }) => [nombre, total])
  );

  const detalle = createWorksheetSection(
    'Listado de Alumnos',
    [
      'Nombre',
      'RUT',
      'Instructor asignado',
      'Estado',
      'Fecha de inicio',
      'Fecha de término',
      'Teléfono',
      'Correo',
      'Edad',
      'Dirección',
      'Medio de pago',
      'Valor curso',
      'Comprobantes',
    ],
    sortedAlumnos.map((alumno) => [
      alumno.nombre || '-',
      alumno.rut ? formatRut(alumno.rut) : '-',
      alumno.instructor?.nombre?.trim() || 'Sin asignar',
      courseStateLabels[alumno.estado] || alumno.estado || '-',
      formatDate(alumno.fecha_inicio),
      formatDate(alumno.fecha_termino),
      alumno.telefono || '-',
      alumno.email || '-',
      alumno.edad ?? '-',
      alumno.direccion || '-',
      paymentMethodLabels[alumno.medio_pago] || alumno.medio_pago || '-',
      formatCurrency(alumno.valor_curso),
      studentReceiptSummary(alumno),
    ]),
    [1, 4, 5, 6]
  );

  return `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="UTF-8" />
        <style>
          body { font-family: Arial, sans-serif; }
          table { border-collapse: collapse; margin-bottom: 24px; width: 100%; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          th { background: #e2e8f0; }
          .section-title { background: #d1fae5; font-size: 16px; font-weight: bold; }
          .text-cell { mso-number-format: '\\@'; }
        </style>
      </head>
      <body>
        ${resumenGeneral}
        ${resumenInstructores}
        ${detalle}
      </body>
    </html>
  `;
};

export const exportStudentsReportToExcel = ({
  alumnos = [],
  period = 'month',
  month = '',
  year = '',
  periodLabel = 'Todos los meses',
  instructorLabel = 'Todos',
  estadoLabel = 'Todos',
  generatedAt = new Date(),
}) => {
  const html = buildStudentsReportHtml({
    alumnos,
    periodLabel,
    instructorLabel,
    estadoLabel,
    generatedAt,
  });

  downloadExcelHtml(html, studentsReportFilename({ period, month, year }));
};
