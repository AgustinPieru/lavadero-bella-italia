import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { getReporte, getReportePdf, getPlanillaMensual, getPlanillaMensualXlsx, getEgresosMensualXlsx, getManoDeObraXlsx, getControlDiarioXlsx } from './reportes.controller';

const router = Router();

router.use(authenticate);

router.get('/', getReporte);
router.get('/pdf', getReportePdf);
router.get('/planilla-mensual', getPlanillaMensual);
router.get('/planilla-mensual.xlsx', getPlanillaMensualXlsx);
router.get('/egresos-mensual.xlsx', getEgresosMensualXlsx);
router.get('/mano-de-obra.xlsx', getManoDeObraXlsx);
router.get('/control-diario.xlsx', getControlDiarioXlsx);

export default router;
