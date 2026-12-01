import React from 'react';

const logoAlt = 'SYC Chile, Escuela de Conductores';
const logoPath = process.env.PUBLIC_URL;

const Brand = ({ round = false }) => (
  <div className="syc-brand">
    {!round && <img className="syc-brand-wide" src={logoPath + '/syc-logo-horizontal.webp'} alt={logoAlt} />}
    <img className={round ? 'syc-brand-round' : 'syc-brand-round syc-brand-compact'}
      src={logoPath + '/syc-logo-redondo.webp'} alt={logoAlt} />
  </div>
);

export default Brand;
