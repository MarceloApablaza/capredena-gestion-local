/**
 * @file controllers/usuarioController.js
 * @description Controlador MVC para el CRUD completo de Usuarios Institucionales
 * (entidad Usuarios vinculada por clave foranea 3FN a Roles).
 * Exclusivo para el perfil CLINICO; cifra credenciales con Bcrypt (10 rondas),
 * sanitiza entradas contra XSS y protege la integridad referencial en Historial_Minutas.
 */

const bcrypt = require('bcryptjs');
const UsuarioModel = require('../models/UsuarioModel');
const { sanitizeText, parsePositiveInt } = require('../middlewares/securityMiddleware');
const { AppError } = require('../middlewares/errorHandler');

// Politicas institucionales de formato de correo y robustez de contrasena
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_POLICY_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;

const usuarioController = {
  /**
   * GET /api/usuarios (Read)
   * Retorna el listado completo de cuentas institucionales y el catalogo Roles (3FN).
   */
  listarUsuarios(_req, res, next) {
    try {
      const usuarios = UsuarioModel.listAll();
      const roles = UsuarioModel.listRoles();
      return res.status(200).json({
        ok: true,
        total_usuarios: usuarios.length,
        roles,
        usuarios
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * POST /api/usuarios (Create)
   * Crea un nuevo usuario institucional con rol RBAC (CLINICO o PRODUCCION) y hash Bcrypt.
   */
  crearUsuario(req, res, next) {
    try {
      const nombreCompleto = sanitizeText(req.body.nombre_completo, 120);
      const correo = sanitizeText(req.body.correo_institucional, 120).toLowerCase();
      const idRol = parsePositiveInt(req.body.id_rol);
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const estadoActivo = req.body.estado_activo === undefined ? 1 : req.body.estado_activo ? 1 : 0;

      if (!nombreCompleto || nombreCompleto.length < 3) {
        throw new AppError('Debe ingresar un nombre completo válido (mínimo 3 caracteres).', 400);
      }

      if (!correo || !EMAIL_REGEX.test(correo)) {
        throw new AppError('Debe ingresar un correo electrónico institucional válido.', 400);
      }

      if (!idRol) {
        throw new AppError('Debe seleccionar un perfil de acceso válido.', 400);
      }

      if (!PASSWORD_POLICY_REGEX.test(password)) {
        throw new AppError(
          'Política de seguridad: La contraseña debe tener mínimo 8 caracteres e incluir letras y números.',
          400
        );
      }

      // Cifrado criptografico irreversible Bcrypt con factor de costo = 10 rondas
      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(password, salt);

      const usuario = UsuarioModel.createUser({
        nombre_completo: nombreCompleto,
        correo_institucional: correo,
        id_rol: idRol,
        password_hash: passwordHash,
        estado_activo: estadoActivo
      });

      const perfilLabel =
        usuario.rol === 'CLINICO' ? 'Nutricionista' : 'Producción';
      return res.status(201).json({
        ok: true,
        mensaje: `Usuario '${usuario.nombre_completo}' creado correctamente con perfil ${perfilLabel}.`,
        usuario
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * PUT /api/usuarios/:id (Update)
   * Actualiza los atributos de un usuario institucional y opcionalmente rota su contrasena.
   */
  actualizarUsuario(req, res, next) {
    try {
      const idUsuario = parsePositiveInt(req.params.id);
      const nombreCompleto = sanitizeText(req.body.nombre_completo, 120);
      const correo = sanitizeText(req.body.correo_institucional, 120).toLowerCase();
      const idRol = parsePositiveInt(req.body.id_rol);
      const nuevaPassword = typeof req.body.password === 'string' ? req.body.password.trim() : '';
      const estadoActivo = req.body.estado_activo === undefined ? 1 : req.body.estado_activo ? 1 : 0;

      if (!idUsuario) {
        throw new AppError('El identificador del usuario es inválido.', 400);
      }

      if (!nombreCompleto || nombreCompleto.length < 3) {
        throw new AppError('Debe ingresar un nombre completo válido (mínimo 3 caracteres).', 400);
      }

      if (!correo || !EMAIL_REGEX.test(correo)) {
        throw new AppError('Debe ingresar un correo electrónico institucional válido.', 400);
      }

      if (!idRol) {
        throw new AppError('Debe seleccionar un perfil de acceso válido.', 400);
      }

      let passwordHash = null;
      if (nuevaPassword) {
        if (!PASSWORD_POLICY_REGEX.test(nuevaPassword)) {
          throw new AppError(
            'Política de seguridad: La nueva contraseña debe tener mínimo 8 caracteres e incluir letras y números.',
            400
          );
        }
        passwordHash = bcrypt.hashSync(nuevaPassword, bcrypt.genSaltSync(10));
      }

      const usuario = UsuarioModel.updateUser(idUsuario, {
        nombre_completo: nombreCompleto,
        correo_institucional: correo,
        id_rol: idRol,
        estado_activo: estadoActivo,
        password_hash: passwordHash
      });

      const perfilLabel =
        usuario.rol === 'CLINICO' ? 'Nutricionista' : 'Producción';
      return res.status(200).json({
        ok: true,
        mensaje: `Usuario '${usuario.nombre_completo}' actualizado correctamente (${perfilLabel}).`,
        usuario
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * DELETE /api/usuarios/:id (Delete)
   * Elimina una cuenta sin dependencias historicas o bloquea con 409 por integridad 3FN.
   */
  eliminarUsuario(req, res, next) {
    try {
      const idUsuario = parsePositiveInt(req.params.id);
      if (!idUsuario) {
        throw new AppError('El identificador del usuario es inválido.', 400);
      }

      const eliminado = UsuarioModel.deleteUser(idUsuario, req.user.id_usuario);
      return res.status(200).json({
        ok: true,
        mensaje: `Usuario '${eliminado.nombre_completo}' (${eliminado.correo_institucional}) eliminado correctamente.`,
        usuario: eliminado
      });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = usuarioController;
