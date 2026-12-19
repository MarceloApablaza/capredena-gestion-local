/**
 * @file models/UsuarioModel.js
 * @description Capa Modelo (MVC) para la entidad Usuarios y su relacion 3FN con Roles.
 * Soporta autenticacion JWT/Bcrypt, recuperacion por token temporal y operaciones CRUD
 * completas (Create, Read, Update, Delete) con sentencias SQL parametrizadas anti-SQLi,
 * proteccion de cuentas institucionales base e integridad referencial ON DELETE RESTRICT.
 */

const { db, runInTransaction } = require('../config/database');
const { AppError } = require('../middlewares/errorHandler');

// Correos institucionales semilla protegidos para garantizar la evaluacion y examen de titulo
const PROTECTED_DEMO_EMAILS = new Set([
  'nutricion.clinica@capredena.gob.cl',
  'produccion.cocina@capredena.gob.cl'
]);

// =============================================================================
// SENTENCIAS SQL PARAMETRIZADAS PRECOMPILADAS (100% ANTI-SQL INJECTION)
// =============================================================================
const stmtFindByEmail = db.prepare(`
  SELECT
    u.id_usuario,
    u.id_rol,
    r.nombre_rol AS rol,
    r.descripcion_permisos,
    u.nombre_completo,
    u.correo_institucional,
    u.password_hash,
    u.token_recuperacion,
    u.token_expiracion,
    u.estado_activo
  FROM Usuarios u
  INNER JOIN Roles r ON r.id_rol = u.id_rol
  WHERE LOWER(u.correo_institucional) = LOWER(?)
  LIMIT 1
`);

const stmtFindPublicById = db.prepare(`
  SELECT
    u.id_usuario,
    u.id_rol,
    r.nombre_rol AS rol,
    r.descripcion_permisos,
    u.nombre_completo,
    u.correo_institucional,
    u.fecha_creacion,
    u.estado_activo,
    (SELECT COUNT(*) FROM Historial_Minutas h WHERE h.id_usuario_autor = u.id_usuario) AS registros_historial
  FROM Usuarios u
  INNER JOIN Roles r ON r.id_rol = u.id_rol
  WHERE u.id_usuario = ?
  LIMIT 1
`);

const stmtListAllUsers = db.prepare(`
  SELECT
    u.id_usuario,
    u.id_rol,
    r.nombre_rol AS rol,
    r.descripcion_permisos,
    u.nombre_completo,
    u.correo_institucional,
    u.fecha_creacion,
    u.estado_activo,
    (SELECT COUNT(*) FROM Historial_Minutas h WHERE h.id_usuario_autor = u.id_usuario) AS registros_historial
  FROM Usuarios u
  INNER JOIN Roles r ON r.id_rol = u.id_rol
  ORDER BY u.id_usuario ASC
`);

const stmtListRoles = db.prepare(`
  SELECT id_rol, nombre_rol, descripcion_permisos
  FROM Roles
  ORDER BY id_rol ASC
`);

const stmtFindRoleById = db.prepare(`
  SELECT id_rol, nombre_rol, descripcion_permisos
  FROM Roles
  WHERE id_rol = ?
  LIMIT 1
`);

const stmtInsertUser = db.prepare(`
  INSERT INTO Usuarios (
    id_rol, nombre_completo, correo_institucional, password_hash, estado_activo
  ) VALUES (?, ?, ?, ?, ?)
`);

const stmtUpdateUserNoPass = db.prepare(`
  UPDATE Usuarios
  SET id_rol = ?, nombre_completo = ?, correo_institucional = ?, estado_activo = ?
  WHERE id_usuario = ?
`);

const stmtUpdateUserWithPass = db.prepare(`
  UPDATE Usuarios
  SET id_rol = ?, nombre_completo = ?, correo_institucional = ?, estado_activo = ?, password_hash = ?
  WHERE id_usuario = ?
`);

const stmtDeleteUser = db.prepare(`
  DELETE FROM Usuarios
  WHERE id_usuario = ?
`);

const stmtSaveRecoveryToken = db.prepare(`
  UPDATE Usuarios
  SET token_recuperacion = ?, token_expiracion = ?
  WHERE id_usuario = ? AND estado_activo = 1
`);

const stmtUpdatePasswordAndClearToken = db.prepare(`
  UPDATE Usuarios
  SET password_hash = ?,
      token_recuperacion = NULL,
      token_expiracion = NULL
  WHERE id_usuario = ? AND estado_activo = 1
`);

