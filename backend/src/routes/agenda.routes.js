const router = require('express').Router();
const { list, options, create, update, remove } = require('../controllers/agenda.controller');

router.get('/', list);
router.get('/opciones', options);
router.post('/', create);
router.put('/:id', update);
router.delete('/:id', remove);

module.exports = router;
