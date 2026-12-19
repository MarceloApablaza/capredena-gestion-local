/**
 * @file controllers/moduloController.js
 * @description Controlador para consultar y editar la capacidad de los Modulos 1, 3 y 4.
 * La edicion de capacidad es exclusiva del perfil Nutricionista Clinico.
 */

const ModuloModel = require('../models/ModuloModel');
const CocinaModel = require('../models/CocinaModel');
const { sanitizeText, parsePositiveInt } = require('../middlewares/securityMiddleware');
const { AppError } = require('../middlewares/errorHandler');

const moduloController = {
  listarModulos(_req, res, next) {
    try {
      const modulos = ModuloModel.listarModulos();
      return res.status(200).json({
        ok: true,
        modulos
      });
    } catch (err) {
      return next(err);
    }
  },

  actualizarModulo(req, res, next) {
    try {
      const numeroModulo = parsePositiveInt(req.params.numero);
      const capacidadMaxima = parsePositiveInt(req.body.capacidad_maxima);
      const descripcion =
        req.body.descripcion !== undefined
          ? sanitizeText(req.body.descripcion, 255)
          : undefined;

      if (!numeroModulo || ![1, 3, 4].includes(numeroModulo)) {
        throw new AppError('Módulo inválido. Solo existen Módulo 1, Módulo 3 y Módulo 4.', 400);
      }

      if (!capacidadMaxima) {
        throw new AppError('Debe indicar una capacidad máxima válida (número entero positivo).', 400);
      }

      const modulo = ModuloModel.actualizarCapacidad(numeroModulo, capacidadMaxima, descripcion);

      const io = req.app.get('io');
      if (io) {
        io.emit('actualizacion_minuta', {
          emitido_en: new Date().toISOString(),
          autor: req.user ? req.user.nombre_completo : 'Nutricionista',
          evento: null,
          dashboard: CocinaModel.getDashboardData()
        });
      }

      return res.status(200).json({
        ok: true,
        mensaje: `${modulo.nombre_modulo} actualizado a una capacidad de ${modulo.capacidad_maxima} pacientes.`,
        modulo
      });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = moduloController;
