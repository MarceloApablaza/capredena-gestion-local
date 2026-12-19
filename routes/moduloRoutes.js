/**
 * @file routes/moduloRoutes.js
 * @description Rutas REST para consultar y editar la capacidad de los Modulos 1, 3 y 4.
 */

const express = require('express');
const moduloController = require('../controllers/moduloController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

router.get(
  '/',
  verifyToken,
  requireRole('CLINICO', 'PRODUCCION'),
  moduloController.listarModulos
);

router.put(
  '/:numero',
  verifyToken,
  requireRole('CLINICO'),
  moduloController.actualizarModulo
);

module.exports = router;
