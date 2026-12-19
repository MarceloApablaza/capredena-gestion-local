/**
 * @file models/PacienteModel.js
 * @description Gestiona los pacientes / usuarios de los Modulos 1, 3 y 4 de CAPREDENA Limache
 * con nombre completo, regimen dietoterapeutico, consistencias IDDSI (solido/liquido),
 * observaciones clinicas y expansion dinamica de cupos por modulo (base 25 editable).
 */

const { db, runInTransaction } = require('../config/database');
const CatalogoModel = require('./CatalogoModel');
const ModuloModel = require('./ModuloModel');
const TiempoComidaModel = require('./TiempoComidaModel');
const { AppError } = require('../middlewares/errorHandler');

function nowUtcSqlite() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

const stmtCensoActivo = db.prepare(`
  SELECT
    p.id_paciente,
    p.codigo_ficha,
    p.nombre_paciente,
    p.numero_modulo,
    p.sala,
    p.numero_cama,
    p.id_regimen_actual,
    r.nombre_regimen,
    r.restriccion_nutricional,
    p.id_iddsi_solido,
    sol.nivel_iddsi AS nivel_iddsi_solido,
    sol.nombre_oficial AS nombre_iddsi_solido,
    p.id_iddsi_liquido,
    liq.nivel_iddsi AS nivel_iddsi_liquido,
    liq.nombre_oficial AS nombre_iddsi_liquido,
    p.observacion_alergias,
    p.estado_hospitalizado,
    p.ultima_actualizacion,
    CASE
      WHEN sol.nivel_iddsi < 7 OR liq.nivel_iddsi > 0 THEN 1
      ELSE 0
    END AS tiene_disfagia
  FROM Pacientes p
  INNER JOIN Regimenes r ON r.id_regimen = p.id_regimen_actual
  INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = p.id_iddsi_solido
  INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = p.id_iddsi_liquido
  WHERE p.estado_hospitalizado = 1
  ORDER BY p.numero_modulo ASC, p.numero_cama ASC
`);

const stmtPacienteDetallePorId = db.prepare(`
  SELECT
    p.id_paciente,
    p.codigo_ficha,
    p.nombre_paciente,
    p.numero_modulo,
    p.sala,
    p.numero_cama,
    p.id_regimen_actual,
    r.nombre_regimen,
    p.id_iddsi_solido,
    sol.nivel_iddsi AS nivel_iddsi_solido,
    sol.nombre_oficial AS nombre_iddsi_solido,
    p.id_iddsi_liquido,
    liq.nivel_iddsi AS nivel_iddsi_liquido,
    liq.nombre_oficial AS nombre_iddsi_liquido,
    p.observacion_alergias,
    p.estado_hospitalizado,
    p.ultima_actualizacion
  FROM Pacientes p
  INNER JOIN Regimenes r ON r.id_regimen = p.id_regimen_actual
  INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = p.id_iddsi_solido
  INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = p.id_iddsi_liquido
  WHERE p.id_paciente = ?
`);

const stmtCamaOcupada = db.prepare(`
  SELECT id_paciente, codigo_ficha, nombre_paciente
  FROM Pacientes
  WHERE numero_modulo = ? AND numero_cama = ? AND estado_hospitalizado = 1
  LIMIT 1
`);

const stmtCamaOcupadaOtro = db.prepare(`
  SELECT id_paciente, codigo_ficha, nombre_paciente
  FROM Pacientes
  WHERE numero_modulo = ? AND numero_cama = ? AND estado_hospitalizado = 1 AND id_paciente != ?
  LIMIT 1
`);

const stmtFichaExistente = db.prepare(`
  SELECT id_paciente, estado_hospitalizado
  FROM Pacientes
  WHERE LOWER(codigo_ficha) = LOWER(?)
  LIMIT 1
`);

const stmtInsertPaciente = db.prepare(`
  INSERT INTO Pacientes (
    codigo_ficha, nombre_paciente, numero_modulo, sala, numero_cama,
    id_regimen_actual, id_iddsi_solido, id_iddsi_liquido,
    observacion_alergias, estado_hospitalizado, ultima_actualizacion
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
`);

