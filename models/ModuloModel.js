/**
 * @file models/ModuloModel.js
 * @description Gestiona los 3 modulos clinicos reales de CAPREDENA Limache
 * (Modulo 1, Modulo 3 y Modulo 4), cada uno con capacidad base de 25 pacientes
 * y capacidad maxima editable dinamicamente por el Nutricionista Clinico.
 */

const { db, runInTransaction } = require('../config/database');
const { AppError } = require('../middlewares/errorHandler');

const stmtListModulos = db.prepare(`
  SELECT
    m.numero_modulo,
    m.nombre_modulo,
    m.capacidad_base,
    m.capacidad_maxima,
    m.descripcion,
    (SELECT COUNT(*) FROM Pacientes p WHERE p.numero_modulo = m.numero_modulo AND p.estado_hospitalizado = 1) AS ocupados,
    (SELECT COALESCE(MAX(p.numero_cama), 0) FROM Pacientes p WHERE p.numero_modulo = m.numero_modulo AND p.estado_hospitalizado = 1) AS maxima_cama_ocupada,
    (SELECT COUNT(*)
       FROM Pacientes p
       INNER JOIN Consistencias_IDDSI sol ON sol.id_iddsi = p.id_iddsi_solido
       INNER JOIN Consistencias_IDDSI liq ON liq.id_iddsi = p.id_iddsi_liquido
      WHERE p.numero_modulo = m.numero_modulo
        AND p.estado_hospitalizado = 1
        AND (sol.nivel_iddsi < 7 OR liq.nivel_iddsi > 0)
    ) AS pacientes_disfagia
  FROM Modulos m
  ORDER BY m.numero_modulo ASC
`);

const stmtGetModulo = db.prepare(`
  SELECT
    m.numero_modulo,
    m.nombre_modulo,
    m.capacidad_base,
    m.capacidad_maxima,
    m.descripcion,
    (SELECT COUNT(*) FROM Pacientes p WHERE p.numero_modulo = m.numero_modulo AND p.estado_hospitalizado = 1) AS ocupados,
    (SELECT COALESCE(MAX(p.numero_cama), 0) FROM Pacientes p WHERE p.numero_modulo = m.numero_modulo AND p.estado_hospitalizado = 1) AS maxima_cama_ocupada
  FROM Modulos m
  WHERE m.numero_modulo = ?
  LIMIT 1
`);

const stmtCamasOcupadasModulo = db.prepare(`
  SELECT numero_cama
  FROM Pacientes
  WHERE numero_modulo = ? AND estado_hospitalizado = 1
  ORDER BY numero_cama ASC
`);

const stmtUpdateModulo = db.prepare(`
  UPDATE Modulos
  SET capacidad_maxima = ?, descripcion = ?
  WHERE numero_modulo = ?
`);

const stmtExpandirCapacidad = db.prepare(`
  UPDATE Modulos
  SET capacidad_maxima = ?
  WHERE numero_modulo = ?
`);

const ModuloModel = {
  /**
   * Lista los modulos activos (1, 3 y 4) junto con sus camas libres y estadisticas.
   * @returns {Array<Object>} Lista de modulos enriquecida.
   */
  listarModulos() {
    const modulos = stmtListModulos.all();
    return modulos.map((m) => {
      const ocupadasSet = new Set(
        stmtCamasOcupadasModulo.all(m.numero_modulo).map((r) => r.numero_cama)
      );
      const camasLibres = [];
      for (let c = 1; c <= m.capacidad_maxima; c++) {
        if (!ocupadasSet.has(c)) camasLibres.push(c);
      }
      return {
        ...m,
        camas_libres: camasLibres.length,
        camas_libres_lista: camasLibres,
        siguiente_cama_expandida: m.capacidad_maxima + 1
      };
    });
  },

  /**
   * Obtiene el detalle de un modulo especifico (1, 3 o 4).
   * @param {number} numeroModulo Numero de modulo (1, 3 o 4).
   * @returns {Object|undefined}
   */
  getModulo(numeroModulo) {
    return stmtGetModulo.get(numeroModulo);
  },

  /**
   * Edita la capacidad maxima (y descripcion opcional) de un modulo (Solo CLINICO).
   * Permite superar el limite base de 25 pacientes para incorporar nuevos cupos.
   * @param {number} numeroModulo Modulo a editar (1, 3 o 4).
   * @param {number} nuevaCapacidad Nueva capacidad maxima (1 a 150).
   * @param {string} [descripcion] Descripcion opcional.
   * @returns {Object} Modulo actualizado.
   */
  actualizarCapacidad(numeroModulo, nuevaCapacidad, descripcion) {
    return runInTransaction(() => {
      const actual = stmtGetModulo.get(numeroModulo);
      if (!actual) {
        throw new AppError('El módulo indicado no existe. Los módulos válidos son Módulo 1, Módulo 3 y Módulo 4.', 404);
      }

      if (!Number.isInteger(nuevaCapacidad) || nuevaCapacidad < 1 || nuevaCapacidad > 150) {
        throw new AppError('La capacidad del módulo debe ser un número entero entre 1 y 150 cupos.', 400);
      }

      if (nuevaCapacidad < actual.maxima_cama_ocupada) {
        throw new AppError(
          `No es posible reducir ${actual.nombre_modulo} a ${nuevaCapacidad} cupos porque existe un paciente activo en la Cama ${actual.maxima_cama_ocupada}.`,
          409
        );
      }

      const descFinal =
        descripcion !== undefined && descripcion !== null && descripcion !== ''
          ? descripcion
          : actual.descripcion;

      stmtUpdateModulo.run(nuevaCapacidad, descFinal, numeroModulo);
      return ModuloModel.listarModulos().find((m) => m.numero_modulo === numeroModulo);
    });
  },

  /**
   * Expande automaticamente la capacidad maxima del modulo si se solicita ingresar
   * un usuario en una cama superior a la capacidad actual. Debe llamarse dentro de transaccion.
   * @param {number} numeroModulo Numero de modulo (1, 3 o 4).
   * @param {number} nuevaCapacidad Capacidad minima requerida.
   */
  expandirCapacidadInterna(numeroModulo, nuevaCapacidad) {
    if (nuevaCapacidad > 150) {
      throw new AppError('Se alcanzó el máximo técnico permitido (150 cupos por módulo).', 400);
    }
    stmtExpandirCapacidad.run(nuevaCapacidad, numeroModulo);
  }
};

module.exports = ModuloModel;
