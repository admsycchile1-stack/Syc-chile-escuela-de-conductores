import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { HiOutlineCalendar, HiOutlineMenuAlt2 } from 'react-icons/hi';
import Sidebar, { navigation } from './Sidebar';

const dateFormat = new Intl.DateTimeFormat('es-CL', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Santiago',
});

const Layout = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const menuButton = useRef(null);
  const closeButton = useRef(null);
  const workspace = useRef(null);
  const { pathname } = useLocation();
  const section = navigation.find(({ items }) => items.some(({ path }) =>
    pathname === path || (path !== '/' && pathname.startsWith(path + '/'))));

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const content = workspace.current;
    const trigger = menuButton.current;
    content.inert = true;
    const focusFrame = window.requestAnimationFrame(() => closeButton.current?.focus());
    const handleEscape = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener('keydown', handleEscape);
      content.inert = false;
      trigger?.focus();
    };
  }, [menuOpen]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 900px)');
    const onResize = (event) => {
      if (event.matches) setMenuOpen(false);
    };
    desktop.addEventListener('change', onResize);
    return () => desktop.removeEventListener('change', onResize);
  }, []);

  return (
    <div className={compact ? 'syc-shell is-compact' : 'syc-shell'}>
      <Sidebar open={menuOpen} onClose={closeMenu} closeButtonRef={closeButton}
        compact={compact} onToggleCompact={() => setCompact(!compact)} />
      {menuOpen && <div className="syc-nav-backdrop" onClick={closeMenu} aria-hidden="true" />}
      <div ref={workspace} className="syc-workspace">
        <header className="syc-topbar">
          <div className="syc-topbar-location">
            <button ref={menuButton} type="button" className="syc-menu-button" onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Abrir menú" aria-controls="site-navigation" aria-expanded={menuOpen}>
              <HiOutlineMenuAlt2 />
            </button>
            <span>Panel de gestión</span><span aria-hidden="true" className="syc-topbar-divider">/</span>
            <strong>{section?.label || 'Escuela'}</strong>
          </div>
          <div className="syc-topbar-date"><HiOutlineCalendar aria-hidden="true" />{dateFormat.format(new Date())}</div>
        </header>
        <main className={pathname === '/alumnos' || pathname === '/alumnos/' ? 'syc-content syc-content-wide' : 'syc-content'} id="contenido">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
