import React, { useState } from 'react';
import api from '../../api/axios';
import { buildFileUrl } from '../../utils/urls';

const className = 'text-primary-600 hover:text-primary-800 text-sm';

function nameFromHeader(header, fallback) {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header || '')?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return fallback;
    }
  }
  return /filename="([^"]+)"/i.exec(header || '')?.[1] || fallback;
}

const StudentFileLink = ({ reference, label }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = /^drive:([A-Za-z0-9_-]+)$/.exec(reference)?.[1];
  if (!id) {
    return <a className={className} href={buildFileUrl(reference)} target="_blank" rel="noopener noreferrer">Ver {label}</a>;
  }

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const { data, headers } = await api.get('/google-drive/files/' + id, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = nameFromHeader(headers['content-disposition'], label);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      let message = 'No se pudo descargar el archivo de Google Drive.';
      try {
        const details = JSON.parse(await failure.response.data.text());
        message = details.error || message;
      } catch {
        // Keep a readable message when the response contains no JSON.
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button className={className} type="button" disabled={busy} onClick={download}>
        {busy ? 'Descargando…' : 'Descargar ' + label}
      </button>
      {error && <p className="student-upload-error" role="alert">{error}</p>}
    </div>
  );
};

export default StudentFileLink;
