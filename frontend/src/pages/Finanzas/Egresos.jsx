import React, { useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import Modal from '../../components/common/Modal';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import {
  formatDate,
  formatCurrency,
  formatDecimalInput,
  formatNumberInput,
  parseDecimalInput,
  parseNumberInput,
} from '../../utils/formatters';
import { exportFuelReportToExcel } from '../../utils/excel';
import { buildFileUrl } from '../../utils/urls';
import {
  HiOutlinePlus,
  HiOutlinePencil,
  HiOutlineTrash,
  HiOutlineTrendingDown,
  HiOutlineUpload,
  HiOutlineFilter,
  HiOutlineTag,
  HiOutlineCalendar,
  HiOutlineDownload,
  HiOutlineSearch,
} from 'react-icons/hi';

export const isCombustibleCategory = (nombre) => (
  String(nombre || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase() === 'combustible'
);

const initialForm = {
  monto: '',
  fecha: '',
  categoria_id: '',
  descripcion: '',
  patente: '',
  litros: '',
};

const Egresos = () => {
  const [egresos, setEgresos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [filters, setFilters] = useState({
    categoria_id: '',
    patente: '',
    fecha_desde: '',
    fecha_hasta: '',
  });
  const [form, setForm] = useState(initialForm);
  const [archivoFile, setArchivoFile] = useState(null);
  const [catForm, setCatForm] = useState({ nombre: '' });
  const [error, setError] = useState('');
  const [catError, setCatError] = useState('');

  const selectedFilterCategory = useMemo(
    () => categorias.find((c) => String(c.id) === String(filters.categoria_id)),
    [categorias, filters.categoria_id]
  );
  const isFilteringCombustible = isCombustibleCategory(selectedFilterCategory?.nombre);

  const selectedFormCategory = useMemo(
    () => categorias.find((c) => String(c.id) === String(form.categoria_id)),
    [categorias, form.categoria_id]
  );
  const isFormCombustible = isCombustibleCategory(selectedFormCategory?.nombre);

  const fetchEgresos = async (activeFilters = filters) => {
    try {
      const params = {};
      if (activeFilters.categoria_id) params.categoria_id = activeFilters.categoria_id;
      if (activeFilters.patente) params.patente = activeFilters.patente;
      if (activeFilters.fecha_desde) params.fecha_desde = activeFilters.fecha_desde;
      if (activeFilters.fecha_hasta) params.fecha_hasta = activeFilters.fecha_hasta;
      const res = await api.get('/egresos', { params });
      setEgresos(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategorias = async () => {
    try {
      const res = await api.get('/categorias');
      setCategorias(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const loadEgresos = async () => {
      try {
        const params = {};
        if (filters.categoria_id) params.categoria_id = filters.categoria_id;
        if (filters.patente) params.patente = filters.patente;
        if (filters.fecha_desde) params.fecha_desde = filters.fecha_desde;
        if (filters.fecha_hasta) params.fecha_hasta = filters.fecha_hasta;
        const res = await api.get('/egresos', { params });
        setEgresos(res.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadEgresos();
  }, [filters.categoria_id, filters.patente, filters.fecha_desde, filters.fecha_hasta]);

  useEffect(() => {
    fetchCategorias();
  }, []);

  const resumen = useMemo(() => {
    const totalMonto = egresos.reduce((sum, e) => sum + parseFloat(e.monto || 0), 0);
    const totalLitros = egresos.reduce((sum, e) => sum + parseFloat(e.litros || 0), 0);
    return {
      totalMonto,
      totalLitros,
      precioPromedioLitro: totalLitros > 0 ? totalMonto / totalLitros : 0,
    };
  }, [egresos]);

  const handleFilterCategoriaChange = (nextCategoriaId) => {
    const nextCategory = categorias.find((c) => String(c.id) === String(nextCategoriaId));
    const nextIsCombustible = isCombustibleCategory(nextCategory?.nombre);
    setFilters((current) => ({
      ...current,
      categoria_id: nextCategoriaId,
      patente: nextIsCombustible ? current.patente : '',
    }));
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...initialForm,
      categoria_id: filters.categoria_id || '',
    });
    setArchivoFile(null);
    setError('');
    setShowModal(true);
  };

  const openEdit = (egreso) => {
    setEditing(egreso);
    setForm({
      monto: egreso.monto != null ? formatNumberInput(egreso.monto) : '',
      fecha: egreso.fecha || '',
      categoria_id: egreso.categoria_id ? String(egreso.categoria_id) : '',
      descripcion: egreso.descripcion || '',
      patente: egreso.patente || '',
      litros: egreso.litros != null ? formatDecimalInput(egreso.litros) : '',
    });
    setArchivoFile(null);
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const formData = new FormData();
      formData.append('monto', parseNumberInput(form.monto));
      formData.append('fecha', form.fecha);
      formData.append('categoria_id', form.categoria_id);
      formData.append('descripcion', form.descripcion);
      if (isFormCombustible) {
        formData.append('patente', form.patente.trim().toUpperCase());
        formData.append('litros', parseDecimalInput(form.litros));
      }
      if (archivoFile) formData.append('archivo', archivoFile);

      if (editing) {
        await api.put(`/egresos/${editing.id}`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      } else {
        await api.post('/egresos', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      setShowModal(false);
      fetchEgresos();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al guardar');
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/egresos/${deleteConfirm.id}`);
      setDeleteConfirm(null);
      fetchEgresos();
    } catch (err) {
      console.error(err);
      setDeleteConfirm(null);
    }
  };

  const handleCatSubmit = async (e) => {
    e.preventDefault();
    setCatError('');
    try {
      await api.post('/categorias', catForm);
      setShowCatModal(false);
      setCatForm({ nombre: '' });
      fetchCategorias();
    } catch (err) {
      setCatError(err.response?.data?.error || 'Error al crear categoría');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Egresos</h1>
          <p className="text-dark-400 mt-1">
            Total: <span className="text-red-800 font-semibold">{formatCurrency(resumen.totalMonto)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isFilteringCombustible && (
            <button
              type="button"
              onClick={() => exportFuelReportToExcel({ ...filters, registros: egresos })}
              className="btn-success flex items-center gap-2"
              disabled={egresos.length === 0}
            >
              <HiOutlineDownload className="text-lg" /> Exportar Excel
            </button>
          )}
          <button
            type="button"
            onClick={() => { setShowCatModal(true); setCatError(''); }}
            className="btn-secondary flex items-center gap-2"
          >
            <HiOutlineTag /> Categorías
          </button>
          <button type="button" onClick={openCreate} className="btn-danger flex items-center gap-2">
            <HiOutlinePlus className="text-lg" /> Nuevo Egreso
          </button>
        </div>
      </div>

      {isFilteringCombustible && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="glass-card p-5">
            <p className="text-dark-400 text-sm mb-2">Total litros</p>
            <p className="text-2xl font-bold text-dark-50">{resumen.totalLitros.toFixed(2)} L</p>
          </div>
          <div className="glass-card p-5">
            <p className="text-dark-400 text-sm mb-2">Total cargado</p>
            <p className="text-2xl font-bold text-emerald-800">{formatCurrency(resumen.totalMonto)}</p>
          </div>
          <div className="glass-card p-5">
            <p className="text-dark-400 text-sm mb-2">Precio promedio / L</p>
            <p className="text-2xl font-bold text-amber-800">{formatCurrency(resumen.precioPromedioLitro)}</p>
          </div>
        </div>
      )}

      <div className={`glass-card p-4 grid grid-cols-1 gap-4 ${isFilteringCombustible ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        <div className="relative">
          <HiOutlineFilter className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-500 pointer-events-none" />
          <select
            aria-label="Filtrar por categoría"
            value={filters.categoria_id}
            onChange={(e) => handleFilterCategoriaChange(e.target.value)}
            className="select-field pl-10"
          >
            <option value="">Todas las categorías</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        {isFilteringCombustible && (
          <div className="relative">
            <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-500 pointer-events-none" />
            <input
              type="text"
              aria-label="Buscar por patente"
              value={filters.patente}
              onChange={(e) => setFilters((current) => ({ ...current, patente: e.target.value.toUpperCase() }))}
              className="input-field pl-10 uppercase"
              placeholder="Buscar por patente..."
            />
          </div>
        )}
        <div className="relative">
          <HiOutlineCalendar className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-500 pointer-events-none" />
          <input
            type="date"
            aria-label="Fecha desde"
            title="Fecha desde"
            value={filters.fecha_desde}
            onChange={(e) => setFilters((current) => ({ ...current, fecha_desde: e.target.value }))}
            className="input-field pl-10"
          />
        </div>
        <div className="relative">
          <HiOutlineCalendar className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-500 pointer-events-none" />
          <input
            type="date"
            aria-label="Fecha hasta"
            title="Fecha hasta"
            value={filters.fecha_hasta}
            onChange={(e) => setFilters((current) => ({ ...current, fecha_hasta: e.target.value }))}
            className="input-field pl-10"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-10 h-10 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
        </div>
      ) : egresos.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <HiOutlineTrendingDown className="text-4xl text-dark-600 mx-auto mb-3" />
          <p className="text-dark-400">
            {isFilteringCombustible ? 'No hay registros de combustible' : 'No hay egresos registrados'}
          </p>
        </div>
      ) : (
        <div className="glass-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-dark-700/50">
                  <th className="table-header">Fecha</th>
                  {isFilteringCombustible ? (
                    <>
                      <th className="table-header">Patente</th>
                      <th className="table-header">Litros</th>
                      <th className="table-header">Precio Cargado</th>
                    </>
                  ) : (
                    <>
                      <th className="table-header">Monto</th>
                      <th className="table-header">Categoría</th>
                    </>
                  )}
                  <th className="table-header hidden md:table-cell">Descripción</th>
                  <th className="table-header hidden md:table-cell">Archivo</th>
                  <th className="table-header text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-700/30">
                {egresos.map((egreso) => {
                  const hasFuelInfo = Boolean(egreso.patente || egreso.litros != null);
                  return (
                    <tr key={egreso.id} className="hover:bg-dark-800/40 transition-colors">
                      <td className="table-cell">{formatDate(egreso.fecha)}</td>
                      {isFilteringCombustible ? (
                        <>
                          <td className="table-cell font-medium text-dark-50">{egreso.patente || '-'}</td>
                          <td className="table-cell text-dark-300">
                            {egreso.litros != null ? `${Number(egreso.litros).toFixed(2)} L` : '-'}
                          </td>
                          <td className="table-cell font-medium text-red-800">{formatCurrency(egreso.monto)}</td>
                        </>
                      ) : (
                        <>
                          <td className="table-cell font-medium text-red-800">{formatCurrency(egreso.monto)}</td>
                          <td className="table-cell">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-dark-700 text-dark-300 border border-dark-600">
                              {egreso.categoria?.nombre || '-'}
                            </span>
                            {hasFuelInfo && (
                              <span className="block text-xs text-dark-400 mt-1">
                                {[
                                  egreso.patente,
                                  egreso.litros != null ? `${Number(egreso.litros).toFixed(2)} L` : null,
                                ].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </td>
                        </>
                      )}
                      <td className="table-cell hidden md:table-cell text-dark-300">{egreso.descripcion || '-'}</td>
                      <td className="table-cell hidden md:table-cell">
                        {egreso.archivo_url ? (
                          <a
                            href={buildFileUrl(egreso.archivo_url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary-400 hover:text-primary-300 text-sm"
                          >
                            Ver
                          </a>
                        ) : '-'}
                      </td>
                      <td className="table-cell text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(egreso)}
                            className="p-2 rounded-lg text-dark-400 hover:text-amber-800 hover:bg-amber-500/10 transition-all"
                            title="Editar"
                          >
                            <HiOutlinePencil />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirm(egreso)}
                            className="p-2 rounded-lg text-dark-400 hover:text-red-800 hover:bg-red-500/10 transition-all"
                            title="Eliminar"
                          >
                            <HiOutlineTrash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Egreso Modal */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar Egreso' : 'Nuevo Egreso'}>
        {error && (
          <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-800 text-sm">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="egreso-categoria" className="label-field">Categoría *</label>
            <select
              id="egreso-categoria"
              value={form.categoria_id}
              onChange={(e) => setForm({ ...form, categoria_id: e.target.value })}
              className="select-field"
              required
            >
              <option value="">Seleccionar</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="egreso-fecha" className="label-field">Fecha *</label>
              <input
                id="egreso-fecha"
                type="date"
                value={form.fecha}
                onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label htmlFor="egreso-monto" className="label-field">
                {isFormCombustible ? 'Precio Cargado *' : 'Monto *'}
              </label>
              <input
                id="egreso-monto"
                type="text"
                value={form.monto}
                onChange={(e) => setForm({ ...form, monto: formatNumberInput(e.target.value) })}
                className="input-field"
                required
                placeholder={isFormCombustible ? '50.000' : '1.000'}
              />
            </div>
          </div>

          {isFormCombustible && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="egreso-patente" className="label-field">Patente *</label>
                <input
                  id="egreso-patente"
                  type="text"
                  value={form.patente}
                  onChange={(e) => setForm({ ...form, patente: e.target.value.toUpperCase() })}
                  className="input-field uppercase"
                  placeholder="ABCD12"
                  required
                />
              </div>
              <div>
                <label htmlFor="egreso-litros" className="label-field">Litros *</label>
                <input
                  id="egreso-litros"
                  type="text"
                  value={form.litros}
                  onChange={(e) => setForm({ ...form, litros: formatDecimalInput(e.target.value) })}
                  className="input-field"
                  placeholder="42,5"
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="egreso-descripcion" className="label-field">Descripción</label>
            <input
              id="egreso-descripcion"
              type="text"
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
              className="input-field"
              placeholder={isFormCombustible ? 'Opcional (estación, observaciones...)' : ''}
            />
          </div>

          <div>
            <label className="label-field">Boleta / Factura</label>
            <label className="flex items-center gap-2 btn-secondary cursor-pointer text-sm w-fit">
              <HiOutlineUpload /> Seleccionar archivo
              <input type="file" className="hidden" accept="image/*,.pdf" onChange={(e) => setArchivoFile(e.target.files[0])} />
            </label>
            {archivoFile && <span className="text-dark-400 text-sm mt-1 block">{archivoFile.name}</span>}
          </div>

          <div className="flex gap-3 pt-4 border-t border-dark-700/50">
            <button type="button" onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancelar</button>
            <button type="submit" className="btn-primary flex-1">{editing ? 'Guardar' : 'Crear'}</button>
          </div>
        </form>
      </Modal>

      {/* Category Modal */}
      <Modal isOpen={showCatModal} onClose={() => setShowCatModal(false)} title="Nueva Categoría" size="sm">
        {catError && (
          <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-800 text-sm">
            {catError}
          </div>
        )}
        <form onSubmit={handleCatSubmit} className="space-y-4">
          <div>
            <label className="label-field">Nombre de la categoría *</label>
            <input
              type="text"
              value={catForm.nombre}
              onChange={(e) => setCatForm({ nombre: e.target.value })}
              className="input-field"
              required
              placeholder="Ej: Mantención"
            />
          </div>
          <div className="mb-4">
            <p className="text-dark-400 text-sm mb-2">Categorías existentes:</p>
            <div className="flex flex-wrap gap-2">
              {categorias.map((c) => (
                <span key={c.id} className="px-3 py-1 bg-dark-700 text-dark-300 rounded-lg text-xs border border-dark-600">
                  {c.nombre}
                </span>
              ))}
              {categorias.length === 0 && <span className="text-dark-500 text-xs">Ninguna</span>}
            </div>
          </div>
          <div className="flex gap-3 pt-4 border-t border-dark-700/50">
            <button type="button" onClick={() => setShowCatModal(false)} className="btn-secondary flex-1">Cerrar</button>
            <button type="submit" className="btn-primary flex-1">Crear Categoría</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={handleDelete}
        title="Eliminar Egreso"
        message={
          deleteConfirm?.patente
            ? `¿Eliminar el egreso de combustible (${deleteConfirm.patente}) del ${formatDate(deleteConfirm.fecha)}?`
            : '¿Eliminar este egreso?'
        }
      />
    </div>
  );
};

export default Egresos;
