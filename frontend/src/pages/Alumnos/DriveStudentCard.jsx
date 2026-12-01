import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiOutlineCloud } from 'react-icons/hi';
import api from '../../api/axios';
import { DriveFolderLink } from '../Integraciones/GoogleDrive';

const DriveStudentCard = ({ id, revision, onSynced }) => {
  const [connection, setConnection] = useState(null);
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.get('/google-drive/status', { signal: controller.signal })
      .then(({ data }) => setConnection(data))
      .catch(() => {
        if (!controller.signal.aborted) setError('No se pudo consultar Google Drive.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!connection?.connected) return undefined;
    const controller = new AbortController();
    let timer;
    const check = async () => {
      try {
        const { data } = await api.get('/google-drive/students/' + id, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setStudent(data);
        if (data.busy) timer = window.setTimeout(check, 2000);
      } catch {
        if (!controller.signal.aborted) setError('No se pudo consultar la copia en Drive.');
      }
    };
    check();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [connection?.connected, id, revision]);

  const sync = async () => {
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const { data } = await api.post('/google-drive/students/' + id + '/sync');
      setStudent({ ...data, busy: false });
      setMessage('Sincronización completa. Los nuevos adjuntos se guardarán directamente en Drive.');
      onSynced();
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo completar la copia en Drive.');
      try {
        const { data } = await api.get('/google-drive/students/' + id);
        setStudent(data);
      } catch {
        // Keep the original error in view if status is unavailable.
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-dark-700/30 p-4 mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="font-medium flex items-center gap-2"><HiOutlineCloud aria-hidden="true" /> Google Drive</h3>
        {!error && !student?.syncError && (
          <p className="text-sm text-dark-400 mt-1" role="status">
            {loading ? 'Consultando conexión…' : saving || student?.busy ? 'Copiando documentos…'
              : message || (student?.direct ? 'Almacenamiento directo en Drive activo.'
                : connection?.destinationReady ? 'Copia los archivos existentes y activa el almacenamiento directo en Drive.'
                  : 'Configura la carpeta 0. ALUMNOS en Google Drive para empezar.')}
          </p>
        )}
        {(error || student?.syncError) && <p className="student-upload-error mt-1" role="alert">{error || student.syncError}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {student?.folderUrl && <DriveFolderLink url={student.folderUrl} />}
        {connection?.destinationReady && (
          <button type="button" className="btn-primary" disabled={saving || student?.busy} onClick={sync}>
            Sincronizar con Drive
          </button>
        )}
        {!loading && !connection?.destinationReady && (
          <Link to="/integraciones/google-drive" className="btn-secondary">Configurar Google Drive</Link>
        )}
      </div>
    </div>
  );
};

export default DriveStudentCard;
