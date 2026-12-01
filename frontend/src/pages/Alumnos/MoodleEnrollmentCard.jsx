import React, { useEffect, useState } from 'react';
import { HiOutlineAcademicCap, HiOutlineExternalLink } from 'react-icons/hi';
import api from '../../api/axios';

const MoodleEnrollmentCard = ({ id, rut }) => {
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const endpoint = '/alumnos/' + id + '/moodle';

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal })
      .then(({ data }) => setStatus(data))
      .catch(() => {
        if (!controller.signal.aborted) setError('No se pudo consultar la matrícula en Moodle.');
      });
    return () => controller.abort();
  }, [endpoint, rut]);

  const enroll = async () => {
    setSaving(true);
    setError('');
    try {
      const { data } = await api.post(endpoint);
      setStatus(data);
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo completar la matrícula en Moodle.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="glass-card p-6 lg:col-span-2 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-dark-50 flex items-center gap-2">
          <HiOutlineAcademicCap className="text-primary-400" aria-hidden="true" /> Matrícula en Moodle
        </h2>
        {!status && !error && <p className="text-dark-400 text-sm mt-1" role="status">Consultando matrícula…</p>}
        {status && (
          <p className={status.enrolled ? 'text-emerald-800 text-sm mt-1' : 'text-dark-400 text-sm mt-1'} role="status">
            {status.enrolled ? 'Matriculado en el curso 131' : status.configured ? 'Matrícula pendiente' : 'Falta configurar Moodle en el servidor.'}
            {status.configured && status.username && <> · Usuario <span className="font-mono">{status.username}</span></>}
          </p>
        )}
        {(error || status?.error) && <p className="student-upload-error" role="alert">{error || status.error}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {status?.courseUrl && (
          <a href={status.courseUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary inline-flex items-center gap-2">
            Abrir curso <HiOutlineExternalLink aria-hidden="true" />
          </a>
        )}
        {status?.configured && !status.enrolled && (
          <button type="button" className="btn-primary" onClick={enroll} disabled={saving}>
            {saving ? 'Matriculando…' : status.error ? 'Reintentar matrícula' : 'Matricular en Moodle'}
          </button>
        )}
      </div>
    </section>
  );
};

export default MoodleEnrollmentCard;
