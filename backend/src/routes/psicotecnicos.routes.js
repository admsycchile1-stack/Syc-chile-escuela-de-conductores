const router = require('express').Router();
const {
  list, options, create, update, remove, listBlocks, createBlocks, removeBlock, getBreak, updateBreak,
  exportSchedule, monthlyReport, markRealization,
} = require('../controllers/psicotecnicos.controller');

router.get('/', list);
router.get('/opciones', options);
router.get('/exportacion', exportSchedule);
router.get('/reporte-mensual', monthlyReport);
router.get('/colacion', getBreak);
router.put('/colacion', updateBreak);
router.get('/bloqueos', listBlocks);
router.post('/bloqueos', createBlocks);
router.delete('/bloqueos/:id', removeBlock);
router.post('/', create);
router.put('/:id/realizacion', markRealization);
router.put('/:id', update);
router.delete('/:id', remove);

module.exports = router;
