import { Router, Response } from 'express';
import { body, validationResult } from 'express-validator';
import { authenticate, AuthRequest } from '../../middleware/auth.middleware';
import * as service from './jornada.service';

const router = Router();
router.use(authenticate);

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const fecha = (req.query.fecha as string) || new Date().toISOString().slice(0, 10);
    res.json(await service.getJornada(fecha));
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.put(
  '/',
  body('fecha').isString().notEmpty().withMessage('Fecha requerida'),
  body('operarios').isArray({ max: 40 }).withMessage('Operarios inválidos'),
  body('operarios.*.nombre').isString().trim().notEmpty().isLength({ max: 120 }).withMessage('Nombre inválido'),
  body('operarios.*.horaIngreso').optional({ values: 'falsy' }).matches(HORA).withMessage('Hora de ingreso inválida (HH:MM)'),
  body('operarios.*.horaSalida').optional({ values: 'falsy' }).matches(HORA).withMessage('Hora de salida inválida (HH:MM)'),
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(422).json({ error: 'Datos inválidos', code: 'VALIDATION_ERROR', details: errors.array() });
      return;
    }
    try {
      res.json(await service.guardarJornada(req.body.fecha, req.body.operarios));
    } catch (err: any) {
      res.status(err.status || 500).json({ error: err.message, code: err.code });
    }
  }
);

export default router;
