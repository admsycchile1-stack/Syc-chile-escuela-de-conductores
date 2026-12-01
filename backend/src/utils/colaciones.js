const { Op } = require('sequelize');
const { ColacionInstructor } = require('../models');

const defaultBreak = { inicio: '13:30:00', termino: '14:00:00' };
const chileanDateFormat = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
});

const todayInChile = () => {
  const parts = Object.fromEntries(chileanDateFormat.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
};

const mondayForDate = (value) => {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
};

const validTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

const sameBreak = (a, b) => a.inicio === b.inicio && a.termino === b.termino;

const overlappingTime = ({ inicio, termino }) => ({
  inicio: { [Op.lt]: termino },
  termino: { [Op.gt]: inicio },
});

const breakTimes = ({ inicio, termino }) => ({ inicio, termino });

const instructorBreak = async (instructorId, week, transaction) => {
  const record = await ColacionInstructor.findOne({
    where: { instructor_id: instructorId, desde_semana: { [Op.lte]: week } },
    order: [['desde_semana', 'DESC']],
    transaction,
  });
  return breakTimes(record || defaultBreak);
};

const instructorBreaks = async (instructorId, weeks, transaction) => {
  if (!weeks.length) return new Map();
  const latest = weeks.reduce((last, week) => week > last ? week : last);
  const records = await ColacionInstructor.findAll({
    where: { instructor_id: instructorId, desde_semana: { [Op.lte]: latest } },
    order: [['desde_semana', 'DESC']],
    transaction,
  });
  return new Map(weeks.map((week) => [week, breakTimes(records.find((record) => record.desde_semana <= week) || defaultBreak)]));
};

module.exports = {
  defaultBreak, todayInChile, mondayForDate, validTime, sameBreak, overlappingTime, breakTimes, instructorBreak, instructorBreaks,
};
