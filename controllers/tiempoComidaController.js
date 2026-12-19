/**
 * @file controllers/tiempoComidaController.js
 * @description Controlador REST para los 7 Tiempos de Comida (Desayuno, Hidratacion,
 * Colacion AM, Almuerzo, Once, Cena, Colacion PM), sus horarios configurables en
 * hora de Chile y la edicion independiente de cada paciente por tiempo de comida.
 */

const TiempoComidaModel = require('../models/TiempoComidaModel');
const ModuloModel = require('../models/ModuloModel');
const CatalogoModel = require('../models/CatalogoModel');
const CocinaModel = require('../models/CocinaModel');
const AlertaModel = require('../models/AlertaModel');
const { sanitizeText, parsePositiveInt } = require('../middlewares/securityMiddleware');
const { AppError } = require('../middlewares/errorHandler');

function emitirCambioDashboard(req, evento = null, mostrarAlerta = false) {
  const io = req.app.get('io');
  if (!io) return;

  const dashboardActualizado = CocinaModel.getDashboardData();
  const autor = req.user ? req.user.nombre_completo : 'Nutricionista';
  const horaChile = AlertaModel.getAhoraChile().horaCompleta;

  io.emit('actualizacion_minuta', {
    emitido_en: new Date().toISOString(),
    hora_chile: horaChile,
    autor,
    evento,
    dashboard: dashboardActualizado
  });

  if (mostrarAlerta && evento) {
    const sRaw = String(evento.sala || '').trim();
    const salaLbl = sRaw ? (/^sala\b/i.test(sRaw) ? sRaw : `Sala ${sRaw}`) : '';
    const tiempoLbl = evento.nombre_tiempo ? ` (${evento.nombre_tiempo.toUpperCase()})` : '';

    io.emit('alerta_global', {
      tipo: evento.tipo_movimiento || 'MODIFICACION',
      categoria: `CAMBIO DE PACIENTE${tiempoLbl}`,
      titulo: evento.nombre_paciente || evento.codigo_ficha,
      subtitulo: `Módulo ${evento.numero_modulo}${salaLbl ? ` • ${salaLbl}` : ''}${evento.recibe === 0 ? ' • NO RECIBE' : ''}`,
      regimen: evento.detalle_preparacion
        ? `${evento.nombre_regimen} — ${evento.detalle_preparacion}`
        : evento.nombre_regimen || '',
      solido:
        evento.nivel_iddsi_solido !== undefined
          ? `IDDSI ${evento.nivel_iddsi_solido} (${evento.nombre_iddsi_solido || ''})`
          : '',
      liquido:
        evento.nivel_iddsi_liquido !== undefined
          ? `IDDSI ${evento.nivel_iddsi_liquido} (${evento.nombre_iddsi_liquido || ''})`
          : '',
      observacion: evento.observacion_alergias || '',
      mensaje: evento.detalle_clinico || '',
      autor,
      hora_chile: horaChile,
      id_paciente: evento.id_paciente || null,
      numero_modulo: evento.numero_modulo || null
    });
  }
}

