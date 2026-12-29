const router = require('express').Router();
const {
  list, options, create, update, remove, listBlocks, createBlocks, removeBlock, exportSchedule, getBreak, updateBreak,
  monthlyReport, monthlyBlocksBreakdown, markRealization,
} = require('../controllers/agenda.controller');

router.get('/', list);
router.get('/opciones', options);
router.get('/exportacion', exportSchedule);
router.get('/reporte-mensual', monthlyReport);
router.get('/bloques-mensuales', monthlyBlocksBreakdown);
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