const stmtUpdateMinutaPaciente = db.prepare(`
  UPDATE Pacientes
  SET nombre_paciente = ?,
      numero_modulo = ?,
      sala = ?,
      numero_cama = ?,
      id_regimen_actual = ?,
      id_iddsi_solido = ?,
      id_iddsi_liquido = ?,
      observacion_alergias = ?,
      ultima_actualizacion = ?
  WHERE id_paciente = ? AND estado_hospitalizado = 1
`);

const stmtAltaPaciente = db.prepare(`
  UPDATE Pacientes
  SET estado_hospitalizado = 0,
      ultima_actualizacion = ?
  WHERE id_paciente = ? AND estado_hospitalizado = 1
`);

const stmtInsertHistorial = db.prepare(`
  INSERT INTO Historial_Minutas (
    id_paciente, id_usuario_autor, id_regimen_asignado,
    id_iddsi_solido_asignado, id_iddsi_liquido_asignado,
    tipo_movimiento, detalle_clinico, fecha_hora_registro
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

function validarPrescripcionDietoterapeutica(idRegimen, idSolido, idLiquido) {
  const regimen = CatalogoModel.getRegimenById(idRegimen);
  if (!regimen) {
    throw new AppError('El régimen dietoterapéutico seleccionado no existe en el catálogo.', 400);
  }

  const solido = CatalogoModel.getConsistenciaById(idSolido);
  if (!solido || solido.aplica_a_tipo !== 'SOLIDO') {
    throw new AppError(
      'Incoherencia IDDSI: La consistencia sólida debe corresponder a SÓLIDO (Niveles 3 al 7).',
      400
    );
  }

  const liquido = CatalogoModel.getConsistenciaById(idLiquido);
  if (!liquido || liquido.aplica_a_tipo !== 'LIQUIDO') {
    throw new AppError(
      'Incoherencia IDDSI: La consistencia líquida debe corresponder a LÍQUIDO (Niveles 0 al 4).',
      400
    );
  }

  return { regimen, solido, liquido };
}

function generarSiguienteCodigoFicha() {
  const total = db.prepare('SELECT COUNT(*) AS total FROM Pacientes').get().total || 0;
  let correlativo = total + 1;
  let codigo = `USR-${String(correlativo).padStart(3, '0')}`;
  while (stmtFichaExistente.get(codigo)) {
    correlativo++;
    codigo = `USR-${String(correlativo).padStart(3, '0')}`;
  }
  return codigo;
}

function formatSalaTexto(sala) {
  const s = String(sala || '').trim();
  if (!s) return 'Sala 1A';
  return /^sala\b/i.test(s) ? s : `Sala ${s}`;
}

const PacienteModel = {
  getCensoCompletoConDisponibilidad() {
    const pacientes = stmtCensoActivo.all();
    const modulos = ModuloModel.listarModulos();

    const camasLibresPorModulo = {};
    let totalCapacidad = 0;
    let totalCamasLibres = 0;

    modulos.forEach((m) => {
      camasLibresPorModulo[m.numero_modulo] = m.camas_libres_lista;
      totalCapacidad += m.capacidad_maxima;
      totalCamasLibres += m.camas_libres;
    });

    const codigoSugerido = generarSiguienteCodigoFicha();

    return {
      total_activos: pacientes.length,
      total_camas_institucionales: totalCapacidad,
      total_camas_libres: totalCamasLibres,
      codigo_ficha_sugerido: codigoSugerido,
      modulos,
      camas_libres_por_modulo: camasLibresPorModulo,
      catalogos: {
        regimenes: CatalogoModel.getRegimenes(),
        consistencias_iddsi: CatalogoModel.getConsistenciasIddsi()
      },
      pacientes
    };
  },

  /**
   * Crea un nuevo paciente / usuario en Modulo 1, 3 o 4.
   * Si el modulo alcanzo su capacidad (ej: 25/25) y expandir_si_lleno es true (o si se indica
   * una cama > capacidad_maxima), expande automaticamente la capacidad del modulo en 1 cupo.
   */
  crearIngreso(datos, idUsuarioAutor) {
    return runInTransaction(() => {
      const {
        nombre_paciente,
        numero_modulo,
        sala = 'Sala 1',
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido,
        observacion_alergias,
        expandir_si_lleno = true
      } = datos;

      const moduloInfo = ModuloModel.getModulo(numero_modulo);
      if (!moduloInfo) {
        throw new AppError(
          'Módulo inválido: CAPREDENA Limache cuenta con Módulo 1, Módulo 3 y Módulo 4.',
          400
        );
      }

      let numeroCama = datos.numero_cama;
      let capacidadExpandida = false;

      // Si no se especifico cama, toma la primera libre o expande el modulo (+1 cupo)
      if (!numeroCama) {
        const modConLibres = ModuloModel.listarModulos().find(
          (m) => m.numero_modulo === numero_modulo
        );
        if (modConLibres.camas_libres_lista.length > 0) {
          numeroCama = modConLibres.camas_libres_lista[0];
        } else if (expandir_si_lleno) {
          numeroCama = moduloInfo.capacidad_maxima + 1;
          ModuloModel.expandirCapacidadInterna(numero_modulo, numeroCama);
          capacidadExpandida = true;
        } else {
          throw new AppError(
            `${moduloInfo.nombre_modulo} alcanzó su capacidad máxima (${moduloInfo.capacidad_maxima}). Amplíe la capacidad para agregar más usuarios.`,
            409
          );
        }
      } else if (numeroCama > moduloInfo.capacidad_maxima) {
        if (expandir_si_lleno) {
          ModuloModel.expandirCapacidadInterna(numero_modulo, numeroCama);
          capacidadExpandida = true;
        } else {
          throw new AppError(
            `La Cama ${numeroCama} excede la capacidad actual de ${moduloInfo.nombre_modulo} (${moduloInfo.capacidad_maxima} cupos).`,
            400
          );
        }
      }

      const ocupante = stmtCamaOcupada.get(numero_modulo, numeroCama);
      if (ocupante) {
        throw new AppError(
          `Conflicto de ubicación: ${moduloInfo.nombre_modulo}, Cama ${numeroCama} ya está ocupada por ${ocupante.nombre_paciente}.`,
          409
        );
      }

      const codigoFicha = datos.codigo_ficha || generarSiguienteCodigoFicha();
      const fichaPrevia = stmtFichaExistente.get(codigoFicha);
      if (fichaPrevia) {
        throw new AppError(
          `El código de ficha '${codigoFicha}' ya se encuentra registrado en el sistema.`,
          409
        );
      }

      const { regimen, solido, liquido } = validarPrescripcionDietoterapeutica(
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido
      );

      const salaFinal = sala && String(sala).trim() ? String(sala).trim() : '1A';
      const salaLabel = formatSalaTexto(salaFinal);
      const timestamp = nowUtcSqlite();
      const resultadoInsert = stmtInsertPaciente.run(
        codigoFicha,
        nombre_paciente,
        numero_modulo,
        salaFinal,
        numeroCama,
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido,
        observacion_alergias,
        timestamp
      );

      const idPaciente = Number(resultadoInsert.lastInsertRowid);

      // Inicializar los 7 tiempos de comida para el nuevo paciente
      TiempoComidaModel.inicializarParaPaciente(idPaciente, {
        id_regimen: id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido,
        nivel_solido: solido.nivel_iddsi,
        nivel_liquido: liquido.nivel_iddsi,
        observacion: observacion_alergias
      });
      const detalleClinico =
        `Nuevo usuario en Módulo ${numero_modulo}, ${salaLabel}: ${nombre_paciente} | ` +
        `${regimen.nombre_regimen} | Sólidos: IDDSI ${solido.nivel_iddsi} | Líquidos: IDDSI ${liquido.nivel_iddsi}` +
        (observacion_alergias ? ` | Obs: ${observacion_alergias}` : '');

      const histInfo = stmtInsertHistorial.run(
        idPaciente,
        idUsuarioAutor,
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido,
        'INGRESO',
        detalleClinico.slice(0, 255),
        timestamp
      );

      const pacienteCreado = stmtPacienteDetallePorId.get(idPaciente);
      return {
        paciente: pacienteCreado,
        capacidad_expandida: capacidadExpandida,
        evento: {
          id_historial: Number(histInfo.lastInsertRowid),
          tipo_movimiento: 'INGRESO',
          id_paciente: pacienteCreado.id_paciente,
          codigo_ficha: pacienteCreado.codigo_ficha,
          nombre_paciente: pacienteCreado.nombre_paciente,
          numero_modulo: pacienteCreado.numero_modulo,
          sala: pacienteCreado.sala,
          numero_cama: pacienteCreado.numero_cama,
          nombre_regimen: pacienteCreado.nombre_regimen,
          nivel_iddsi_solido: pacienteCreado.nivel_iddsi_solido,
          nombre_iddsi_solido: pacienteCreado.nombre_iddsi_solido,
          nivel_iddsi_liquido: pacienteCreado.nivel_iddsi_liquido,
          nombre_iddsi_liquido: pacienteCreado.nombre_iddsi_liquido,
          observacion_alergias: pacienteCreado.observacion_alergias,
          detalle_clinico: detalleClinico.slice(0, 255),
          fecha_hora_registro: timestamp
        }
      };
    });
  },

  /**
   * Actualiza datos del paciente (nombre, ubicacion modulo/cama, regimen, IDDSI, observacion).
   */
  actualizarMinuta(idPaciente, datos, idUsuarioAutor) {
    return runInTransaction(() => {
      const actual = stmtPacienteDetallePorId.get(idPaciente);
      if (!actual) {
        throw new AppError('El usuario/paciente indicado no existe.', 404);
      }
      if (!actual.estado_hospitalizado) {
        throw new AppError(
          `No es posible modificar a ${actual.nombre_paciente} porque ya cuenta con alta clínica.`,
          409
        );
      }

      const nombreFinal = datos.nombre_paciente || actual.nombre_paciente;
      const moduloFinal = datos.numero_modulo || actual.numero_modulo;
      const salaFinal =
        datos.sala !== undefined && datos.sala !== null && String(datos.sala).trim() !== ''
          ? String(datos.sala).trim()
          : actual.sala || '1A';

      const moduloInfo = ModuloModel.getModulo(moduloFinal);
      if (!moduloInfo) {
        throw new AppError('Módulo destino inválido (solo Módulo 1, Módulo 3 o Módulo 4).', 400);
      }

      // Gestion automatica del cupo interno (numero_cama): si cambia de modulo, busca primer cupo libre o expande
      let camaFinal = datos.numero_cama || actual.numero_cama;
      if (moduloFinal !== actual.numero_modulo && !datos.numero_cama) {
        const modConLibres = ModuloModel.listarModulos().find(
          (m) => m.numero_modulo === moduloFinal
        );
        if (modConLibres && modConLibres.camas_libres_lista.length > 0) {
          camaFinal = modConLibres.camas_libres_lista[0];
        } else {
          camaFinal = moduloInfo.capacidad_maxima + 1;
          ModuloModel.expandirCapacidadInterna(moduloFinal, camaFinal);
        }
      } else if (camaFinal > moduloInfo.capacidad_maxima) {
        ModuloModel.expandirCapacidadInterna(moduloFinal, camaFinal);
      }

      const ocupanteOtro = stmtCamaOcupadaOtro.get(moduloFinal, camaFinal, idPaciente);
      if (ocupanteOtro) {
        // Si colisiona cupo interno al cambiar de modulo, asigna automaticamente siguiente cupo libre
        const modConLibres = ModuloModel.listarModulos().find(
          (m) => m.numero_modulo === moduloFinal
        );
        if (modConLibres && modConLibres.camas_libres_lista.length > 0) {
          camaFinal = modConLibres.camas_libres_lista[0];
        } else {
          camaFinal = moduloInfo.capacidad_maxima + 1;
          ModuloModel.expandirCapacidadInterna(moduloFinal, camaFinal);
        }
      }

      const {
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido,
        observacion_alergias,
        motivo_cambio
      } = datos;

      const { regimen, solido, liquido } = validarPrescripcionDietoterapeutica(
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido
      );

      const timestamp = nowUtcSqlite();
      stmtUpdateMinutaPaciente.run(
        nombreFinal,
        moduloFinal,
        salaFinal,
        camaFinal,
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido,
        observacion_alergias,
        timestamp,
        idPaciente
      );

      const salaLabel = formatSalaTexto(salaFinal);
      const resumenAutomatico =
        `Cambio en ${nombreFinal} (Módulo ${moduloFinal}, ${salaLabel}): ` +
        `${regimen.nombre_regimen} | Sólidos: IDDSI ${solido.nivel_iddsi} | Líquidos: IDDSI ${liquido.nivel_iddsi}` +
        (observacion_alergias ? ` | Obs: ${observacion_alergias}` : '');

      const detalleFinal = motivo_cambio
        ? `${motivo_cambio} — ${resumenAutomatico}`
        : resumenAutomatico;

      const histInfo = stmtInsertHistorial.run(
        idPaciente,
        idUsuarioAutor,
        id_regimen_actual,
        id_iddsi_solido,
        id_iddsi_liquido,
        'MODIFICACION',
        detalleFinal.slice(0, 255),
        timestamp
      );

      const pacienteActualizado = stmtPacienteDetallePorId.get(idPaciente);
      return {
        paciente: pacienteActualizado,
        evento: {
          id_historial: Number(histInfo.lastInsertRowid),
          tipo_movimiento: 'MODIFICACION',
          id_paciente: pacienteActualizado.id_paciente,
          codigo_ficha: pacienteActualizado.codigo_ficha,
          nombre_paciente: pacienteActualizado.nombre_paciente,
          numero_modulo: pacienteActualizado.numero_modulo,
          sala: pacienteActualizado.sala,
          numero_cama: pacienteActualizado.numero_cama,
          nombre_regimen: pacienteActualizado.nombre_regimen,
          nivel_iddsi_solido: pacienteActualizado.nivel_iddsi_solido,
          nombre_iddsi_solido: pacienteActualizado.nombre_iddsi_solido,
          nivel_iddsi_liquido: pacienteActualizado.nivel_iddsi_liquido,
          nombre_iddsi_liquido: pacienteActualizado.nombre_iddsi_liquido,
          observacion_alergias: pacienteActualizado.observacion_alergias,
          detalle_clinico: detalleFinal.slice(0, 255),
          fecha_hora_registro: timestamp
        }
      };
    });
  },

  darAltaClinica(idPaciente, motivoAlta, idUsuarioAutor) {
    return runInTransaction(() => {
      const actual = stmtPacienteDetallePorId.get(idPaciente);
      if (!actual) {
        throw new AppError('El usuario/paciente indicado no existe.', 404);
      }
      if (!actual.estado_hospitalizado) {
        throw new AppError(
          `${actual.nombre_paciente} ya registra alta clínica previa.`,
          409
        );
      }

      const timestamp = nowUtcSqlite();
      stmtAltaPaciente.run(timestamp, idPaciente);

      const detalleAlta =
        `${motivoAlta} — ${actual.nombre_paciente} (Módulo ${actual.numero_modulo}, ${formatSalaTexto(actual.sala)}). Suspender bandeja.`;

      const histInfo = stmtInsertHistorial.run(
        idPaciente,
        idUsuarioAutor,
        actual.id_regimen_actual,
        actual.id_iddsi_solido,
        actual.id_iddsi_liquido,
        'ALTA',
        detalleAlta.slice(0, 255),
        timestamp
      );

      const pacienteEgresado = stmtPacienteDetallePorId.get(idPaciente);
      return {
        paciente: pacienteEgresado,
        evento: {
          id_historial: Number(histInfo.lastInsertRowid),
          tipo_movimiento: 'ALTA',
          id_paciente: actual.id_paciente,
          codigo_ficha: actual.codigo_ficha,
          nombre_paciente: actual.nombre_paciente,
          numero_modulo: actual.numero_modulo,
          sala: actual.sala,
          numero_cama: actual.numero_cama,
          nombre_regimen: actual.nombre_regimen,
          nivel_iddsi_solido: actual.nivel_iddsi_solido,
          nombre_iddsi_solido: actual.nombre_iddsi_solido,
          nivel_iddsi_liquido: actual.nivel_iddsi_liquido,
          nombre_iddsi_liquido: actual.nombre_iddsi_liquido,
          observacion_alergias: actual.observacion_alergias,
          detalle_clinico: detalleAlta.slice(0, 255),
          fecha_hora_registro: timestamp
        }
      };
    });
  }
};

module.exports = PacienteModel;
