/**
 * @file routes/regimenRoutes.js
 * @description Rutas RESTful para el Modulo CRUD #3 (Catalogo Maestro Regimenes en 3FN).
 * Permite lectura a ambos perfiles y reserva Create/Update/Delete al perfil CLINICO,
 * demostrando integridad referencial ON DELETE RESTRICT en tiempo real.
 */

const express = require('express');
const regimenController = require('../controllers/regimenController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Lectura del catalogo Regimenes con conteo de llaves foraneas 3FN (CLINICO y PRODUCCION)
router.get(
  '/',
  verifyToken,
  requireRole('CLINICO', 'PRODUCCION'),
  regimenController.listarRegimenes
);

// Creacion de nuevo regimen dietoterapeutico maestro (Exclusivo CLINICO)
router.post('/', verifyToken, requireRole('CLINICO'), regimenController.crearRegimen);

// Actualizacion 3FN propagada por FK sin redundancia de texto (Exclusivo CLINICO)
router.put('/:id', verifyToken, requireRole('CLINICO'), regimenController.actualizarRegimen);

// Eliminacion protegida por FOREIGN KEY ON DELETE RESTRICT (Exclusivo CLINICO)
router.delete('/:id', verifyToken, requireRole('CLINICO'), regimenController.eliminarRegimen);

module.exports = router;
