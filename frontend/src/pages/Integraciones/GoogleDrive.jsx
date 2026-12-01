import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HiOutlineCloud, HiOutlineExternalLink } from 'react-icons/hi';
import api from '../../api/axios';

const results = {
  conectado: 'La cuenta de Google Drive de la escuela quedó conectada.',
  sesion: 'La autorización venció o ya fue utilizada. Inicia la conexión de nuevo.',
  cancelado: 'La autorización de Google fue cancelada.',
  permisos: 'Google no concedió el acceso necesario. Vuelve a autorizar la aplicación.',
  carpeta: 'La cuenta elegida no tiene acceso a la carpeta existente. Ingresa con la cuenta original de la escuela.',
  error: 'No se pudo conectar con Google Drive. Revisa la configuración y vuelve a intentar.',
};

export const DriveFolderLink = ({ url }) => (
  <a href={url} target="_blank" rel="noopener noreferrer" className="btn-secondary inline-flex items-center gap-2">
    Abrir carpeta en Drive <HiOutlineExternalLink aria-hidden="true" />
  </a>
);

const GoogleDrive = () => {
  const [query] = useSearchParams();
  const result = query.get('drive');
  const [connection, setConnection] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/google-drive/status', { signal: controller.signal })
      .then(({ data }) => setConnection(data))
      .catch(() => {
        if (!controller.signal.aborted) setError('No se pudo consultar la conexión con Google Drive.');
      });
    return () => controller.abort();
  }, []);

  const connect = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/google-drive/authorize', undefined, { withCredentials: true });
      window.location.assign(data.url);
    } catch (failure) {
      setBusy(false);
      setError(failure.response?.data?.error || 'No se pudo iniciar la conexión.');
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">Google Drive</h1>
        <p className="text-dark-400 mt-1">Carpetas privadas para los documentos de cada alumno.</p>
      </header>
      <section className="glass-card p-6 max-w-3xl space-y-4" aria-labelledby="drive-connection-title">
        <h2 id="drive-connection-title" className="text-lg font-semibold flex items-center gap-2">
          <HiOutlineCloud aria-hidden="true" /> Conexión de la escuela
        </h2>
        {Object.hasOwn(results, result) && (
          <p role={result === 'conectado' ? 'status' : 'alert'}
            className={result === 'conectado' ? 'text-emerald-800 text-sm' : 'student-upload-error'}>
            {results[result]}
          </p>
        )}
        {error && <p role="alert" className="student-upload-error">{error}</p>}
        {!connection && !error && <p role="status" className="text-sm">Consultando conexión…</p>}
        {connection && (
          <>
            <p className="text-sm text-dark-400">
              {connection.connected ? 'Conectado. Para probar, abre la ficha de un alumno y selecciona Sincronizar con Drive.'
                : connection.configured ? 'Autoriza con la cuenta de Google de la escuela.'
                  : 'Agrega las credenciales de Google Drive en Dokploy y vuelve a desplegar la aplicación.'}
            </p>
            <p className="text-sm text-dark-400">Durante la prueba, el sistema conserva los archivos de la VPS.</p>
            {connection.configured && !connection.canConnect && (
              <p className="text-sm text-dark-400">La autorización de la cuenta la gestiona el administrador.</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {connection.canConnect && connection.configured && (
                <button type="button" className="btn-primary" onClick={connect} disabled={busy}>
                  {busy ? 'Abriendo Google…' : connection.connected ? 'Volver a autorizar' : 'Conectar Google Drive'}
                </button>
              )}
              {connection.folderUrl && <DriveFolderLink url={connection.folderUrl} />}
              {connection.connected && <Link to="/alumnos" className="btn-secondary">Ir a Alumnos</Link>}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default GoogleDrive;