const tiempoComidaController = {
  /**
   * GET /api/tiempos-comida
   */
  listarTiempos(_req, res, next) {
    try {
      const data = TiempoComidaModel.listarTiemposComida();
      return res.status(200).json({ ok: true, ...data });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * PUT /api/tiempos-comida/:codigo/horario (Exclusivo CLINICO)
   */
  actualizarHorario(req, res, next) {
    try {
      const codigo = sanitizeText(req.params.codigo, 20).toUpperCase();
      const horaInicio = sanitizeText(req.body.hora_inicio, 5);
      const horaFin = sanitizeText(req.body.hora_fin, 5);

      const resultado = TiempoComidaModel.actualizarHorarioTiempo(codigo, horaInicio, horaFin);
      emitirCambioDashboard(req, null, false);

      const notaPar = resultado.sincronizado_par
        ? ' (Sincronizado automáticamente entre Hidratación y Colación AM para mostrarse a la par en Producción).'
        : '.';

      return res.status(200).json({
        ok: true,
        mensaje: `Horario de ${resultado.tiempo.nombre_tiempo} actualizado a ${horaInicio} – ${horaFin} hrs (Hora Chile)${notaPar}`,
        ...resultado
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * GET /api/tiempos-comida/:codigo/pacientes
   */
  obtenerPacientesPorTiempo(req, res, next) {
    try {
      const codigo = sanitizeText(req.params.codigo, 20).toUpperCase();
      const infoTiempos = TiempoComidaModel.listarTiemposComida();
      const tiempoActual = infoTiempos.tiempos.find((t) => t.codigo_tiempo === codigo);
      if (!tiempoActual) {
        throw new AppError('Tiempo de comida no encontrado.', 404);
      }

      const pacientes = TiempoComidaModel.obtenerPacientesPorTiempo(codigo);
      const modulos = ModuloModel.listarModulos();

      return res.status(200).json({
        ok: true,
        tiempo: tiempoActual,
        tiempos: infoTiempos.tiempos,
        activo_tv: infoTiempos.activo_tv,
        total_activos: pacientes.length,
        total_reciben: pacientes.filter((p) => p.recibe === 1).length,
        modulos,
        catalogos: {
          regimenes: CatalogoModel.getRegimenes(),
          consistencias_iddsi: CatalogoModel.getConsistenciasIddsi()
        },
        pacientes
      });
    } catch (err) {
      return next(err);
    }
  },

  /**
   * PUT /api/tiempos-comida/:codigo/pacientes/:id (Exclusivo CLINICO)
   */
  actualizarPacienteTiempo(req, res, next) {
    try {
      const codigo = sanitizeText(req.params.codigo, 20).toUpperCase();
      const idPaciente = parsePositiveInt(req.params.id);
      const nombrePaciente = sanitizeText(req.body.nombre_paciente || '', 120);
      const numeroModulo =
        req.body.numero_modulo !== undefined && req.body.numero_modulo !== ''
          ? parsePositiveInt(req.body.numero_modulo)
          : null;
      const sala =
        req.body.sala !== undefined && req.body.sala !== null
          ? sanitizeText(req.body.sala, 40)
          : undefined;
      const recibe = req.body.recibe === undefined ? true : Boolean(req.body.recibe);
      const idRegimen = parsePositiveInt(req.body.id_regimen_actual);
      const idSolido = parsePositiveInt(req.body.id_iddsi_solido);
      const idLiquido = parsePositiveInt(req.body.id_iddsi_liquido);
      const detallePrep = sanitizeText(req.body.detalle_preparacion || '', 180);
      const observacion = sanitizeText(req.body.observacion_alergias || '', 255);

      if (!idPaciente) {
        throw new AppError('Identificador de paciente inválido.', 400);
      }
      if (!idRegimen || !idSolido || !idLiquido) {
        throw new AppError('Debe seleccionar Régimen e IDDSI Sólido y Líquido válidos.', 400);
      }

      const resultado = TiempoComidaModel.actualizarPacienteEnTiempo(
        idPaciente,
        codigo,
        {
          nombre_paciente: nombrePaciente || null,
          numero_modulo: numeroModulo,
          sala,
          recibe,
          id_regimen_actual: idRegimen,
          id_iddsi_solido: idSolido,
          id_iddsi_liquido: idLiquido,
          detalle_preparacion: detallePrep,
          observacion_alergias: observacion
        },
        req.user.id_usuario
      );

      emitirCambioDashboard(req, resultado.evento, true);

      const sFin = resultado.paciente.sala || '1A';
      const sLbl = /^sala\b/i.test(sFin) ? sFin : `Sala ${sFin}`;
      return res.status(200).json({
        ok: true,
        mensaje: `Guardado en ${resultado.paciente.nombre_tiempo} para ${resultado.paciente.nombre_paciente} (Módulo ${resultado.paciente.numero_modulo}, ${sLbl}).`,
        ...resultado
      });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = tiempoComidaController;
