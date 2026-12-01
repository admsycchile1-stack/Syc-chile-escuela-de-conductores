import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiOutlineAcademicCap, HiOutlineArrowRight, HiOutlineChartBar, HiOutlineDocumentText } from 'react-icons/hi';
import api from '../api/axios';
import { formatCurrency } from '../utils/formatters';

const studentMetrics = [
  { key: 'totalAlumnos', label: 'Alumnos registrados', color: 'total' },
  { key: 'alumnosEnCurso', label: 'En curso', color: 'active' },
  { key: 'alumnosFinalizados', label: 'Finalizados', color: 'done' },
  { key: 'alumnosAbandonados', label: 'Abandonados', color: 'left' },
];

const shortcuts = [
  { to: '/alumnos', label: 'Alumnos', detail: 'Matrículas y fichas', icon: HiOutlineAcademicCap },
  { to: '/documentos', label: 'Documentos', detail: 'Archivos de la escuela', icon: HiOutlineDocumentText },
  { to: '/estadisticas', label: 'Estadísticas', detail: 'Actividad académica', icon: HiOutlineChartBar },
];

const periods = [
  { label: 'Este mes', income: 'ingresosMes', expense: 'egresosMes', balance: 'balanceMes' },
  { label: 'Acumulado', income: 'totalIngresos', expense: 'totalEgresos', balance: 'balance' },
];

const Dashboard = () => {
  const [resumen, setResumen] = useState(null);
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/estadisticas/resumen', { signal: controller.signal })
      .then(({ data }) => setResumen(data))
      .catch(() => { if (!controller.signal.aborted) setResumen(null); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request]);

  const count = (key) => resumen ? Number(resumen[key] ?? 0).toLocaleString('es-CL') : '—';
  const amount = (key) => resumen ? formatCurrency(resumen[key] ?? 0) : '—';

  return (
    <div className="syc-dashboard">
      <section className="syc-hero">
        <img src={process.env.PUBLIC_URL + '/ruta-syc.webp'} alt="" />
        <div className="syc-hero-copy">
          <h1>Resumen de<br />operaciones</h1>
          <p>Alumnos y finanzas de tu escuela en un solo lugar.</p>
          <Link to="/alumnos" className="syc-hero-action">Gestionar alumnos <HiOutlineArrowRight aria-hidden="true" /></Link>
        </div>
      </section>

      {loading && <p className="syc-data-message" role="status">Cargando resumen…</p>}
      {!loading && !resumen && (
        <div className="syc-data-message" role="status">
          <p>No pudimos cargar los datos del resumen.</p>
          <button type="button" className="btn-secondary" onClick={() => {
            setLoading(true);
            setRequest(request + 1);
          }}>Volver a intentar</button>
        </div>
      )}

      <div className="syc-dashboard-grid">
        <section className="syc-panel syc-students" aria-labelledby="student-summary">
          <header className="syc-panel-header">
            <h2 id="student-summary">Actividad académica</h2>
            <Link to="/alumnos">Ver alumnos <HiOutlineArrowRight aria-hidden="true" /></Link>
          </header>
          <dl className="syc-student-metrics">
            {studentMetrics.map(({ key, label, color }) => (
              <div key={key} className={'syc-metric syc-metric-' + color}>
                <dt>{label}</dt>
                <dd>{count(key)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="syc-panel syc-finance" aria-labelledby="finance-title">
          <header className="syc-panel-header">
            <h2 id="finance-title">Finanzas</h2>
            <Link to="/reportes">Ver reportes <HiOutlineArrowRight aria-hidden="true" /></Link>
          </header>
          <div className="syc-finance-grid">
            {periods.map(({ label, income, expense, balance }) => (
              <div className="syc-finance-period" key={label}>
                <h3>{label}</h3>
                <dl>
                  <div><dt>Ingresos</dt><dd>{amount(income)}</dd></div>
                  <div><dt>Egresos</dt><dd>{amount(expense)}</dd></div>
                  <div className="syc-balance"><dt>Balance</dt><dd className={resumen?.[balance] < 0 ? 'text-red-700' : ''}>{amount(balance)}</dd></div>
                </dl>
              </div>
            ))}
          </div>
        </section>
        <section className="syc-panel syc-shortcuts" aria-labelledby="quick-links">
          <header className="syc-panel-header"><h2 id="quick-links">Accesos directos</h2></header>
          {shortcuts.map(({ to, label, detail, icon: Icon }) => (
            <Link key={to} to={to} className="syc-shortcut">
              <span className="syc-shortcut-icon"><Icon aria-hidden="true" /></span>
              <span><strong>{label}</strong><small>{detail}</small></span>
              <HiOutlineArrowRight aria-hidden="true" />
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
};

export default Dashboard;
