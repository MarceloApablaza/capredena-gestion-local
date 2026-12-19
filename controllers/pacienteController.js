/**
 * @file controllers/pacienteController.js
 * @description Controlador MVC para la gestion de usuarios/pacientes en los
 * Modulos 1, 3 y 4 (exclusivo Nutricionista Clinico para escritura).
 * Cada cambio difunde en tiempo real via Socket.IO hacia las pantallas de Produccion
 * y Clinico, disparando la alerta central roja con sonido.
 */

const PacienteModel = require('../models/PacienteModel');
const CocinaModel = require('../models/CocinaModel');
const AlertaModel = require('../models/AlertaModel');
const { resetSeedData } = require('../database/seed');
const { sanitizeText, parsePositiveInt } = require('../middlewares/securityMiddleware');
const { AppError } = require('../middlewares/errorHandler');

function emitirActualizacionTiempoReal(req, evento, mostrarAlertaCentral = true) {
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

  if (mostrarAlertaCentral && evento) {
    let categoria = 'CAMBIO DE PACIENTE';
    if (evento.tipo_movimiento === 'INGRESO') categoria = 'NUEVO USUARIO INGRESADO';
    else if (evento.tipo_movimiento === 'ALTA') categoria = 'ALTA CLÍNICA — SUSPENDER BANDEJA';

    const sRaw = String(evento.sala || '').trim();
    const salaLbl = sRaw ? (/^sala\b/i.test(sRaw) ? sRaw : `Sala ${sRaw}`) : `Cupo ${evento.numero_cama}`;
    io.emit('alerta_global', {
      tipo: evento.tipo_movimiento,
      categoria,
      titulo: `${evento.nombre_paciente || evento.codigo_ficha}`,
      subtitulo: `Módulo ${evento.numero_modulo} • ${salaLbl}`,
      regimen: evento.nombre_regimen || '',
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

const pacienteController = {
  obtenerCenso(req, res, next) {
    try {
      const data = PacienteModel.getCensoCompletoConDisponibilidad();
      return res.status(200).json({
        ok: true,
        ...data
      });
    } catch (err) {
      return next(err);
    }
  },

  ingresarPaciente(req, res, next) {
    try {
      const nombrePaciente = sanitizeText(req.body.nombre_paciente, 120);
      const codigoFicha = sanitizeText(req.body.codigo_ficha || '', 30);
      const numeroModulo = parsePositiveInt(req.body.numero_modulo || req.body.numero_sala);
      const sala = sanitizeText(req.body.sala || '1A', 40) || '1A';
      const numeroCama =
        req.body.numero_cama !== undefined && req.body.numero_cama !== '' && req.body.numero_cama !== null
          ? parsePositiveInt(req.body.numero_cama)
          : null;
      const idRegimen = parsePositiveInt(req.body.id_regimen_actual);
      const idSolido = parsePositiveInt(req.body.id_iddsi_solido);
      const idLiquido = parsePositiveInt(req.body.id_iddsi_liquido);
      const observacion = sanitizeText(req.body.observacion_alergias || '', 255);
      const expandirSiLleno =
        req.body.expandir_si_lleno === undefined ? true : Boolean(req.body.expandir_si_lleno);

      if (!nombrePaciente || nombrePaciente.length < 2) {
        throw new AppError('Debe ingresar el nombre completo del usuario/paciente (mínimo 2 caracteres).', 400);
      }

      if (!numeroModulo || !idRegimen || !idSolido || !idLiquido) {
        throw new AppError(
          'Debe seleccionar Módulo (1, 3 o 4), Régimen e IDDSI Sólido y Líquido válidos.',
          400
        );
      }

      const resultado = PacienteModel.crearIngreso(
        {
          codigo_ficha: codigoFicha || null,
          nombre_paciente: nombrePaciente,
          numero_modulo: numeroModulo,
          sala,
          numero_cama: numeroCama,
          id_regimen_actual: idRegimen,
          id_iddsi_solido: idSolido,
          id_iddsi_liquido: idLiquido,
          observacion_alergias: observacion,
          expandir_si_lleno: expandirSiLleno
        },
        req.user.id_usuario
      );

      emitirActualizacionTiempoReal(req, resultado.evento, true);

      const extraCap = resultado.capacidad_expandida
        ? ` (Capacidad de Módulo ${numeroModulo} ampliada automáticamente a ${resultado.paciente.numero_cama} cupos)`
        : '';

      const sFin = resultado.paciente.sala || '1A';
      const sLbl = /^sala\b/i.test(sFin) ? sFin : `Sala ${sFin}`;
      return res.status(201).json({
        ok: true,
        mensaje: `Usuario '${resultado.paciente.nombre_paciente}' incorporado en Módulo ${resultado.paciente.numero_modulo} (${sLbl})${extraCap}.`,
        ...resultado
      });
    } catch (err) {
      return next(err);
    }
  },

  modificarMinuta(req, res, next) {
    try {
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
      const numeroCama =
        req.body.numero_cama !== undefined && req.body.numero_cama !== ''
          ? parsePositiveInt(req.body.numero_cama)
          : null;
      const idRegimen = parsePositiveInt(req.body.id_regimen_actual);
      const idSolido = parsePositiveInt(req.body.id_iddsi_solido);
      const idLiquido = parsePositiveInt(req.body.id_iddsi_liquido);
      const observacion = sanitizeText(req.body.observacion_alergias || '', 255);
      const motivoCambio = sanitizeText(req.body.motivo_cambio || '', 140);

      if (!idPaciente) {
        throw new AppError('El identificador del paciente es inválido.', 400);
      }

      if (!idRegimen || !idSolido || !idLiquido) {
        throw new AppError(
          'Debe seleccionar un Régimen y niveles IDDSI Sólido y Líquido válidos.',
          400
        );
      }

      const resultado = PacienteModel.actualizarMinuta(
        idPaciente,
        {
          nombre_paciente: nombrePaciente || null,
          numero_modulo: numeroModulo,
          sala,
          numero_cama: numeroCama,
          id_regimen_actual: idRegimen,
          id_iddsi_solido: idSolido,
          id_iddsi_liquido: idLiquido,
          observacion_alergias: observacion,
          motivo_cambio: motivoCambio
        },
        req.user.id_usuario
      );

      emitirActualizacionTiempoReal(req, resultado.evento, true);

      const sFin = resultado.paciente.sala || '1A';
      const sLbl = /^sala\b/i.test(sFin) ? sFin : `Sala ${sFin}`;
      return res.status(200).json({
        ok: true,
        mensaje: `Cambios guardados para ${resultado.paciente.nombre_paciente} (Módulo ${resultado.paciente.numero_modulo}, ${sLbl}).`,
        ...resultado
      });
    } catch (err) {
      return next(err);
    }
  },

  confirmarAlta(req, res, next) {
    try {
      const idPaciente = parsePositiveInt(req.params.id);
      const motivoAlta = sanitizeText(
        req.body.motivo_alta || 'Alta médica confirmada',
        180
      );

      if (!idPaciente) {
        throw new AppError('El identificador del paciente es inválido.', 400);
      }

      const resultado = PacienteModel.darAltaClinica(
        idPaciente,
        motivoAlta,
        req.user.id_usuario
      );

      emitirActualizacionTiempoReal(req, resultado.evento, true);

      return res.status(200).json({
        ok: true,
        mensaje: `Alta confirmada para ${resultado.evento.nombre_paciente}. Cama liberada y alerta enviada a Producción.`,
        ...resultado
      });
    } catch (err) {
      return next(err);
    }
  },

  restaurarCensoDemo(req, res, next) {
    try {
      const { resumen } = resetSeedData(false);
      emitirActualizacionTiempoReal(
        req,
        {
          id_historial: null,
          tipo_movimiento: 'MODIFICACION',
          nombre_paciente: 'Datos Base Restaurados',
          codigo_ficha: 'DEMO',
          numero_modulo: 1,
          numero_cama: 1,
          detalle_clinico: 'Se restauraron los Módulos 1, 3 y 4 a su escenario inicial (base 25 cupos c/u).'
        },
        false
      );

      return res.status(200).json({
        ok: true,
        mensaje: `Escenario base restaurado (${resumen.pacientesActivos} usuarios en Módulos 1, 3 y 4).`,
        resumen
      });
    } catch (err) {
      return next(err);
    }
  }
};

module.exports = pacienteController;
