import React from 'react';
import { HiOutlineDownload, HiOutlineExternalLink } from 'react-icons/hi';

const manualUrl = process.env.PUBLIC_URL + '/manual-syc-chile.pdf';

const Manual = () => (
  <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="page-title">Manual</h1>
        <p className="mt-2 text-dark-400">
          Guía paso a paso para usar la agenda, registrar alumnos y subir documentos.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a href={manualUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary inline-flex items-center gap-2">
          <HiOutlineExternalLink aria-hidden="true" /> Abrir PDF
        </a>
        <a href={manualUrl} download className="btn-primary inline-flex items-center gap-2">
          <HiOutlineDownload aria-hidden="true" /> Descargar PDF
        </a>
      </div>
    </header>
    <iframe
      src={manualUrl}
      title="Manual visual de Agenda, Alumnos y Documentos"
      className="hidden h-[74vh] min-h-[26rem] w-full rounded-xl border border-dark-700 bg-dark-800 md:block"
    />
  </div>
);

export default Manual;
