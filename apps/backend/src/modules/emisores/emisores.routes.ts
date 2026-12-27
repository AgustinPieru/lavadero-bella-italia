import { Router, Response } from 'express';
import { body } from 'express-validator';
import { validationResult } from 'express-validator';
import { authenticate, AuthRequest } from '../../middleware/auth.middleware';
import * as service from './emisores.service';

const router = Router();
router.use(authenticate);

router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    res.json(await service.getEmisores());
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

router.put(
  '/:condicion',
  body('nombre').isString().trim().notEmpty().withMessage('Nombre requerido'),
  body('cuit').isString().notEmpty().withMessage('CUIL/CUIT requerido'),
  body('puntoVenta').optional({ nullable: true }).isInt({ min: 1 }).withMessage('Punto de venta inválido'),
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    const { condicion } = req.params;
    if (!errors.isEmpty() || (condicion !== 'MONOTRIBUTO' && condicion !== 'RESP_INSCRIPTO')) {
      res.status(422).json({ error: 'Datos inválidos', code: 'VALIDATION_ERROR', details: errors.array() });
      return;
    }
    try {
      res.json(await service.guardarEmisor(condicion, req.body));
    } catch (err: any) {
      res.status(err.status || 500).json({ error: err.message, code: err.code });
    }
  }
);

export default router;
