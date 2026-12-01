const { getMoodleEnrollment, enrollStudent } = require('../services/moodleEnrollment');

const getEnrollment = async (req, res) => {
  try {
    const status = await getMoodleEnrollment(req.params.id);
    if (!status) return res.status(404).json({ error: 'Alumno no encontrado.' });
    return res.json(status);
  } catch {
    return res.status(500).json({ error: 'No se pudo consultar la matrícula en Moodle.' });
  }
};

const enroll = async (req, res) => {
  try {
    const status = await enrollStudent(req.params.id);
    if (!status) return res.status(404).json({ error: 'Alumno no encontrado.' });
    return res.json(status);
  } catch {
    return res.status(500).json({ error: 'No se pudo completar la matrícula. Vuelve a intentar desde la ficha.' });
  }
};

module.exports = { getEnrollment, enroll };