const UsuarioModel = {
  /**
   * Busca un usuario institucional activo o inactivo por correo electronico.
   * @param {string} correo Correo institucional normalizado.
   * @returns {Object|undefined} Registro del usuario cruzado con su rol RBAC.
   */
  findByEmail(correo) {
    return stmtFindByEmail.get(correo);
  },

  /**
   * Obtiene el catalogo normalizado de Roles RBAC (3FN).
   * @returns {Array<Object>} Roles disponibles ('CLINICO', 'PRODUCCION').
   */
  listRoles() {
    return stmtListRoles.all();
  },

  /**
   * Lista todos los usuarios institucionales (sin exponer hashes ni tokens)
   * junto con su rol 3FN, bandera de cuenta demo protegida y conteo de auditoria.
   * @returns {Array<Object>} Listado completo para el modulo CRUD de Usuarios.
   */
  listAll() {
    return stmtListAllUsers.all().map((u) => ({
      ...u,
      es_cuenta_protegida: PROTECTED_DEMO_EMAILS.has(u.correo_institucional.toLowerCase())
    }));
  },

  /**
   * CRUD Usuarios (Create): Registra una nueva cuenta institucional vinculada por FK a Roles.
   * @param {Object} datos Datos validados y password ya cifrada con Bcrypt (10 rondas).
   * @returns {Object} Usuario creado sin informacion sensible.
   */
  createUser({ nombre_completo, correo_institucional, id_rol, password_hash, estado_activo = 1 }) {
    return runInTransaction(() => {
      const rol = stmtFindRoleById.get(id_rol);
      if (!rol) {
        throw new AppError('El rol RBAC seleccionado no existe en el catálogo Roles (3FN).', 400);
      }

      const duplicado = stmtFindByEmail.get(correo_institucional);
      if (duplicado) {
        throw new AppError(
          `Ya existe un usuario institucional registrado con el correo '${correo_institucional}'.`,
          409
        );
      }

      const info = stmtInsertUser.run(
        id_rol,
        nombre_completo,
        correo_institucional,
        password_hash,
        estado_activo ? 1 : 0
      );

      const creado = stmtFindPublicById.get(Number(info.lastInsertRowid));
      return {
        ...creado,
        es_cuenta_protegida: PROTECTED_DEMO_EMAILS.has(creado.correo_institucional.toLowerCase())
      };
    });
  },

  /**
   * CRUD Usuarios (Update): Actualiza nombre, correo, rol RBAC, estado y opcionalmente clave.
   * Resguarda las credenciales base de evaluacion para no romper el acceso institucional.
   * @param {number} idUsuario Identificador primario del usuario.
   * @param {Object} datos Campos validados a actualizar.
   * @returns {Object} Usuario actualizado sin hash ni tokens.
   */
  updateUser(idUsuario, { nombre_completo, correo_institucional, id_rol, estado_activo, password_hash }) {
    return runInTransaction(() => {
      const actual = stmtFindPublicById.get(idUsuario);
      if (!actual) {
        throw new AppError('El usuario institucional solicitado no existe.', 404);
      }

      const rol = stmtFindRoleById.get(id_rol);
      if (!rol) {
        throw new AppError('El rol RBAC indicado no existe en el catálogo Roles (3FN).', 400);
      }

      const esProtegida = PROTECTED_DEMO_EMAILS.has(actual.correo_institucional.toLowerCase());
      if (esProtegida) {
        if (correo_institucional.toLowerCase() !== actual.correo_institucional.toLowerCase()) {
          throw new AppError(
            'Seguridad institucional: No está permitido cambiar el correo de las cuentas base de evaluación.',
            409
          );
        }
        if (id_rol !== actual.id_rol || !estado_activo) {
          throw new AppError(
            'Seguridad institucional: Las cuentas base de evaluación deben permanecer activas con su rol original.',
            409
          );
        }
      }

      const duplicado = stmtFindByEmail.get(correo_institucional);
      if (duplicado && duplicado.id_usuario !== idUsuario) {
        throw new AppError(
          `El correo '${correo_institucional}' ya pertenece a otro usuario registrado.`,
          409
        );
      }

      if (password_hash) {
        stmtUpdateUserWithPass.run(
          id_rol,
          nombre_completo,
          correo_institucional,
          estado_activo ? 1 : 0,
          password_hash,
          idUsuario
        );
      } else {
        stmtUpdateUserNoPass.run(
          id_rol,
          nombre_completo,
          correo_institucional,
          estado_activo ? 1 : 0,
          idUsuario
        );
      }

      const actualizado = stmtFindPublicById.get(idUsuario);
      return {
        ...actualizado,
        es_cuenta_protegida: PROTECTED_DEMO_EMAILS.has(
          actualizado.correo_institucional.toLowerCase()
        )
      };
    });
  },

  /**
   * CRUD Usuarios (Delete): Elimina una cuenta institucional verificando proteccion de
   * cuentas base, no auto-eliminacion e integridad referencial 3FN (ON DELETE RESTRICT).
   * @param {number} idUsuario Identificador del usuario a eliminar.
   * @param {number} currentUserId Identificador del usuario CLINICO autenticado.
   * @returns {Object} Resumen del usuario eliminado.
   */
  deleteUser(idUsuario, currentUserId) {
    return runInTransaction(() => {
      const actual = stmtFindPublicById.get(idUsuario);
      if (!actual) {
        throw new AppError('El usuario institucional indicado no existe.', 404);
      }

      if (PROTECTED_DEMO_EMAILS.has(actual.correo_institucional.toLowerCase())) {
        throw new AppError(
          `Integridad institucional: La cuenta base '${actual.correo_institucional}' está protegida y no puede eliminarse.`,
          409
        );
      }

      if (idUsuario === currentUserId) {
        throw new AppError(
          'Seguridad de sesión: No puede eliminar su propia cuenta mientras mantiene la sesión activa.',
          409
        );
      }

      try {
        stmtDeleteUser.run(idUsuario);
      } catch (err) {
        // Captura el bloqueo fisico FOREIGN KEY (ON DELETE RESTRICT) en Historial_Minutas
        const isFkError =
          err &&
          (String(err.code || '').includes('FOREIGNKEY') ||
            String(err.message || '').toUpperCase().includes('FOREIGN KEY'));
        if (isFkError) {
          throw new AppError(
            `No se puede eliminar a '${actual.nombre_completo}' porque registra ${actual.registros_historial} movimiento(s) en el historial clínico. Puede desactivar su cuenta en lugar de eliminarla.`,
            409
          );
        }
        throw err;
      }

      return actual;
    });
  },

  /**
   * Registra un token temporal de recuperacion de contrasena con expiracion de 15 minutos.
   * @param {number} idUsuario Identificador primario del usuario.
   * @param {string} token Codigo unico temporal (ej. TKN-XXXX-CAPR).
   * @param {string} expiracionUtc Marca de tiempo UTC de vencimiento.
   * @returns {boolean} True si se actualizo satisfactoriamente.
   */
  saveRecoveryToken(idUsuario, token, expiracionUtc) {
    const info = stmtSaveRecoveryToken.run(token, expiracionUtc, idUsuario);
    return info.changes > 0;
  },

  /**
   * Valida atomicamente el token temporal vigente y reemplaza el hash Bcrypt,
   * invalidando el token inmediatamente para impedir ataques de repeticion (Replay Attack).
   * @param {string} correo Correo institucional del solicitante.
   * @param {string} token Token temporal recibido por el usuario.
   * @param {string} nuevoPasswordHash Nuevo hash Bcrypt (>= 10 rondas).
   * @param {string} ahoraUtc Timestamp UTC actual para verificar expiracion.
   * @returns {{ ok: boolean, motivo?: string }} Resultado de la transaccion.
   */
  resetPasswordWithToken(correo, token, nuevoPasswordHash, ahoraUtc) {
    return runInTransaction(() => {
      const usuario = stmtFindByEmail.get(correo);
      if (!usuario || !usuario.estado_activo) {
        return { ok: false, motivo: 'Credenciales de recuperación inválidas o cuenta inactiva.' };
      }

      if (
        !usuario.token_recuperacion ||
        !usuario.token_expiracion ||
        usuario.token_recuperacion !== token
      ) {
        return { ok: false, motivo: 'El token de recuperación ingresado no es válido.' };
      }

      if (usuario.token_expiracion < ahoraUtc) {
        return {
          ok: false,
          motivo: 'El token de recuperación ha expirado (vigencia máxima: 15 minutos).'
        };
      }

      stmtUpdatePasswordAndClearToken.run(nuevoPasswordHash, usuario.id_usuario);
      return { ok: true };
    });
  }
};

module.exports = UsuarioModel;
