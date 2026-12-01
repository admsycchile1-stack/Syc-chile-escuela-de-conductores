const router = require('express').Router();
const { getAll, getStartYears, getById, create, update, remove, uploadDocumentoAlumno, deleteDocumentoAlumno } = require('../controllers/alumnos.controller');
const { uploadParticipanteFile } = require('../middleware/upload.middleware');
const { download: downloadContract } = require('../controllers/contratos.controller');
const { getEnrollment, enroll } = require('../controllers/moodle.controller');

router.get('/', getAll);
router.get('/anios-inicio', getStartYears);
router.get('/:id', getById);
router.post('/', create);
router.put('/:id', update);
router.delete('/:id', remove);
router.get('/:id/moodle', getEnrollment);
router.post('/:id/moodle', enroll);
router.post('/:id/contrato', downloadContract);
router.post('/:id/documentos', uploadParticipanteFile.single('archivo'), uploadDocumentoAlumno);
router.delete('/:id/documentos/:tipoDocumento', deleteDocumentoAlumno);

module.exports = router;
