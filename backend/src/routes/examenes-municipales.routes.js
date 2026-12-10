const router = require('express').Router();
const { list, create, update, remove } = require('../controllers/examenes-municipales.controller');

router.get('/', list);
router.post('/', create);
router.put('/:alumnoId', update);
router.delete('/:alumnoId', remove);

module.exports = router;
