const router = require('express').Router();
const { getAll, create, downloadReceipt, remove } = require('../controllers/ingresos.controller');
const { uploadIngreso } = require('../middleware/upload.middleware');

const uploadReceipt = uploadIngreso.single('comprobante');

router.get('/', getAll);
router.get('/:id/comprobante', downloadReceipt);
router.post('/', (req, res, next) => {
  uploadReceipt(req, res, (error) => {
    if (error?.status === 400) return res.status(400).json({ error: error.message });
    return next(error);
  });
}, create);
router.delete('/:id', remove);

module.exports = router;
