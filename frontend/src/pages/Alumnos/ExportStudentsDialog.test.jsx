import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ExportStudentsDialog from './ExportStudentsDialog';
import api from '../../api/axios';
import * as excelUtils from '../../utils/excel';

jest.mock('../../api/axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

describe('ExportStudentsDialog', () => {
  const instructors = [
    { id: 1, nombre: 'Juan Pérez' },
    { id: 2, nombre: 'María González' },
  ];

  const marchStudents = [
    {
      id: 10,
      nombre: 'Lucas Vega',
      rut: '18.111.222-3',
      instructor_id: 1,
      instructor: { id: 1, nombre: 'Juan Pérez' },
      estado: 'en_curso',
      fecha_inicio: '2026-03-05',
    },
    {
      id: 11,
      nombre: 'Sofía Díaz',
      rut: '19.222.333-4',
      instructor_id: null,
      instructor: null,
      estado: 'en_curso',
      fecha_inicio: '2026-03-12',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('loads students by selected month, displays instructor summary, and exports Excel', async () => {
    api.get.mockResolvedValue({ data: marchStudents });
    const exportSpy = jest.spyOn(excelUtils, 'exportStudentsReportToExcel').mockImplementation(() => {});
    const onClose = jest.fn();
    const onExported = jest.fn();

    render(
      <ExportStudentsDialog
        instructors={instructors}
        years={[2026, 2025]}
        initialMonth="3"
        initialYear="2026"
        onClose={onClose}
        onExported={onExported}
      />
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/alumnos',
        expect.objectContaining({
          params: expect.objectContaining({ mes: '3', anio: '2026' }),
        })
      );
    });

    expect(await screen.findByText('2 alumnos encontrados')).toBeInTheDocument();
    expect(screen.getByText('Resumen por instructor asignado')).toBeInTheDocument();
    expect(screen.getAllByText('Juan Pérez').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Sin asignar').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /descargar excel/i }));

    expect(exportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        alumnos: marchStudents,
        period: 'month',
        month: '3',
        year: '2026',
        periodLabel: 'Marzo 2026',
      })
    );
    expect(onExported).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    exportSpy.mockRestore();
  });

  test('re-queries when changing month and allows switching to all students', async () => {
    api.get.mockResolvedValue({ data: [] });

    render(
      <ExportStudentsDialog
        instructors={instructors}
        years={[2026]}
        initialMonth="3"
        initialYear="2026"
        onClose={jest.fn()}
      />
    );

    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: /descargar excel/i })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Mes de inicio'), { target: { value: '7' } });

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith(
        '/alumnos',
        expect.objectContaining({
          params: expect.objectContaining({ mes: '7', anio: '2026' }),
        })
      );
    });

    fireEvent.change(screen.getByLabelText('Período'), { target: { value: 'all' } });

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith(
        '/alumnos',
        expect.objectContaining({
          params: expect.objectContaining({ mes: undefined, anio: undefined }),
        })
      );
    });
  });
});
