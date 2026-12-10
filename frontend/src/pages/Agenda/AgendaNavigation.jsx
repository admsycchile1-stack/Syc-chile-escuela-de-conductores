import React from 'react';
import { NavLink } from 'react-router-dom';

const sections = [
  ['/agenda', 'Prácticas'],
  ['/agenda/psicotecnicos', 'Psicotécnicos'],
  ['/agenda/examenes-municipales', 'Exámenes municipales'],
];

const AgendaNavigation = () => (
  <nav className="agenda-sections" aria-label="Secciones de Agenda">
    {sections.map(([path, label]) => (
      <NavLink key={path} to={path} end className={({ isActive }) => isActive ? 'btn-primary' : 'btn-secondary'}>
        {label}
      </NavLink>
    ))}
  </nav>
);

export default AgendaNavigation;
