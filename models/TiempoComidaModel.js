/**
 * @file models/TiempoComidaModel.js
 * @description Gestiona los 7 Tiempos de Comida en orden estricto:
 *   Desayuno -> Hidratación -> Colación AM -> Almuerzo -> Once -> Cena -> Colación PM
 * con rango horario configurable en Hora Oficial de Chile (America/Santiago) para
 * la pantalla de Producción, sincronización exclusiva de Hidratación + Colación AM
 * a la par en TV, e información clínica independiente por paciente y tiempo de comida.
 */

const { db, runInTransaction } = require('../config/database');
const AlertaModel = require('./AlertaModel');
const CatalogoModel = require('./CatalogoModel');
const ModuloModel = require('./ModuloModel');
const { AppError } = require('../middlewares/errorHandler');

const HORA_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const TIEMPOS_BASE = [
  { codigo: 'DESAYUNO', nombre: 'Desayuno', orden: 1, inicio: '06:30', fin: '09:30' },
  { codigo: 'HIDRATACION', nombre: 'Hidratación', orden: 2, inicio: '09:30', fin: '11:30' },
  { codigo: 'COLACION_AM', nombre: 'Colación AM', orden: 3, inicio: '09:30', fin: '11:30' },
  { codigo: 'ALMUERZO', nombre: 'Almuerzo', orden: 4, inicio: '11:30', fin: '15:00' },
  { codigo: 'ONCE', nombre: 'Once', orden: 5, inicio: '15:00', fin: '18:00' },
  { codigo: 'CENA', nombre: 'Cena', orden: 6, inicio: '18:00', fin: '21:00' },
  { codigo: 'COLACION_PM', nombre: 'Colación PM', orden: 7, inicio: '21:00', fin: '06:30' }
];

const CODIGOS_VALIDOS = new Set(TIEMPOS_BASE.map((t) => t.codigo));

function nowUtcSqlite() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function formatSalaTexto(sala) {
  const s = String(sala || '').trim();
  if (!s) return 'Sala 1A';
  return /^sala\b/i.test(s) ? s : `Sala ${s}`;
}

/**
 * Evalua si una hora actual ('HH:MM') cae dentro del rango [horaInicio, horaFin).
 * Soporta rangos que cruzan medianoche (ej: 21:00 a 06:30).
 */
function horaEnRango(horaActual, horaInicio, horaFin) {
  if (!horaActual || !horaInicio || !horaFin) return false;
  if (horaInicio === horaFin) return true;
  if (horaInicio < horaFin) {
    return horaActual >= horaInicio && horaActual < horaFin;
  }
  // Cruza medianoche (ej: 21:00 -> 06:30)
  return horaActual >= horaInicio || horaActual < horaFin;
}

/**
 * Sugiere una preparacion/indicacion inicial realista segun tiempo de comida y nivel IDDSI.
 */
function detalleInicialPorTiempo(codigoTiempo, nivelSolido, nivelLiquido) {
  switch (codigoTiempo) {
    case 'DESAYUNO':
      return nivelSolido <= 4
        ? 'Leche con cereal procesado / papilla desayuno'
        : 'Té o leche descremada + pan blando';
    case 'HIDRATACION':
      if (nivelLiquido === 2) return 'Agua / jugo sin azúcar 200 ml + 2.4g espesante';
      if (nivelLiquido >= 3) return 'Líquido espesado en cuchara (200 ml)';
      if (nivelLiquido === 1) return 'Agua / infusión ligeramente espesa (200 ml)';
      return 'Agua o jugo sin azúcar (200 ml)';
    case 'COLACION_AM':
      if (nivelSolido <= 4) return 'Compota de fruta homogénea sin azúcar';
      if (nivelSolido === 5) return 'Fruta cocida picada fina / yogurt';
      return 'Yogurt descremado o fruta natural';
    case 'ALMUERZO':
      return nivelSolido <= 4
        ? 'Plato principal en papilla homogénea + postre suave'
        : 'Plato principal según régimen + ensalada y postre';
    case 'ONCE':
      return nivelSolido <= 4
        ? 'Leche tibia + galleta remojada / papilla once'
        : 'Té o leche + pan blando según régimen';
    case 'CENA':
      return nivelSolido <= 4
        ? 'Crema / papilla homogénea de cena + postre'
        : 'Plato principal de cena según régimen + postre';
    case 'COLACION_PM':
      return nivelSolido <= 4
        ? 'Jalea sin azúcar / leche tibia espesada'
        : 'Jalea sin azúcar o leche descremada tibia';
    default:
      return '';
  }
}

