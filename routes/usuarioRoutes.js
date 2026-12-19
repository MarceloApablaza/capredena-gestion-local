/**
 * @file routes/usuarioRoutes.js
 * @description Rutas RESTful para el Modulo CRUD #2 (Gestion de Usuarios Institucionales).
 * Todas las operaciones estan restringidas estrictamente al perfil CLINICO mediante
 * verifyToken y requireRole('CLINICO'); PRODUCCION recibe HTTP 403 Forbidden.
 */

const express = require('express');
const usuarioController = require('../controllers/usuarioController');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

// Consulta completa de usuarios institucionales y catalogo de Roles (Exclusivo CLINICO)
router.get('/', verifyToken, requireRole('CLINICO'), usuarioController.listarUsuarios);

// Creacion de cuenta institucional con cifrado Bcrypt 10 rondas (Exclusivo CLINICO)
router.post('/', verifyToken, requireRole('CLINICO'), usuarioController.crearUsuario);

// Edicion de cuenta, rol RBAC, estado o rotacion de contrasena (Exclusivo CLINICO)
router.put('/:id', verifyToken, requireRole('CLINICO'), usuarioController.actualizarUsuario);

// Eliminacion segura con proteccion de cuentas demo e integridad 3FN (Exclusivo CLINICO)
router.delete('/:id', verifyToken, requireRole('CLINICO'), usuarioController.eliminarUsuario);

module.exports = router;
