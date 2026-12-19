/**
 * @file controllers/alertaController.js
 * @description Gestiona:
 *  - Alertas manuales emitidas desde Produccion (o Clinico) con letrero rojo central y sonido
 *  - CRUD y prueba de Alarmas Programadas por hora oficial de Chile (exclusivo CLINICO)
 */

const AlertaModel = require('../models/AlertaModel');
const CocinaModel = require('../models/CocinaModel');
const { sanitizeText, parsePositiveInt } = require('../middlewares/securityMiddleware');
const { AppError } = require('../middlewares/errorHandler');

function broadcastDashboard(req) {
  const io = req.app.get('io');
  if (io) {
    io.emit('actualizacion_minuta', {
      emitido_en: new Date().toISOString(),
      autor: req.user ? req.user.nombre_completo : 'Sistema',
      evento: null,
      dashboard: CocinaModel.getDashboardData()
    });
  }
}

const alertaController = {
  /**
   * POST /api/alertas/manual
   * Permitido para PRODUCCION y CLINICO.
   * Emite una alerta manual (ej. "Lavarse manos") hacia todas las pantallas conectadas.
   */
  emitirAlertaManual(req, res, next) {
    try {
      const titulo = sanitizeText(req.body.titulo || req.body.mensaje || '', 120);
      const mensaje = sanitizeText(req.body.detalle || req.body.mensaje_adicional || '', 255);

      if (!titulo || titulo.length < 2) {
        throw new AppError('Debe escribir un mensaje de alerta (ej: "Lavarse manos").', 400);
      }

      const registro = AlertaModel.registrarAlertaManual({
        tipo_alerta: 'MANUAL',
        titulo,
        mensaje: mensaje || `Aviso emitido por ${req.user.nombre_completo}.`,
        id_usuario_autor: req.user.id_usuario
      });

      const horaChile = AlertaModel.getAhoraChile().horaCompleta;
      const io = req.app.get('io');
      if (io) {
        const origenLabel =
          req.user.rol === 'PRODUCCION'
            ? 'ALERTA MANUAL — PRODUCCIÓN'
            : 'ALERTA MANUAL — NUTRICIONISTA';

        io.emit('alerta_global', {
          tipo: 'MANUAL',
          categoria: origenLabel,
          titulo,
          subtitulo: `Emitida por ${req.user.nombre_completo}`,
          mensaje: mensaje || 'Atención inmediata del equipo de turno.',
          autor: req.user.nombre_completo,
          hora_chile: horaChile
        });

        io.emit('actualizacion_minuta', {
          emitido_en: new Date().toISOString(),
          autor: req.user.nombre_completo,
          evento: null,
          dashboard: CocinaModel.getDashboardData()
        });
      }

      return res.status(201).json({
        ok: true,
        mensaje: `Alerta "${titulo}" enviada a las pantallas con sonido.`,
        alerta: registro
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * GET /api/alertas/alarmas
   * Lista todas las alarmas programadas en hora oficial de Chile.
   */
  listarAlarmas(_req, res, next) {
    try {
      const alarmas = AlertaModel.listarAlarmas();
      const ahoraChile = AlertaModel.getAhoraChile();
      const proxima = AlertaModel.obtenerProximaAlarma();
      return res.status(200).json({
        ok: true,
        hora_chile: ahoraChile,
        proxima_alarma: proxima,
        alarmas
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * POST /api/alertas/alarmas (Solo CLINICO)
   */
  crearAlarma(req, res, next) {
    try {
      const titulo = sanitizeText(req.body.titulo, 120);
      const mensaje = sanitizeText(req.body.mensaje || '', 255);
      const horaChile = sanitizeText(req.body.hora_chile, 5);
      const diasSemana = sanitizeText(req.body.dias_semana || 'TODOS', 30);
      const activa = req.body.activa === undefined ? true : Boolean(req.body.activa);

      if (!titulo || titulo.length < 2) {
        throw new AppError('Debe indicar un título para la alarma (ej: "Lavarse las manos").', 400);
      }

      const alarma = AlertaModel.crearAlarma({
        titulo,
        mensaje,
        hora_chile: horaChile,
        dias_semana: diasSemana,
        activa,
        id_usuario_autor: req.user.id_usuario
      });

      broadcastDashboard(req);

      return res.status(201).json({
        ok: true,
        mensaje: `Alarma "${alarma.titulo}" programada a las ${alarma.hora_chile} hrs (Hora Chile).`,
        alarma
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * PUT /api/alertas/alarmas/:id (Solo CLINICO)
   */
  actualizarAlarma(req, res, next) {
    try {
      const idAlarma = parsePositiveInt(req.params.id);
      const titulo = sanitizeText(req.body.titulo, 120);
      const mensaje = sanitizeText(req.body.mensaje || '', 255);
      const horaChile = sanitizeText(req.body.hora_chile, 5);
      const diasSemana = sanitizeText(req.body.dias_semana || 'TODOS', 30);
      const activa = req.body.activa === undefined ? true : Boolean(req.body.activa);

      if (!idAlarma) {
        throw new AppError('Identificador de alarma inválido.', 400);
      }
      if (!titulo || titulo.length < 2) {
        throw new AppError('Debe indicar un título válido para la alarma.', 400);
      }

      const alarma = AlertaModel.actualizarAlarma(idAlarma, {
        titulo,
        mensaje,
        hora_chile: horaChile,
        dias_semana: diasSemana,
        activa
      });

      broadcastDashboard(req);

      return res.status(200).json({
        ok: true,
        mensaje: `Alarma "${alarma.titulo}" (${alarma.hora_chile} hrs) actualizada correctamente.`,
        alarma
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * PATCH /api/alertas/alarmas/:id/estado (Solo CLINICO)
   */
  cambiarEstadoAlarma(req, res, next) {
    try {
      const idAlarma = parsePositiveInt(req.params.id);
      if (!idAlarma) {
        throw new AppError('Identificador de alarma inválido.', 400);
      }
      const activa = Boolean(req.body.activa);
      const alarma = AlertaModel.toggleAlarma(idAlarma, activa);

      broadcastDashboard(req);

      return res.status(200).json({
        ok: true,
        mensaje: `Alarma "${alarma.titulo}" (${alarma.hora_chile} hrs) ${alarma.activa ? 'habilitada' : 'desactivada'}.`,
        alarma
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * POST /api/alertas/alarmas/:id/probar (Solo CLINICO)
   * Dispara inmediatamente una alarma programada a modo de prueba en todas las pantallas.
   */
  probarAlarma(req, res, next) {
    try {
      const idAlarma = parsePositiveInt(req.params.id);
      if (!idAlarma) {
        throw new AppError('Identificador de alarma inválido.', 400);
      }
      const alarma = AlertaModel.getAlarmaById(idAlarma);
      if (!alarma) {
        throw new AppError('La alarma indicada no existe.', 404);
      }

      const horaChile = AlertaModel.getAhoraChile().horaCompleta;
      AlertaModel.registrarAlertaManual({
        tipo_alerta: 'ALARMA_HORARIA',
        titulo: alarma.titulo,
        mensaje: alarma.mensaje || `Alarma programada de las ${alarma.hora_chile} hrs (Hora Chile).`,
        id_usuario_autor: req.user.id_usuario
      });

      const io = req.app.get('io');
      if (io) {
        io.emit('alerta_global', {
          tipo: 'ALARMA_HORARIA',
          categoria: `ALARMA HORARIA (${alarma.hora_chile} HRS CHILE)`,
          titulo: alarma.titulo,
          subtitulo: `Programada para las ${alarma.hora_chile} hrs • Hora Oficial de Chile`,
          mensaje: alarma.mensaje || 'Recordatorio clínico programado.',
          autor: req.user.nombre_completo,
          hora_chile: horaChile
        });
        broadcastDashboard(req);
      }

      return res.status(200).json({
        ok: true,
        mensaje: `Prueba de alarma "${alarma.titulo}" enviada a las pantallas con sonido.`
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * DELETE /api/alertas/alarmas/:id (Solo CLINICO)
   */
  eliminarAlarma(req, res, next) {
    try {
      const idAlarma = parsePositiveInt(req.params.id);
      if (!idAlarma) {
        throw new AppError('Identificador de alarma inválido.', 400);
      }
      const eliminada = AlertaModel.eliminarAlarma(idAlarma);
      broadcastDashboard(req);
      return res.status(200).json({
        ok: true,
        mensaje: `Alarma "${eliminada.titulo}" (${eliminada.hora_chile} hrs) eliminada.`,
        alarma: eliminada
      });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = alertaController;
