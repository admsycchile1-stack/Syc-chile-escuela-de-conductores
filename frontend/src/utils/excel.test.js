import {
  buildFuelReportHtml,
  buildStudentsReportHtml,
  studentsReportFilename,
  summarizeInstructorMetrics,
  summarizeStudentsByInstructor,
} from './excel';

describe('students Excel report helpers', () => {
  const sampleStudents = [
    {
      id: 1,
      nombre: 'Camila Soto',
      rut: '18543210k',
      instructor_id: 2,
      instructor: { id: 2, nombre: 'Pedro Rojas' },
      estado: 'en_curso',
      fecha_inicio: '2026-03-10',
      fecha_termino: null,
      telefono: '+56912345678',
      email: 'camila@example.com',
      edad: 24,
      direccion: 'Av. O\'Higgins & Prat <12>',
      medio_pago: 'transferencia',
      valor_curso: 220000,
      total_pagos: 2,
      pagos_pendientes_comprobante: 0,
    },
    {
      id: 2,
      nombre: 'Andrés Muñoz',
      rut: '191234567',
      instructor_id: null,
      instructor: null,
      estado: 'finalizado',
      fecha_inicio: '2026-03-02',
      fecha_termino: '2026-03-28',
      telefono: null,
      email: null,
      edad: 30,
      direccion: null,
      medio_pago: 'efectivo',
      valor_curso: 200000,
      total_pagos: 1,
      pagos_pendientes_comprobante: 1,
    },
    {
      id: 3,
      nombre: 'Beatriz León',
      rut: '201112223',
      instructor_id: 2,
      instructor: { id: 2, nombre: 'Pedro Rojas' },
      estado: 'abandonado',
      fecha_inicio: '2026-03-15',
      fecha_termino: null,
      telefono: '+56987654321',
      email: 'beatriz@example.com',
      edad: 21,
      direccion: 'Calle Norte 45',
      medio_pago: 'tarjeta',
      valor_curso: null,
      total_pagos: 0,
      pagos_pendientes_comprobante: 0,
    },
  ];

  const sampleMonthlyBlocks = [
    {
      anio: 2026,
      mes: 3,
      instructor_id: 2,
      instructor_nombre: 'Pedro Rojas',
      bloques_realizados: 18,
      bloques_no_asistio: 4,
      bloques_a_pagar: 22,
      bloques_agendados: 24,
    },
    {
      anio: 2026,
      mes: 3,
      instructor_id: 5,
      instructor_nombre: 'Ana Torres',
      bloques_realizados: 10,
      bloques_no_asistio: 2,
      bloques_a_pagar: 12,
      bloques_agendados: 12,
    },
  ];

  test('summarizes assigned instructors alphabetically and places unassigned last', () => {
    const summary = summarizeStudentsByInstructor(sampleStudents);
    expect(summary).toEqual([
      { nombre: 'Pedro Rojas', total: 2, sinAsignar: false },
      { nombre: 'Sin asignar', total: 1, sinAsignar: true },
    ]);
  });

  test('combines students, realized blocks, absence blocks, and payable total per instructor', () => {
    const summary = summarizeInstructorMetrics(sampleStudents, sampleMonthlyBlocks);
    expect(summary).toEqual([
      {
        instructor_id: 5,
        nombre: 'Ana Torres',
        totalAlumnos: 0,
        bloquesRealizados: 10,
        bloquesNoAsistio: 2,
        bloquesAPagar: 12,
        bloquesAgendados: 12,
        sinAsignar: false,
      },
      {
        instructor_id: 2,
        nombre: 'Pedro Rojas',
        totalAlumnos: 2,
        bloquesRealizados: 18,
        bloquesNoAsistio: 4,
        bloquesAPagar: 22,
        bloquesAgendados: 24,
        sinAsignar: false,
      },
      {
        instructor_id: null,
        nombre: 'Sin asignar',
        totalAlumnos: 1,
        bloquesRealizados: null,
        bloquesNoAsistio: null,
        bloquesAPagar: null,
        bloquesAgendados: null,
        sinAsignar: true,
      },
    ]);
  });

  test('generates descriptive filenames by month and period', () => {
    expect(studentsReportFilename({ period: 'month', month: '3', year: '2026' }))
      .toBe('reporte-alumnos-2026-03.xls');
    expect(studentsReportFilename({ period: 'month', month: '12', year: '' }))
      .toBe('reporte-alumnos-mes-12.xls');
    expect(studentsReportFilename({ period: 'all' }))
      .toBe('reporte-alumnos-todos.xls');
  });

  test('builds Excel HTML with assigned instructor, monthly blocks including absences, and escaped text', () => {
    const html = buildStudentsReportHtml({
      alumnos: sampleStudents,
      bloquesMensuales: sampleMonthlyBlocks,
      periodLabel: 'Marzo 2026',
      instructorLabel: 'Todos',
      estadoLabel: 'Todos',
      generatedAt: new Date('2026-03-31T12:00:00Z'),
    });

    expect(html).toContain('Reporte de Alumnos - Marzo 2026');
    expect(html).toContain('Resumen por Instructor (Alumnos y Bloques)');
    expect(html).toContain('Bloques por Instructor por Mes');
    expect(html).toContain('<th>Instructor asignado</th>');
    expect(html).toContain('<th>Bloques inasistencia</th>');
    expect(html).toContain('<th>Total bloques a pagar</th>');
    expect(html).toContain('<td>Total bloques a pagar (realizados + inasistencia)</td><td>34</td>');
    expect(html).toContain('<td>Marzo 2026</td><td>Pedro Rojas</td><td>18</td><td>4</td><td>22</td><td>24</td>');
    expect(html).toContain('<td>Marzo 2026</td><td>Ana Torres</td><td>10</td><td>2</td><td>12</td><td>12</td>');
    expect(html).toContain('<td>Sin asignar</td>');
    expect(html).toContain('18.543.210-K');
    expect(html).toContain('Av. O&#39;Higgins &amp; Prat &lt;12&gt;');
    expect(html).toContain('1 pendiente');
    expect(html).toContain('Al día');
    expect(html).toContain('Sin pagos');

    // Students should be ordered by fecha_inicio ascending (Andrés 03-02 before Camila 03-10)
    expect(html.indexOf('Andrés Muñoz')).toBeLessThan(html.indexOf('Camila Soto'));
  });
});

describe('fuel Excel report helper', () => {
  test('builds fuel Excel HTML with patente, litros, monto and without kilometers metrics', () => {
    const html = buildFuelReportHtml({
      patente: 'ABCD12',
      fecha_desde: '2026-04-01',
      fecha_hasta: '2026-04-30',
      registros: [
        {
          id: 1,
          fecha: '2026-04-10',
          patente: 'ABCD12',
          litros: 40,
          monto: 52000,
          descripcion: 'Copec centro',
        },
        {
          id: 2,
          fecha: '2026-04-18',
          patente: 'ABCD12',
          litros: 20,
          monto: 26000,
          descripcion: '',
        },
      ],
      generatedAt: new Date('2026-04-30T12:00:00Z'),
    });

    expect(html).toContain('Reporte de Combustible');
    expect(html).toContain('<td>Patente</td><td>ABCD12</td>');
    expect(html).toContain('<td>Total litros</td><td>60.00</td>');
    expect(html).toContain('<th>Patente</th><th>Litros</th><th>Precio cargado</th><th>Descripción</th>');
    expect(html).toContain('Copec centro');
    expect(html).not.toMatch(/kil[oó]metros|km recorridos|km\/l|costo por km/i);
  });
});
