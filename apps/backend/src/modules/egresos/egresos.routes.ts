import { Router, Response } from 'express';
import { body } from 'express-validator';
import { validationResult } from 'express-validator';
import { authenticate, AuthRequest } from '../../middleware/auth.middleware';
import * as service from './egresos.service';

const router = Router();
router.use(authenticate);

function fail(res: Response, err: any) {
  res.status(err.status || 500).json({ error: err.message, code: err.code });
}

function validar(req: AuthRequest, res: Response): boolean {
  const errors = validationResult(req);
  if (errors.isEmpty()) return true;
  res.status(422).json({ error: 'Datos inválidos', code: 'VALIDATION_ERROR', details: errors.array() });
  return false;
}

const egresoValidators = [
  body('fecha').trim().notEmpty().withMessage('Fecha requerida'),
  body('proveedor').trim().notEmpty().withMessage('Proveedor requerido'),
  body('origen').isIn(['LIBRO_IVA', 'CAJA', 'CAJA_EST']).withMessage('Origen inválido'),
  body('imputacionId').isInt({ min: 1 }).withMessage('Imputación requerida'),
  body('monto').isFloat({ min: 0.01 }).withMessage('Monto inválido'),
  body('medioPago').isIn(['CUENTA', 'EFECTIVO']).withMessage('Medio de pago inválido'),
];

// Imputaciones primero: '/imputaciones' no debe caer en '/:id'.
router.get('/imputaciones', async (req: AuthRequest, res: Response) => {
  try {
    res.json(await service.getImputaciones(req.query.incluirInactivas === 'true'));
  } catch (err) {
    fail(res, err);
  }
});

router.post('/imputaciones', body('nombre').trim().notEmpty().withMessage('Nombre requerido'), async (req: AuthRequest, res: Response) => {
  if (!validar(req, res)) return;
  try {
    res.status(201).json(await service.createImputacion(req.body.nombre));
  } catch (err) {
    fail(res, err);
  }
});

router.patch(
  '/imputaciones/:id',
  body('nombre').optional().trim().notEmpty().withMessage('Nombre inválido'),
  body('activo').optional().isBoolean().withMessage('Activo inválido'),
  async (req: AuthRequest, res: Response) => {
    if (!validar(req, res)) return;
    try {
      res.json(await service.updateImputacion(parseInt(req.params.id), req.body));
    } catch (err) {
      fail(res, err);
    }
  }
);

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    res.json(await service.getEgresosDelMes(req.query.mes as string));
  } catch (err) {
    fail(res, err);
  }
});

router.post('/', egresoValidators, async (req: AuthRequest, res: Response) => {
  if (!validar(req, res)) return;
  try {
    res.status(201).json(await service.createEgreso(req.body));
  } catch (err) {
    fail(res, err);
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await service.deleteEgreso(parseInt(req.params.id));
    res.status(204).send();
  } catch (err) {
    fail(res, err);
  }
});

export default router;
