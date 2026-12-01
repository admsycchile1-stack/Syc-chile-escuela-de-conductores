import React, { useEffect, useId, useRef, useState } from 'react';

const maxResults = 12;
const normalizeName = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase('es-CL').trim().replace(/\s+/g, ' ');
const normalizeRut = (value) => value.replace(/[.\s-]/g, '').toLowerCase();

const StudentPicker = ({ students, value, onChange, disabled }) => {
  const inputId = useId();
  const listId = inputId + '-results';
  const list = useRef(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const selected = students.find(({ id }) => String(id) === value);
  const name = normalizeName(query);
  const rut = /^[\d.kK\s-]+$/.test(query) && /\d/.test(query) ? normalizeRut(query) : '';
  const matches = open ? students.filter((student) =>
    normalizeName(student.nombre).includes(name) || (rut && normalizeRut(student.rut || '').includes(rut))) : [];
  const results = matches.slice(0, maxResults);

  useEffect(() => {
    if (open && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  const choose = (student) => {
    onChange(String(student.id));
    setQuery('');
    close();
  };

  const handleKey = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        if (event.key === 'ArrowDown') setActive(0);
      } else if (results.length) {
        setActive(event.key === 'ArrowDown' ? Math.min(active + 1, results.length - 1) :
          active <= 0 ? results.length - 1 : active - 1);
      }
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      const result = results[active] || (results.length === 1 ? results[0] : null);
      if (result) choose(result);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  return (
    <div className="agenda-student-picker">
      <label className="label-field" htmlFor={inputId}>Alumno</label>
      <input id={inputId} type="text" className="input-field" autoComplete="off" role="combobox"
        aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && results[active] ? listId + '-' + results[active].id : undefined}
        placeholder="Buscar por nombre o RUT" required disabled={disabled} value={selected?.nombre ?? query}
        onFocus={() => setOpen(true)} onBlur={close} onKeyDown={handleKey}
        onChange={(event) => {
          setQuery(event.target.value);
          if (value) onChange('');
          setOpen(true);
          setActive(-1);
        }} />
      {open && (
        <div className="agenda-student-results">
          <ul role="listbox" id={listId} aria-label="Resultados de alumnos" ref={list}>
            {results.map((student, index) => (
              <li key={student.id} id={listId + '-' + student.id} role="option"
                aria-selected={String(student.id) === value} data-active={index === active}
                onMouseDown={(event) => event.preventDefault()} onClick={() => choose(student)}>
                <strong>{student.nombre}</strong>
                {student.rut && <small>{student.rut}</small>}
              </li>
            ))}
          </ul>
          {!results.length && <p role="status">No se encontraron alumnos.</p>}
          {matches.length > maxResults && <p>Mostrando {maxResults} de {matches.length}. Escribe más para afinar la búsqueda.</p>}
        </div>
      )}
    </div>
  );
};

export default StudentPicker;