const stmtInsertTiempo = db.prepare(`
  INSERT OR IGNORE INTO Tiempos_Comida (codigo_tiempo, nombre_tiempo, orden_visual, hora_inicio, hora_fin, activo)
  VALUES (?, ?, ?, ?, ?, 1)
`);

const stmtListarTiempos = db.prepare(`
  SELECT codigo_tiempo, nombre_tiempo, orden_visual, hora_inicio, hora_fin, activo, ultima_actualizacion
  FROM Tiempos_Comida
  ORDER BY orden_visual ASC
`);

const stmtGetTiempo = db.prepare(`
  SELECT codigo_tiempo, nombre_tiempo, orden_visual, hora_inicio, hora_fin, activo, ultima_actualizacion
  FROM Tiempos_Comida
  WHERE codigo_tiempo = ?
  LIMIT 1
`);

const stmtUpdateHorario = db.prepare(`
  UPDATE Tiempos_Comida
  SET hora_inicio = ?, hora_fin = ?, ultima_actualizacion = ?
  WHERE codigo_tiempo = ?
`);

const stmtInsertPacienteTiempo = db.prepare(`
  INSERT OR IGNORE INTO Pacientes_Tiempos_Comida (
    id_paciente, codigo_tiempo, recibe, id_regimen,
    id_iddsi_solido, id_iddsi_liquido, detalle_preparacion, observacion, ultima_actualizacion
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const stmtPacientesSinTiempos = db.prepare(`
  SELECT
    p.id_paciente,
    p.id_regimen_actual,
    p.id_iddsi_solido,
    p.id_iddsi_liquido,
    p.observacion_alergias,
    sol.nivel_iddsi AS nivel_solido,
    liq.nivel_iddsi AS nivel_liquido
  FROM Pacientes p
  INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = p.id_iddsi_solido
  INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = p.id_iddsi_liquido
  WHERE (SELECT COUNT(*) FROM Pacientes_Tiempos_Comida pt WHERE pt.id_paciente = p.id_paciente) < 7
`);

const stmtPacientesPorTiempo = db.prepare(`
  SELECT
    p.id_paciente,
    p.codigo_ficha,
    p.nombre_paciente,
    p.numero_modulo,
    p.sala,
    p.numero_cama,
    pt.codigo_tiempo,
    pt.recibe,
    pt.id_regimen AS id_regimen_actual,
    r.nombre_regimen,
    pt.id_iddsi_solido,
    sol.nivel_iddsi AS nivel_iddsi_solido,
    sol.nombre_oficial AS nombre_iddsi_solido,
    pt.id_iddsi_liquido,
    liq.nivel_iddsi AS nivel_iddsi_liquido,
    liq.nombre_oficial AS nombre_iddsi_liquido,
    pt.detalle_preparacion,
    pt.observacion AS observacion_alergias,
    pt.ultima_actualizacion,
    CASE
      WHEN sol.nivel_iddsi < 7 OR liq.nivel_iddsi > 0 THEN 1
      ELSE 0
    END AS tiene_disfagia
  FROM Pacientes p
  INNER JOIN Pacientes_Tiempos_Comida pt
    ON pt.id_paciente = p.id_paciente AND pt.codigo_tiempo = ?
  INNER JOIN Regimenes r ON r.id_regimen = pt.id_regimen
  INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = pt.id_iddsi_solido
  INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = pt.id_iddsi_liquido
  WHERE p.estado_hospitalizado = 1
  ORDER BY p.numero_modulo ASC, p.numero_cama ASC
`);

const stmtGetPacienteBase = db.prepare(`
  SELECT id_paciente, codigo_ficha, nombre_paciente, numero_modulo, sala, numero_cama, estado_hospitalizado
  FROM Pacientes
  WHERE id_paciente = ?
  LIMIT 1
`);

const stmtCamaOcupadaOtro = db.prepare(`
  SELECT id_paciente FROM Pacientes
  WHERE numero_modulo = ? AND numero_cama = ? AND estado_hospitalizado = 1 AND id_paciente != ?
  LIMIT 1
`);

const stmtUpdatePacienteIdentidad = db.prepare(`
  UPDATE Pacientes
  SET nombre_paciente = ?, numero_modulo = ?, sala = ?, numero_cama = ?, ultima_actualizacion = ?
  WHERE id_paciente = ?
`);

const stmtUpdatePacienteTiempo = db.prepare(`
  UPDATE Pacientes_Tiempos_Comida
  SET recibe = ?,
      id_regimen = ?,
      id_iddsi_solido = ?,
      id_iddsi_liquido = ?,
      detalle_preparacion = ?,
      observacion = ?,
      ultima_actualizacion = ?
  WHERE id_paciente = ? AND codigo_tiempo = ?
`);

const stmtInsertHistorial = db.prepare(`
  INSERT INTO Historial_Minutas (
    id_paciente, id_usuario_autor, id_regimen_asignado,
    id_iddsi_solido_asignado, id_iddsi_liquido_asignado,
    tipo_movimiento, detalle_clinico, fecha_hora_registro
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const TiempoComidaModel = {
  TIEMPOS_BASE,

  /**
   * Garantiza que existan los 7 tiempos de comida y que cada paciente tenga
   * sus 7 registros independientes inicializados en Pacientes_Tiempos_Comida.
   */
  ensureTiemposYDatosPacientes() {
    runInTransaction(() => {
      for (const t of TIEMPOS_BASE) {
        stmtInsertTiempo.run(t.codigo, t.nombre, t.orden, t.inicio, t.fin);
      }

      const pendientes = stmtPacientesSinTiempos.all();
      if (pendientes.length > 0) {
        const ts = nowUtcSqlite();
        for (const p of pendientes) {
          for (const t of TIEMPOS_BASE) {
            const detalle = detalleInicialPorTiempo(t.codigo, p.nivel_solido, p.nivel_liquido);
            stmtInsertPacienteTiempo.run(
              p.id_paciente,
              t.codigo,
              1,
              p.id_regimen_actual,
              p.id_iddsi_solido,
              p.id_iddsi_liquido,
              detalle,
              p.observacion_alergias || '',
              ts
            );
          }
        }
      }
    });
  },

  /**
   * Inicializa los 7 tiempos de comida para un paciente recien creado (dentro de transaccion).
   */
  inicializarParaPaciente(idPaciente, { id_regimen, id_iddsi_solido, id_iddsi_liquido, nivel_solido, nivel_liquido, observacion }) {
    const ts = nowUtcSqlite();
    for (const t of TIEMPOS_BASE) {
      stmtInsertTiempo.run(t.codigo, t.nombre, t.orden, t.inicio, t.fin);
      const detalle = detalleInicialPorTiempo(t.codigo, nivel_solido, nivel_liquido);
      stmtInsertPacienteTiempo.run(
        idPaciente,
        t.codigo,
        1,
        id_regimen,
        id_iddsi_solido,
        id_iddsi_liquido,
        detalle,
        observacion || '',
        ts
      );
    }
  },

  /**
   * Determina que tiempo(s) de comida corresponden mostrar en la pantalla de Produccion
   * segun la hora oficial de Chile (America/Santiago).
   * Regla exclusiva: HIDRATACION y COLACION_AM siempre se muestran a la par en TV.
   */
  obtenerTiemposActivosTV() {
    TiempoComidaModel.ensureTiemposYDatosPacientes();
    const ahora = AlertaModel.getAhoraChile();
    const todos = stmtListarTiempos.all();

    const coincidentes = todos.filter(
      (t) => t.activo === 1 && horaEnRango(ahora.hora, t.hora_inicio, t.hora_fin)
    );

    if (coincidentes.length === 0) {
      // Respaldo limpio: si no coincide ningun rango exacto, toma el primero activo
      const fallback = todos[0];
      return {
        hora_chile: ahora.hora,
        modo_par: false,
        clave_activa: fallback ? fallback.codigo_tiempo : 'DESAYUNO',
        etiqueta: fallback ? fallback.nombre_tiempo : 'Desayuno',
        rango_horario: fallback ? `${fallback.hora_inicio} – ${fallback.hora_fin}` : '--',
        codigos_activos: fallback ? [fallback.codigo_tiempo] : [],
        tiempos: fallback ? [fallback] : []
      };
    }

    // Si hay solapamiento (ej. al ajustar horarios), priorizamos el mas recientemente editado
    coincidentes.sort((a, b) => {
      const cmpTs = String(b.ultima_actualizacion || '').localeCompare(
        String(a.ultima_actualizacion || '')
      );
      if (cmpTs !== 0) return cmpTs;
      return a.orden_visual - b.orden_visual;
    });

    const ganador = coincidentes[0];

    // Regla exclusiva: Hidratacion y Colacion AM SIEMPRE salen a la par en Produccion
    if (ganador.codigo_tiempo === 'HIDRATACION' || ganador.codigo_tiempo === 'COLACION_AM') {
      const hid = todos.find((t) => t.codigo_tiempo === 'HIDRATACION');
      const col = todos.find((t) => t.codigo_tiempo === 'COLACION_AM');
      return {
        hora_chile: ahora.hora,
        modo_par: true,
        clave_activa: 'HIDRATACION+COLACION_AM',
        etiqueta: 'Hidratación + Colación AM',
        rango_horario: `${hid.hora_inicio} – ${hid.hora_fin}`,
        codigos_activos: ['HIDRATACION', 'COLACION_AM'],
        tiempos: [hid, col]
      };
    }

    return {
      hora_chile: ahora.hora,
      modo_par: false,
      clave_activa: ganador.codigo_tiempo,
      etiqueta: ganador.nombre_tiempo,
      rango_horario: `${ganador.hora_inicio} – ${ganador.hora_fin}`,
      codigos_activos: [ganador.codigo_tiempo],
      tiempos: [ganador]
    };
  },

  /**
   * Lista los 7 tiempos de comida en orden estricto indicando cuales estan activos ahora en TV.
   */
  listarTiemposComida() {
    TiempoComidaModel.ensureTiemposYDatosPacientes();
    const activoTv = TiempoComidaModel.obtenerTiemposActivosTV();
    const activosSet = new Set(activoTv.codigos_activos);

    const tiempos = stmtListarTiempos.all().map((t) => ({
      ...t,
      en_pantalla_ahora: activosSet.has(t.codigo_tiempo),
      es_pareado_tv: t.codigo_tiempo === 'HIDRATACION' || t.codigo_tiempo === 'COLACION_AM'
    }));

    return {
      hora_chile: AlertaModel.getAhoraChile(),
      activo_tv: activoTv,
      tiempos
    };
  },

  /**
   * Actualiza el rango horario de visualizacion en TV para un tiempo de comida.
   * Si se edita HIDRATACION o COLACION_AM, sincroniza automaticamente ambos para que
   * siempre aparezcan a la par en la pantalla de Produccion.
   */
  actualizarHorarioTiempo(codigoTiempo, horaInicio, horaFin) {
    TiempoComidaModel.ensureTiemposYDatosPacientes();
    const cod = String(codigoTiempo || '').toUpperCase();
    if (!CODIGOS_VALIDOS.has(cod)) {
      throw new AppError('Tiempo de comida inválido.', 400);
    }
    if (!HORA_REGEX.test(horaInicio) || !HORA_REGEX.test(horaFin)) {
      throw new AppError('Formato de hora inválido. Use formato 24h HH:MM (ej: 09:30).', 400);
    }
    if (horaInicio === horaFin) {
      throw new AppError('La hora de inicio y la hora de término no pueden ser idénticas.', 400);
    }

    const ts = nowUtcSqlite();
    const esPareado = cod === 'HIDRATACION' || cod === 'COLACION_AM';

    runInTransaction(() => {
      if (esPareado) {
        stmtUpdateHorario.run(horaInicio, horaFin, ts, 'HIDRATACION');
        stmtUpdateHorario.run(horaInicio, horaFin, ts, 'COLACION_AM');
      } else {
        stmtUpdateHorario.run(horaInicio, horaFin, ts, cod);
      }
    });

    const actualizado = stmtGetTiempo.get(cod);
    return {
      tiempo: actualizado,
      sincronizado_par: esPareado,
      ...TiempoComidaModel.listarTiemposComida()
    };
  },

  /**
   * Obtiene todos los pacientes activos con su configuracion especifica para un tiempo de comida.
   */
  obtenerPacientesPorTiempo(codigoTiempo) {
    TiempoComidaModel.ensureTiemposYDatosPacientes();
    const cod = String(codigoTiempo || 'DESAYUNO').toUpperCase();
    if (!CODIGOS_VALIDOS.has(cod)) {
      throw new AppError('Tiempo de comida inválido.', 400);
    }
    return stmtPacientesPorTiempo.all(cod);
  },

  /**
   * Actualiza manualmente la informacion de un paciente para un tiempo de comida especifico
   * (incluyendo Modulo, Sala, Nombre, Recibe, Regimen, IDDSI Solido/Liquido, Preparacion y Observacion).
   */
  actualizarPacienteEnTiempo(idPaciente, codigoTiempo, datos, idUsuarioAutor) {
    TiempoComidaModel.ensureTiemposYDatosPacientes();
    const cod = String(codigoTiempo || '').toUpperCase();
    if (!CODIGOS_VALIDOS.has(cod)) {
      throw new AppError('Tiempo de comida inválido.', 400);
    }

    return runInTransaction(() => {
      const actual = stmtGetPacienteBase.get(idPaciente);
      if (!actual || !actual.estado_hospitalizado) {
        throw new AppError('El paciente indicado no existe o ya cuenta con alta clínica.', 404);
      }

      const tiempoInfo = stmtGetTiempo.get(cod);
      const regimen = CatalogoModel.getRegimenById(datos.id_regimen_actual);
      if (!regimen) throw new AppError('Régimen dietoterapéutico inválido.', 400);

      const solido = CatalogoModel.getConsistenciaById(datos.id_iddsi_solido);
      if (!solido || solido.aplica_a_tipo !== 'SOLIDO') {
        throw new AppError('Consistencia IDDSI sólida inválida.', 400);
      }

      const liquido = CatalogoModel.getConsistenciaById(datos.id_iddsi_liquido);
      if (!liquido || liquido.aplica_a_tipo !== 'LIQUIDO') {
        throw new AppError('Consistencia IDDSI líquida inválida.', 400);
      }

      const nombreFinal = datos.nombre_paciente || actual.nombre_paciente;
      const moduloFinal = datos.numero_modulo || actual.numero_modulo;
      const salaFinal =
        datos.sala !== undefined && String(datos.sala).trim() !== ''
          ? String(datos.sala).trim()
          : actual.sala || '1A';

      const moduloInfo = ModuloModel.getModulo(moduloFinal);
      if (!moduloInfo) {
        throw new AppError('Módulo destino inválido (solo Módulo 1, Módulo 3 o Módulo 4).', 400);
      }

      let camaFinal = actual.numero_cama;
      if (moduloFinal !== actual.numero_modulo) {
        const modConLibres = ModuloModel.listarModulos().find(
          (m) => m.numero_modulo === moduloFinal
        );
        if (modConLibres && modConLibres.camas_libres_lista.length > 0) {
          camaFinal = modConLibres.camas_libres_lista[0];
        } else {
          camaFinal = moduloInfo.capacidad_maxima + 1;
          ModuloModel.expandirCapacidadInterna(moduloFinal, camaFinal);
        }
      } else if (stmtCamaOcupadaOtro.get(moduloFinal, camaFinal, idPaciente)) {
        const modConLibres = ModuloModel.listarModulos().find(
          (m) => m.numero_modulo === moduloFinal
        );
        camaFinal =
          modConLibres && modConLibres.camas_libres_lista.length > 0
            ? modConLibres.camas_libres_lista[0]
            : moduloInfo.capacidad_maxima + 1;
        if (camaFinal > moduloInfo.capacidad_maxima) {
          ModuloModel.expandirCapacidadInterna(moduloFinal, camaFinal);
        }
      }

      const ts = nowUtcSqlite();
      stmtUpdatePacienteIdentidad.run(
        nombreFinal,
        moduloFinal,
        salaFinal,
        camaFinal,
        ts,
        idPaciente
      );

      const recibeVal = datos.recibe === undefined ? 1 : datos.recibe ? 1 : 0;
      const detallePrep = datos.detalle_preparacion !== undefined ? datos.detalle_preparacion : '';
      const obsVal = datos.observacion_alergias !== undefined ? datos.observacion_alergias : '';

      stmtUpdatePacienteTiempo.run(
        recibeVal,
        datos.id_regimen_actual,
        datos.id_iddsi_solido,
        datos.id_iddsi_liquido,
        detallePrep,
        obsVal,
        ts,
        idPaciente,
        cod
      );

      const salaLabel = formatSalaTexto(salaFinal);
      const detalleHist =
        `[${tiempoInfo.nombre_tiempo}] ${nombreFinal} (Módulo ${moduloFinal}, ${salaLabel}): ` +
        (recibeVal ? '' : 'NO RECIBE • ') +
        `${regimen.nombre_regimen}` +
        (detallePrep ? ` (${detallePrep})` : '') +
        ` | Sólidos IDDSI ${solido.nivel_iddsi} | Líquidos IDDSI ${liquido.nivel_iddsi}` +
        (obsVal ? ` | Obs: ${obsVal}` : '');

      const histInfo = stmtInsertHistorial.run(
        idPaciente,
        idUsuarioAutor,
        datos.id_regimen_actual,
        datos.id_iddsi_solido,
        datos.id_iddsi_liquido,
        'MODIFICACION',
        detalleHist.slice(0, 255),
        ts
      );

      return {
        paciente: {
          id_paciente: idPaciente,
          codigo_ficha: actual.codigo_ficha,
          nombre_paciente: nombreFinal,
          numero_modulo: moduloFinal,
          sala: salaFinal,
          numero_cama: camaFinal,
          codigo_tiempo: cod,
          nombre_tiempo: tiempoInfo.nombre_tiempo,
          recibe: recibeVal,
          nombre_regimen: regimen.nombre_regimen,
          nivel_iddsi_solido: solido.nivel_iddsi,
          nombre_iddsi_solido: solido.nombre_oficial,
          nivel_iddsi_liquido: liquido.nivel_iddsi,
          nombre_iddsi_liquido: liquido.nombre_oficial,
          detalle_preparacion: detallePrep,
          observacion_alergias: obsVal
        },
        evento: {
          id_historial: Number(histInfo.lastInsertRowid),
          tipo_movimiento: 'MODIFICACION',
          codigo_tiempo: cod,
          nombre_tiempo: tiempoInfo.nombre_tiempo,
          id_paciente: idPaciente,
          codigo_ficha: actual.codigo_ficha,
          nombre_paciente: nombreFinal,
          numero_modulo: moduloFinal,
          sala: salaFinal,
          numero_cama: camaFinal,
          recibe: recibeVal,
          nombre_regimen: regimen.nombre_regimen,
          detalle_preparacion: detallePrep,
          nivel_iddsi_solido: solido.nivel_iddsi,
          nombre_iddsi_solido: solido.nombre_oficial,
          nivel_iddsi_liquido: liquido.nivel_iddsi,
          nombre_iddsi_liquido: liquido.nombre_oficial,
          observacion_alergias: obsVal,
          detalle_clinico: detalleHist.slice(0, 255),
          fecha_hora_registro: ts
        }
      };
    });
  }
};

module.exports = TiempoComidaModel;
