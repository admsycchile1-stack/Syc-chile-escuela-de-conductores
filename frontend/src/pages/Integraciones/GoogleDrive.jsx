import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HiOutlineCloud, HiOutlineExternalLink } from 'react-icons/hi';
import api from '../../api/axios';
import { buildFolderPicker } from './drivePicker';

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
  const [message, setMessage] = useState('');
  const picker = useRef(null);
  const pickerRequest = useRef(null);

  useEffect(() => () => {
    pickerRequest.current?.abort();
    picker.current?.dispose();
  }, []);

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

  const selectFolder = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    const controller = new AbortController();
    pickerRequest.current = controller;
    try {
      const { data } = await api.post('/google-drive/picker', undefined, { signal: controller.signal });
      const dialog = await buildFolderPicker(data, async (folderId) => {
        picker.current?.dispose();
        picker.current = null;
        if (controller.signal.aborted) return;
        try {
          if (folderId) {
            const { data: destination } = await api.put('/google-drive/destination', { folderId }, { signal: controller.signal });
            setConnection((current) => ({ ...current, ...destination }));
            setMessage('La carpeta 0. ALUMNOS quedó vinculada.');
          }
        } catch (failure) {
          if (!controller.signal.aborted) setError(failure.response?.data?.error || 'No se pudo guardar la carpeta.');
        } finally {
          if (!controller.signal.aborted) setBusy(false);
        }
      });
      if (controller.signal.aborted) {
        dialog.dispose();
        return;
      }
      picker.current = dialog;
      dialog.setVisible(true);
    } catch (failure) {
      if (controller.signal.aborted) return;
      setError(failure.response?.data?.error || 'No se pudo abrir el selector de Google Drive.');
      setBusy(false);
    }
  };

  const verifyAccess = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await api.get('/google-drive/status/check');
      setConnection((current) => ({ ...current, ...data }));
      setMessage('La autorización está vigente y Drive permite guardar archivos en 0. ALUMNOS.');
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo comprobar el acceso a la carpeta.');
    } finally {
      setBusy(false);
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
        {message && <p role="status" className="text-emerald-800 text-sm">{message}</p>}
        {!connection && !error && <p role="status" className="text-sm">Consultando conexión…</p>}
        {connection && (
          <>
            <p className="text-sm text-dark-400">
              {connection.connected ? (connection.destinationReady ? 'Autorización guardada y carpeta vinculada.' : 'Autorización guardada. Falta vincular la carpeta de alumnos.')
                : connection.configured ? 'Autoriza con la cuenta de Google de la escuela.'
                  : 'Agrega las credenciales de Google Drive en Dokploy y vuelve a desplegar la aplicación.'}
            </p>
            {connection.connected && (
              <div className="space-y-1">
                <h3 className="font-medium">Carpeta de alumnos</h3>
                <p className="text-sm text-dark-400">Mi unidad → ESCUELA DE CONDUCTORES SYC CHILE → 0. ALUMNOS</p>
                <p className="text-sm text-dark-400">{connection.destinationReady
                  ? 'Al sincronizar un alumno se copian sus documentos existentes y se activa la subida directa a Drive.'
                  : 'Selecciona 0. ALUMNOS para habilitar la sincronización. Las subcarpetas heredan el acceso de esa carpeta.'}</p>
                {!connection.pickerConfigured && !connection.destinationReady && connection.canConnect && (
                  <p className="text-sm text-dark-400">
                    Para abrir el selector, configura GOOGLE_DRIVE_PICKER_API_KEY y GOOGLE_DRIVE_PROJECT_NUMBER en Dokploy.
                  </p>
                )}
              </div>
            )}
            {connection.configured && !connection.canConnect && (
              <p className="text-sm text-dark-400">La autorización de la cuenta la gestiona el administrador.</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {connection.canConnect && connection.configured && (
                <button type="button" className="btn-primary" onClick={connect} disabled={busy}>
                  {connection.connected ? 'Volver a autorizar' : 'Conectar Google Drive'}
                </button>
              )}
              {connection.connected && connection.canConnect && connection.pickerConfigured && (
                <button type="button" className={connection.destinationReady ? 'btn-secondary' : 'btn-primary'}
                  onClick={selectFolder} disabled={busy}>
                  {connection.destinationReady ? 'Cambiar carpeta de alumnos' : 'Seleccionar carpeta de alumnos'}
                </button>
              )}
              {connection.connected && connection.canConnect && (
                <button type="button" className="btn-secondary" onClick={verifyAccess} disabled={busy}>Comprobar acceso</button>
              )}
              {connection.folderUrl && <DriveFolderLink url={connection.folderUrl} />}
              {connection.destinationReady && <Link to="/alumnos" className="btn-secondary">Ir a Alumnos</Link>}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default GoogleDrive;
