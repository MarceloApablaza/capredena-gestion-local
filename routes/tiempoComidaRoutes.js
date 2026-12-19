/**
 * @file routes/tiempoComidaRoutes.js
 * @description Rutas REST para la segmentacion por Tiempos de Comida y sus rangos
 * horarios en Hora Oficial de Chile (exclusivo Nutricionista para edicion).
 */

const express = require('express');
const tiempoComidaController = require('../controllers/tiempoComidaController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

router.get(
  '/',
  verifyToken,
  requireRole('CLINICO', 'PRODUCCION'),
  tiempoComidaController.listarTiempos
);

router.put(
  '/:codigo/horario',
  verifyToken,
  requireRole('CLINICO'),
  tiempoComidaController.actualizarHorario
);

router.get(
  '/:codigo/pacientes',
  verifyToken,
  requireRole('CLINICO', 'PRODUCCION'),
  tiempoComidaController.obtenerPacientesPorTiempo
);

router.put(
  '/:codigo/pacientes/:id',
  verifyToken,
  requireRole('CLINICO'),
  tiempoComidaController.actualizarPacienteTiempo
);

module.exports = router;
