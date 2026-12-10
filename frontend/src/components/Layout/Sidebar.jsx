import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  HiOutlineAcademicCap, HiOutlineUsers, HiOutlineUserGroup, HiOutlineCurrencyDollar,
  HiOutlineDocumentText, HiOutlineChartBar, HiOutlineLogout, HiOutlineHome,
  HiOutlineCash, HiOutlineTrendingDown, HiOutlineTruck, HiOutlineX, HiOutlineChevronDoubleLeft,
  HiOutlineChevronDoubleRight, HiOutlineCalendar, HiOutlineCloud, HiOutlineBookOpen,
} from 'react-icons/hi';
import Brand from './Brand';

export const navigation = [
  { label: 'Escuela', items: [
    { path: '/', label: 'Resumen', icon: HiOutlineHome },
    { path: '/agenda', label: 'Agenda', icon: HiOutlineCalendar },
    { path: '/alumnos', label: 'Alumnos', icon: HiOutlineAcademicCap },
    { path: '/instructores', label: 'Instructores', icon: HiOutlineUserGroup },
    { path: '/documentos', label: 'Documentos', icon: HiOutlineDocumentText },
    { path: '/manual', label: 'Manual', icon: HiOutlineBookOpen },
  ] },
  { label: 'Finanzas', items: [
    { path: '/ingresos', label: 'Ingresos', icon: HiOutlineCash },
    { path: '/egresos', label: 'Egresos', icon: HiOutlineTrendingDown },
    { path: '/combustible', label: 'Combustible', icon: HiOutlineTruck },
    { path: '/reportes', label: 'Reportes', icon: HiOutlineCurrencyDollar },
  ] },
  { label: 'Administración', items: [
    { path: '/estadisticas', label: 'Estadísticas', icon: HiOutlineChartBar },
    { path: '/usuarios', label: 'Usuarios', icon: HiOutlineUsers },
    { path: '/integraciones/google-drive', label: 'Google Drive', icon: HiOutlineCloud },
  ] },
];

export const getInitials = (name) => name?.trim().split(/\s+/).slice(0, 2)
  .map((part) => part[0]).join('').toUpperCase() || 'S';

const Sidebar = ({ open, onClose, closeButtonRef, compact, onToggleCompact }) => {
  const { logout, usuario } = useAuth();

  return (
    <aside id="site-navigation" className={open ? 'syc-sidebar is-open' : 'syc-sidebar'}
      role={open ? 'dialog' : undefined} aria-modal={open || undefined} aria-label="Menú de navegación">
      <div className="syc-sidebar-brand">
        <NavLink to="/" onClick={onClose} aria-label="SYC Chile, inicio"><Brand /></NavLink>
        <button ref={closeButtonRef} type="button" className="syc-mobile-close" onClick={onClose}
          aria-label="Cerrar menú"><HiOutlineX /></button>
      </div>
      <nav className="syc-nav" aria-label="Navegación principal">
        {navigation.map(({ label, items }) => (
          <div key={label} className="syc-nav-group">
            <p>{label}</p>
            {items.map(({ path, label: name, icon: Icon }) => (
              <NavLink key={path} to={path} end={path === '/'} onClick={onClose} aria-label={name} title={compact ? name : undefined}
                className={({ isActive }) => isActive ? 'syc-nav-link is-active' : 'syc-nav-link'}>
                <Icon aria-hidden="true" />
                <span>{name}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <button type="button" className="syc-collapse-button" onClick={onToggleCompact}
        aria-label={compact ? 'Expandir navegación' : 'Contraer navegación'}
        title={compact ? 'Expandir navegación' : 'Contraer navegación'}>
        {compact ? <HiOutlineChevronDoubleRight /> : <HiOutlineChevronDoubleLeft />}
      </button>
      <div className="syc-account">
        <div className="syc-account-avatar" aria-hidden="true">{getInitials(usuario?.nombre)}</div>
        <div className="syc-account-name">
          <strong>{usuario?.nombre || 'Mi cuenta'}</strong>
          <span>{usuario?.email}</span>
        </div>
        <button type="button" onClick={logout} aria-label="Cerrar sesión" title="Cerrar sesión">
          <HiOutlineLogout />
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
