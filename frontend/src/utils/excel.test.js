import {
  buildStudentsReportHtml,
  studentsReportFilename,
  summarizeStudentsByInstructor,
} from './excel';

describe('students Excel report helpers', () => {
  const sampleStudents = [
    {
      id: 1,
      nombre: 'Camila Soto',
      rut: '18543210k',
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

  test('summarizes assigned instructors alphabetically and places unassigned last', () => {
    const summary = summarizeStudentsByInstructor(sampleStudents);
    expect(summary).toEqual([
      { nombre: 'Pedro Rojas', total: 2, sinAsignar: false },
      { nombre: 'Sin asignar', total: 1, sinAsignar: true },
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

  test('builds Excel HTML containing assigned instructor, summary, and escaped text', () => {
    const html = buildStudentsReportHtml({
      alumnos: sampleStudents,
      periodLabel: 'Marzo 2026',
      instructorLabel: 'Todos',
      estadoLabel: 'Todos',
      generatedAt: new Date('2026-03-31T12:00:00Z'),
    });

    expect(html).toContain('Reporte de Alumnos - Marzo 2026');
    expect(html).toContain('Alumnos por Instructor Asignado');
    expect(html).toContain('<th>Instructor asignado</th>');
    expect(html).toContain('<td>Pedro Rojas</td>');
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
