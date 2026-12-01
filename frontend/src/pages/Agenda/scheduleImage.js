import { addDays, dateRangeLabel, mondayOf } from './calendar';

const dayFormat = new Intl.DateTimeFormat('es-CL', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
});
const ink = '#102c2c';
const lime = '#dbe878';
const paper = '#fffef9';
const line = '#dde5da';
const muted = '#53645a';
const margin = 34;
const gap = 18;
const cardWidth = 530;
const cardHeader = 58;
const dayHeader = 36;
const classHeight = 32;
const headerHeight = 160;

const groupSessions = (sessions) => {
  const weeks = new Map();
  for (const session of sessions) {
    const monday = mondayOf(session.fecha);
    if (!weeks.has(monday)) weeks.set(monday, new Map());
    const days = weeks.get(monday);
    if (!days.has(session.fecha)) days.set(session.fecha, []);
    days.get(session.fecha).push(session);
  }
  return [...weeks].map(([monday, days]) => ({
    monday, days,
    height: cardHeader + 10 + [...days.values()].reduce((height, entries) =>
      height + dayHeader + entries.length * classHeight, 0),
  }));
};

export const scheduleImage = async ({ instructor, clases }, { start, end }) => {
  const weeks = groupSessions(clases);
  if (!weeks.length) throw new Error('El instructor no tiene clases agendadas en este período.');
  const columns = Math.min(weeks.length, clases.length > 360 ? 4 : weeks.length > 4 ? 3 : 2);
  const rows = [];
  for (let index = 0; index < weeks.length; index += columns) rows.push(weeks.slice(index, index + columns));
  const height = headerHeight + margin + rows.reduce((total, row) => total + gap + Math.max(...row.map((week) => week.height)), 0);
  const width = 2 * margin + columns * cardWidth + (columns - 1) * gap;
  const scale = Math.min(1.5, 8000 / height, Math.sqrt(12000000 / (width * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no pudo generar la imagen.');
  ctx.scale(scale, scale);

  const rect = (x, y, rectWidth, rectHeight, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, rectWidth, rectHeight);
  };
  const text = (value, x, y, maxWidth, font, color = ink) => {
    ctx.font = font + ' Arial, sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, maxWidth);
  };

  rect(0, 0, width, height, '#eef3eb');
  rect(0, 0, width, headerHeight, ink);
  rect(0, headerHeight - 5, width, 5, lime);
  text('SYC Chile', margin, 38, width - 2 * margin, 'bold 17px', lime);
  text('Horario de prácticas', margin, 80, width - 2 * margin, 'bold 33px', paper);
  text(instructor, margin, 111, width - 2 * margin, 'bold 21px', paper);
  text(dateRangeLabel(start, end), margin, 136, width - 2 * margin, '16px', '#dfe9dc');

  let y = headerHeight + gap;
  for (const row of rows) {
    for (const [column, { monday, days, height: weekHeight }] of row.entries()) {
      const x = margin + column * (cardWidth + gap);
      const saturday = addDays(monday, 5);
      rect(x, y, cardWidth, weekHeight, paper);
      rect(x, y, cardWidth, cardHeader - 8, '#e0eadf');
      text(dateRangeLabel(start > monday ? start : monday, end < saturday ? end : saturday),
        x + 15, y + 31, cardWidth - 30, 'bold 19px');
      let cursor = y + cardHeader;
      for (const [date, entries] of days) {
        const day = dayFormat.format(new Date(date + 'T00:00:00Z'));
        text(day[0].toUpperCase() + day.slice(1), x + 15, cursor + 22, cardWidth - 30, 'bold 15px', muted);
        cursor += dayHeader;
        for (const entry of entries) {
          rect(x + 15, cursor, cardWidth - 30, 1, line);
          text(entry.inicio.slice(0, 5) + '–' + entry.termino.slice(0, 5), x + 15, cursor + 21, 106, 'bold 15px');
          text(entry.alumno, x + 131, cursor + 21, cardWidth - 146, '16px');
          cursor += classHeight;
        }
      }
    }
    y += Math.max(...row.map((week) => week.height)) + gap;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('El navegador no pudo guardar la imagen.'));
    }, 'image/png');
  });
};
