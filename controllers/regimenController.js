/**
 * @file controllers/regimenController.js
 * @description Controlador MVC para el CRUD completo del catalogo maestro Regimenes (3FN).
 * Demuestra de forma practica la Tercera Forma Normal: actualizar un regimen propaga el
 * cambio via clave foranea a Pacientes y Cocina sin duplicar texto, y eliminar un regimen
 * referenciado dispara el bloqueo fisico FOREIGN KEY (ON DELETE RESTRICT -> HTTP 409).
 */

const CatalogoModel = require('../models/CatalogoModel');
const CocinaModel = require('../models/CocinaModel');
const { sanitizeText, parsePositiveInt } = require('../middlewares/securityMiddleware');
const { AppError } = require('../middlewares/errorHandler');

/**
 * Sincroniza el Monitor Mural de Cocina via Socket.IO tras modificar el catalogo de Regimenes.
 * @param {import('express').Request} req Solicitud HTTP con acceso a app.get('io').
 */
function sincronizarCocinaCatalogo(req) {
  const io = req.app.get('io');
  if (io) {
    io.emit('actualizacion_minuta', {
      emitido_en: new Date().toISOString(),
      autor: req.user ? req.user.nombre_completo : 'Nutricionista',
      evento: null,
      dashboard: CocinaModel.getDashboardData()
    });
  }
}

const regimenController = {
  /**
   * GET /api/regimenes (Read)
   * Lista el catalogo maestro Regimenes con metricas reales de referencias FK (3FN)
   * junto con el catalogo normativo Consistencias_IDDSI.
   */
  listarRegimenes(_req, res, next) {
    try {
      const regimenes = CatalogoModel.getRegimenesConMetricas3FN();
      const consistencias_iddsi = CatalogoModel.getConsistenciasIddsi();
      return res.status(200).json({
        ok: true,
        integridad_referencial: 'PRAGMA foreign_keys = ON (3FN estricta — 6 entidades)',
        total_regimenes: regimenes.length,
        regimenes,
        consistencias_iddsi
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * POST /api/regimenes (Create - Solo CLINICO)
   * Crea un nuevo regimen dietoterapeutico en el catalogo maestro 3FN.
   */
  crearRegimen(req, res, next) {
    try {
      const nombreRegimen = sanitizeText(req.body.nombre_regimen, 100);
      const restriccion = sanitizeText(req.body.restriccion_nutricional, 255);

      if (!nombreRegimen || nombreRegimen.length < 3) {
        throw new AppError('Debe indicar un nombre de régimen válido (mínimo 3 caracteres).', 400);
      }

      if (!restriccion || restriccion.length < 8) {
        throw new AppError(
          'Debe especificar la restricción nutricional clínica (mínimo 8 caracteres).',
          400
        );
      }

      const regimen = CatalogoModel.createRegimen({
        nombre_regimen: nombreRegimen,
        restriccion_nutricional: restriccion
      });

      sincronizarCocinaCatalogo(req);

      return res.status(201).json({
        ok: true,
        mensaje: `Régimen '${regimen.nombre_regimen}' incorporado al catálogo y disponible para prescripciones.`,
        regimen
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * PUT /api/regimenes/:id (Update - Solo CLINICO)
   * Actualiza un regimen maestro propagando cambios via FK sin redundancia de texto.
   */
  actualizarRegimen(req, res, next) {
    try {
      const idRegimen = parsePositiveInt(req.params.id);
      const nombreRegimen = sanitizeText(req.body.nombre_regimen, 100);
      const restriccion = sanitizeText(req.body.restriccion_nutricional, 255);

      if (!idRegimen) {
        throw new AppError('El identificador del régimen es inválido.', 400);
      }

      if (!nombreRegimen || nombreRegimen.length < 3) {
        throw new AppError('Debe indicar un nombre de régimen válido (mínimo 3 caracteres).', 400);
      }

      if (!restriccion || restriccion.length < 8) {
        throw new AppError(
          'Debe especificar la restricción nutricional clínica (mínimo 8 caracteres).',
          400
        );
      }

      const regimen = CatalogoModel.updateRegimen(idRegimen, {
        nombre_regimen: nombreRegimen,
        restriccion_nutricional: restriccion
      });

      sincronizarCocinaCatalogo(req);

      return res.status(200).json({
        ok: true,
        mensaje: `Régimen '${regimen.nombre_regimen}' actualizado correctamente (${regimen.pacientes_activos} paciente(s) activos actualizados).`,
        regimen
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * DELETE /api/regimenes/:id (Delete - Solo CLINICO)
   * Elimina un regimen sin dependencias o devuelve 409 demostrando ON DELETE RESTRICT.
   */
  eliminarRegimen(req, res, next) {
    try {
      const idRegimen = parsePositiveInt(req.params.id);
      if (!idRegimen) {
        throw new AppError('El identificador del régimen es inválido.', 400);
      }

      const eliminado = CatalogoModel.deleteRegimen(idRegimen);
      sincronizarCocinaCatalogo(req);

      return res.status(200).json({
        ok: true,
        mensaje: `Régimen '${eliminado.nombre_regimen}' eliminado del catálogo.`,
        regimen: eliminado
      });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = regimenController;
