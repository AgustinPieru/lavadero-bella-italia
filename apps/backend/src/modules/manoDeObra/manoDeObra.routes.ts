import { Router, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { authenticate, AuthRequest } from '../../middleware/auth.middleware';
import * as service from './manoDeObra.service';

const router = Router();
router.use(authenticate);

function fail(res: Response, err: any) {
  res.status(err.status || 500).json({ error: err.message, code: err.code });
}

const validators = [
  body('periodo').matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Período inválido (YYYY-MM)'),
  body('dotacion').trim().notEmpty().withMessage('Dotación requerida'),
  body('sueldoNeto').isFloat({ min: 0 }).withMessage('Sueldo neto inválido'),
  body('cargasSociales').isFloat({ min: 0 }).withMessage('Cargas sociales inválidas'),
  body('adicionales').optional().isFloat({ min: 0 }).withMessage('Adicionales inválidos'),
  body('fechaPago').trim().notEmpty().withMessage('Fecha de pago requerida'),
  body('medioPago').isIn(['CUENTA', 'EFECTIVO']).withMessage('Medio de pago inválido'),
];

function validar(req: AuthRequest, res: Response): boolean {
  const errors = validationResult(req);
  if (errors.isEmpty()) return true;
  res.status(422).json({ error: 'Datos inválidos', code: 'VALIDATION_ERROR', details: errors.array() });
  return false;
}

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { desde, hasta } = req.query as Record<string, string>;
    res.json(await service.getManoDeObra(desde, hasta));
  } catch (err) {
    fail(res, err);
  }
});

router.post('/', validators, async (req: AuthRequest, res: Response) => {
  if (!validar(req, res)) return;
  try {
    res.status(201).json(await service.createManoDeObra(req.body));
  } catch (err) {
    fail(res, err);
  }
});

router.put('/:id', validators, async (req: AuthRequest, res: Response) => {
  if (!validar(req, res)) return;
  try {
    res.json(await service.updateManoDeObra(parseInt(req.params.id), req.body));
  } catch (err) {
    fail(res, err);
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await service.deleteManoDeObra(parseInt(req.params.id));
    res.status(204).send();
  } catch (err) {
    fail(res, err);
  }
});

export default router;
