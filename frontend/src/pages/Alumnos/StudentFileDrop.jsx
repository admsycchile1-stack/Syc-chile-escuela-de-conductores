import React, { useState } from 'react';
import { HiOutlineUpload } from 'react-icons/hi';

const documentExtensions = ['.pdf', '.jpg', '.jpeg', '.png', '.gif', '.webp'];
const receiptExtensions = [...documentExtensions, '.msg', '.eml'];

const StudentFileDrop = ({ label, onFile, file, busy = false, maxSizeMB = 10, allowEmail = false }) => {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const extensions = allowEmail ? receiptExtensions : documentExtensions;

  const select = (files) => {
    setError('');
    if (busy || !files.length) return;
    if (files.length !== 1) {
      setError('Selecciona un archivo a la vez.');
    } else if (!extensions.some((extension) => files[0].name.toLowerCase().endsWith(extension))) {
      setError(allowEmail
        ? 'Selecciona un PDF, una imagen JPG, PNG, GIF o WebP, o un correo de Outlook (.msg o .eml).'
        : 'Selecciona un PDF o una imagen JPG, PNG, GIF o WebP.');
    } else if (files[0].size > maxSizeMB * 1024 * 1024) {
      setError('El archivo supera el límite de ' + maxSizeMB + ' MB.');
    } else {
      onFile(files[0]);
    }
  };

  return (
    <div>
      <label className={'student-file-drop' + (dragging ? ' is-dragging' : '')}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = busy ? 'none' : 'copy';
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          select(event.dataTransfer.files);
        }}>
        <input className="sr-only" type="file" aria-label={label} accept={extensions.join(',')} disabled={busy}
          onChange={(event) => {
            select(event.currentTarget.files);
            event.currentTarget.value = '';
          }} />
        <HiOutlineUpload aria-hidden="true" />
        <span>{busy ? 'Subiendo…' : file ? file.name : 'Arrastra o selecciona un archivo'}</span>
      </label>
      {file && <button type="button" className="mt-2 text-xs text-primary-600 underline" onClick={() => {
        setError('');
        onFile(null);
      }} disabled={busy}>Quitar archivo</button>}
      {error && <p className="student-upload-error" role="alert">{error}</p>}
    </div>
  );
};

export default StudentFileDrop;
