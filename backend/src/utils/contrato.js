const { readFile } = require('fs/promises');
const path = require('path');
const PizZip = require('pizzip');

const templatePath = path.join(__dirname, '../templates/contrato-diurno.docx');
const months = new Intl.DateTimeFormat('es-CL', { month: 'long', timeZone: 'UTC' });
const digits = new Intl.NumberFormat('es-CL');
const escaped = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

const units = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis',
  'veintisiete', 'veintiocho', 'veintinueve'];
const tens = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const hundreds = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos',
  'setecientos', 'ochocientos', 'novecientos'];

const asWords = (amount) => {
  if (amount < 30) return units[amount];
  if (amount < 100) {
    const unit = amount % 10;
    return tens[Math.floor(amount / 10)] + (unit ? ' y ' + units[unit] : '');
  }
  if (amount === 100) return 'cien';
  if (amount < 1000) {
    return [hundreds[Math.floor(amount / 100)], asWords(amount % 100)].filter(Boolean).join(' ');
  }
  if (amount < 1000000) {
    const thousands = Math.floor(amount / 1000);
    const prefix = thousands === 1 ? 'mil' : apocopate(asWords(thousands)) + ' mil';
    return [prefix, asWords(amount % 1000)].filter(Boolean).join(' ');
  }
  const millions = Math.floor(amount / 1000000);
  const prefix = millions === 1 ? 'un millón' : apocopate(asWords(millions)) + ' millones';
  return [prefix, asWords(amount % 1000000)].filter(Boolean).join(' ');
};

const apocopate = (words) => words.replace(/veintiuno$/, 'veintiún').replace(/\buno$/, 'un');

const createContract = async ({ nombre, rut, telefono, email, direccion, valor_curso, medio_pago, fecha }) => {
  const [year, , day] = fecha.split('-');
  const values = {
    DIA: String(Number(day)),
    MES: months.format(new Date(fecha + 'T00:00:00Z')),
    ANIO: year,
    NOMBRE: nombre,
    RUT: rut,
    TELEFONO: telefono,
    CORREO: email,
    DIRECCION: direccion,
    MONTO: digits.format(valor_curso),
    MONTO_LETRAS: asWords(valor_curso),
    MEDIO_PAGO: medio_pago,
  };
  const zip = new PizZip(await readFile(templatePath));
  const document = zip.file('word/document.xml').asText();
  const rendered = document.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!values[key]) throw new Error('Campo de plantilla no reconocido: ' + key);
    return values[key].replace(/[&<>"']/g, (character) => escaped[character]);
  });
  zip.file('word/document.xml', rendered);
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
};

module.exports = { createContract };
