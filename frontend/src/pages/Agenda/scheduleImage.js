import { blockLabel, dateRangeLabel, mondayOf, sessionDurationLabel, weekday, weekDays } from './calendar';
import { instructorPalette } from './instructorPalette';

const width = 1256;
const margin = 22;
const sectionGap = 17;
const titleHeight = 72;
const weekHeader = 65;
const weekdayHeight = 40;
const lunchHeight = 34;
const cardHeight = 91;
const cardGap = 7;
const boardWidth = width - 2 * margin;
const dayWidth = boardWidth / 6;
const paper = '#fffef9';
const ink = '#182e2c';
const muted = '#53645a';
const rule = '#d8dfd3';

const laneHeight = (days, period) => Math.max(44, ...days.map((day) =>
  day[period].length * (cardHeight + cardGap) + cardGap));

const organizeWeeks = ({ clases, colaciones, colacion_habitual }) => {
  const groups = new Map();
  for (const session of clases) {
    const monday = mondayOf(session.fecha);
    if (!groups.has(monday)) groups.set(monday, []);
    groups.get(monday).push(session);
  }
  return [...groups].map(([monday, sessions]) => {
    const lunch = colaciones[monday] || colacion_habitual;
    const days = weekDays(monday).map((date) => ({ date, before: [], after: [] }));
    const dayByDate = new Map(days.map((day) => [day.date, day]));
    for (const session of sessions) {
      const day = dayByDate.get(session.fecha);
      day[session.inicio < lunch.termino ? 'before' : 'after'].push(session);
    }
    return {
      days, lunch, sessions,
      beforeHeight: laneHeight(days, 'before'),
      afterHeight: laneHeight(days, 'after'),
    };
  });
};

const wrapName = (ctx, name, maxWidth) => {
  if (ctx.measureText(name).width <= maxWidth) return [name];
  const words = name.split(/\s+/);
  let split = 1;
  while (split < words.length - 1 && ctx.measureText(words.slice(0, split + 1).join(' ')).width <= maxWidth) {
    split += 1;
  }
  return words.length === 1 ? [name] : [words.slice(0, split).join(' '), words.slice(split).join(' ')];
};

export const scheduleImage = async (data, { start, end }, paletteId, title = 'Horario de prácticas', sessionLabel = 'clase') => {
  const weeks = organizeWeeks(data);
  if (!weeks.length) throw new Error('No hay horarios agendados en este período.');
  const palette = instructorPalette(paletteId);
  const fixedWeekHeight = weekHeader + weekdayHeight + lunchHeight;
  const height = titleHeight + 2 * margin + weeks.reduce((total, week) =>
    total + sectionGap + fixedWeekHeight + week.beforeHeight + week.afterHeight, 0);
  const scale = Math.min(1.5, 8000 / height, Math.sqrt(12000000 / (width * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no pudo generar la imagen.');
  ctx.scale(scale, scale);

  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  const text = (value, x, y, maxWidth, font, color = ink, align = 'left') => {
    ctx.font = font + ' Arial, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, maxWidth);
  };

  const paintLane = (days, period, top, laneSize) => {
    for (const [index, day] of days.entries()) {
      const x = margin + index * dayWidth;
      if (day.date < start || day.date > end) rect(x, top, dayWidth, laneSize, '#f5f6f0');
      if (index) rect(x, top, 1, laneSize, rule);
      for (const [slot, session] of day[period].entries()) {
        const y = top + cardGap + slot * (cardHeight + cardGap);
        const cardWidth = dayWidth - 2 * cardGap;
        const textWidth = cardWidth - 21;
        const xText = x + cardGap + 12;
        rect(x + cardGap, y, cardWidth, cardHeight, palette.soft);
        rect(x + cardGap, y, 4, cardHeight, palette.stripe);
        text(session.inicio.slice(0, 5) + '–' + session.termino.slice(0, 5), xText, y + 23, textWidth, 'bold 20px');
        ctx.font = 'bold 15px Arial, sans-serif';
        const lines = wrapName(ctx, session.alumno, textWidth);
        lines.forEach((line, index) => text(line, xText, y + 44 + index * 16, textWidth, 'bold 15px'));
        text(sessionDurationLabel(session), xText, y + 80, textWidth, 'bold 17px', palette.strong);
      }
    }
  };

  rect(0, 0, width, height, '#eef2eb');
  rect(0, 0, width, titleHeight, palette.strong);
  text(title, margin, 44, width / 2 - margin, 'bold 30px', paper);
  text(data.instructor, width - margin, 44, width / 2 - margin, 'bold 24px', paper, 'right');

  let y = titleHeight + margin;
  for (const { days, lunch, sessions, beforeHeight, afterHeight } of weeks) {
    const total = fixedWeekHeight + beforeHeight + afterHeight;
    const weekStart = start > days[0].date ? start : days[0].date;
    const weekEnd = end < days[5].date ? end : days[5].date;
    rect(margin - 1, y - 1, boardWidth + 2, total + 2, rule);
    rect(margin, y, boardWidth, total, paper);
    text(dateRangeLabel(weekStart, weekEnd), margin + 13, y + 31, boardWidth - 26, 'bold 26px');
    const blocks = sessions.reduce((sum, entry) => sum + entry.bloques, 0);
    text(sessions.length + ' ' + sessionLabel + (sessions.length === 1 ? '' : 's') + ' · ' + blockLabel(blocks),
      margin + 13, y + 52, boardWidth - 26, '15px', muted);

    const weekdayY = y + weekHeader;
    for (const [index, { date }] of days.entries()) {
      const x = margin + index * dayWidth;
      const inRange = date >= start && date <= end;
      rect(x, weekdayY, dayWidth, weekdayHeight, inRange ? palette.strong : '#dde4dc');
      if (index && inRange) rect(x, weekdayY, 1, weekdayHeight, '#ffffff48');
      const name = weekday(date);
      text(name[0].toUpperCase() + name.slice(1) + ' ' + Number(date.slice(-2)),
        x + dayWidth / 2, weekdayY + 26, dayWidth - 10, 'bold 17px', inRange ? paper : muted, 'center');
    }

    const beforeY = weekdayY + weekdayHeight;
    const lunchY = beforeY + beforeHeight;
    paintLane(days, 'before', beforeY, beforeHeight);
    rect(margin, lunchY, boardWidth, lunchHeight, palette.soft);
    text('Colación ' + lunch.inicio.slice(0, 5) + '–' + lunch.termino.slice(0, 5),
      width / 2, lunchY + 22, boardWidth - 26, 'bold 15px', palette.strong, 'center');
    paintLane(days, 'after', lunchY + lunchHeight, afterHeight);
    y += total + sectionGap;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('El navegador no pudo guardar la imagen.'));
    }, 'image/png');
  });
};
