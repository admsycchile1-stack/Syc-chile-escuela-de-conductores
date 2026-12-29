import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Egresos from './Egresos';
import api from '../../api/axios';

jest.mock('../../api/axios', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

describe('Egresos (unified with Combustible)', () => {
  const categorias = [
    { id: 1, nombre: 'Combustible' },
    { id: 2, nombre: 'Arriendo' },
  ];

  const egresosData = [
    {
      id: 10,
      fecha: '2026-04-12',
      monto: 50000,
      categoria_id: 1,
      categoria: { id: 1, nombre: 'Combustible' },
      patente: 'ABCD12',
      litros: 40,
      descripcion: 'Copec',
      archivo_url: null,
    },
    {
      id: 11,
      fecha: '2026-04-10',
      monto: 300000,
      categoria_id: 2,
      categoria: { id: 2, nombre: 'Arriendo' },
      patente: null,
      litros: null,
      descripcion: 'Oficina',
      archivo_url: null,
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    api.get.mockImplementation((url, config) => {
      if (url === '/categorias') {
        return Promise.resolve({ data: categorias });
      }
      if (url === '/egresos') {
        const catId = config?.params?.categoria_id;
        const filtered = catId
          ? egresosData.filter((item) => String(item.categoria_id) === String(catId))
          : egresosData;
        return Promise.resolve({ data: filtered });
      }
      return Promise.resolve({ data: [] });
    });
    api.post.mockResolvedValue({ data: {} });
  });

  test('shows patente and litros fields without kilometers when selecting Combustible in the modal', async () => {
    render(<Egresos />);

    await waitFor(() => {
      expect(screen.getByText('Copec')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /nuevo egreso/i }));

    expect(screen.queryByLabelText(/patente/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/litros/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/kil[oó]metros/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^categoría \*/i), { target: { value: '1' } });

    expect(screen.getByLabelText(/patente/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/litros/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/precio cargado/i)).toBeInTheDocument();
    expect(screen.queryByText(/kil[oó]metros/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/fecha \*/i), { target: { value: '2026-04-20' } });
    fireEvent.change(screen.getByLabelText(/precio cargado/i), { target: { value: '45000' } });
    fireEvent.change(screen.getByLabelText(/patente/i), { target: { value: 'xyzw99' } });
    fireEvent.change(screen.getByLabelText(/litros/i), { target: { value: '35,5' } });
    fireEvent.change(screen.getByLabelText(/descripción/i), { target: { value: 'Shell' } });

    fireEvent.click(screen.getByRole('button', { name: /^crear$/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(1);
    });

    const [url, formData] = api.post.mock.calls[0];
    expect(url).toBe('/egresos');
    expect(formData.get('categoria_id')).toBe('1');
    expect(formData.get('fecha')).toBe('2026-04-20');
    expect(formData.get('monto')).toBe('45000');
    expect(formData.get('patente')).toBe('XYZW99');
    expect(formData.get('litros')).toBe('35.5');
    expect(formData.get('descripcion')).toBe('Shell');
    expect(formData.get('kilometros_recorridos')).toBeNull();
  });

  test('shows fuel summary, patente filter, and Excel export without kilometers when filtering by Combustible', async () => {
    render(<Egresos />);

    await waitFor(() => {
      expect(screen.getByText('Copec')).toBeInTheDocument();
    });

    expect(screen.queryByPlaceholderText(/buscar por patente/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /exportar excel/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filtrar por categoría/i), { target: { value: '1' } });

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/buscar por patente/i)).toBeInTheDocument();
      expect(screen.queryByText('Oficina')).not.toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /exportar excel/i })).toBeInTheDocument();
    expect(screen.getAllByText('40.00 L').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('ABCD12')).toBeInTheDocument();
    expect(screen.queryByText(/kil[oó]metros/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/rendimiento/i)).not.toBeInTheDocument();
  });
});
