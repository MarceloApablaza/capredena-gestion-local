/**
 * @file routes/alertaRoutes.js
 * @description Rutas REST para alertas manuales de Produccion/Clinico y
 * alarmas programadas por hora oficial de Chile (exclusivo Clinico).
 */

const express = require('express');
const alertaController = require('../controllers/alertaController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Emision de alerta manual con letrero rojo y sonido (PRODUCCION y CLINICO)
router.post(
  '/manual',
  verifyToken,
  requireRole('PRODUCCION', 'CLINICO'),
  alertaController.emitirAlertaManual
);

// Consulta de alarmas programadas en hora Chile (ambos perfiles)
router.get(
  '/alarmas',
  verifyToken,
  requireRole('CLINICO', 'PRODUCCION'),
  alertaController.listarAlarmas
);

// Gestion completa de alarmas programadas (Exclusivo CLINICO)
router.post(
  '/alarmas',
  verifyToken,
  requireRole('CLINICO'),
  alertaController.crearAlarma
);

router.put(
  '/alarmas/:id',
  verifyToken,
  requireRole('CLINICO'),
  alertaController.actualizarAlarma
);

router.patch(
  '/alarmas/:id/estado',
  verifyToken,
  requireRole('CLINICO'),
  alertaController.cambiarEstadoAlarma
);

router.post(
  '/alarmas/:id/probar',
  verifyToken,
  requireRole('CLINICO'),
  alertaController.probarAlarma
);

router.delete(
  '/alarmas/:id',
  verifyToken,
  requireRole('CLINICO'),
  alertaController.eliminarAlarma
);

module.exports = router;
