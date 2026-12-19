/**
 * @file models/CatalogoModel.js
 * @description Capa Modelo (MVC) para los catalogos maestros normalizados en Tercera
 * Forma Normal (Regimenes y Consistencias_IDDSI). Ademas de proveer lectura para los
 * selectores clinicos, implementa el CRUD completo de Regimenes demostrando en vivo
 * la ausencia de redundancia de texto y la proteccion fisica FOREIGN KEY ON DELETE RESTRICT.
 */

const { db, runInTransaction } = require('../config/database');
const { AppError } = require('../middlewares/errorHandler');

// =============================================================================
// SENTENCIAS SQL PARAMETRIZADAS PARA CATALOGOS MAESTROS EN 3FN
// =============================================================================
const stmtAllRegimenes = db.prepare(`
  SELECT id_regimen, nombre_regimen, restriccion_nutricional
  FROM Regimenes
  ORDER BY id_regimen ASC
`);

const stmtRegimenesConReferencias = db.prepare(`
  SELECT
    r.id_regimen,
    r.nombre_regimen,
    r.restriccion_nutricional,
    (SELECT COUNT(*) FROM Pacientes p WHERE p.id_regimen_actual = r.id_regimen AND p.estado_hospitalizado = 1) AS pacientes_activos,
    (SELECT COUNT(*) FROM Pacientes p WHERE p.id_regimen_actual = r.id_regimen) AS pacientes_totales,
    (SELECT COUNT(*) FROM Historial_Minutas h WHERE h.id_regimen_asignado = r.id_regimen) AS usos_historicos
  FROM Regimenes r
  ORDER BY r.id_regimen ASC
`);

const stmtRegimenById = db.prepare(`
  SELECT id_regimen, nombre_regimen, restriccion_nutricional
  FROM Regimenes
  WHERE id_regimen = ?
`);

const stmtRegimenDetalle3FN = db.prepare(`
  SELECT
    r.id_regimen,
    r.nombre_regimen,
    r.restriccion_nutricional,
    (SELECT COUNT(*) FROM Pacientes p WHERE p.id_regimen_actual = r.id_regimen AND p.estado_hospitalizado = 1) AS pacientes_activos,
    (SELECT COUNT(*) FROM Pacientes p WHERE p.id_regimen_actual = r.id_regimen) AS pacientes_totales,
    (SELECT COUNT(*) FROM Historial_Minutas h WHERE h.id_regimen_asignado = r.id_regimen) AS usos_historicos
  FROM Regimenes r
  WHERE r.id_regimen = ?
  LIMIT 1
`);

const stmtRegimenByNombre = db.prepare(`
  SELECT id_regimen, nombre_regimen
  FROM Regimenes
  WHERE LOWER(nombre_regimen) = LOWER(?)
  LIMIT 1
`);

const stmtInsertRegimen = db.prepare(`
  INSERT INTO Regimenes (nombre_regimen, restriccion_nutricional)
  VALUES (?, ?)
`);

const stmtUpdateRegimen = db.prepare(`
  UPDATE Regimenes
  SET nombre_regimen = ?, restriccion_nutricional = ?
  WHERE id_regimen = ?
`);

const stmtDeleteRegimen = db.prepare(`
  DELETE FROM Regimenes
  WHERE id_regimen = ?
`);

const stmtAllConsistencias = db.prepare(`
  SELECT id_iddsi, nivel_iddsi, nombre_oficial, aplica_a_tipo, descripcion_clinica
  FROM Consistencias_IDDSI
  ORDER BY aplica_a_tipo ASC, nivel_iddsi ASC
`);

const stmtConsistenciaById = db.prepare(`
  SELECT id_iddsi, nivel_iddsi, nombre_oficial, aplica_a_tipo, descripcion_clinica
  FROM Consistencias_IDDSI
  WHERE id_iddsi = ?
`);

const CatalogoModel = {
  /**
   * Obtiene todos los regimenes dietoterapeuticos registrados.
   * @returns {Array<Object>} Lista de regimenes.
   */
  getRegimenes() {
    return stmtAllRegimenes.all();
  },

  /**
   * Obtiene todos los regimenes junto con el conteo real de referencias por llave foranea
   * en Pacientes e Historial_Minutas (evidencia viva de normalizacion 3FN).
   * @returns {Array<Object>} Catalogo enriquecido con metricas de integridad referencial.
   */
  getRegimenesConMetricas3FN() {
    return stmtRegimenesConReferencias.all();
  },

  /**
   * Obtiene un regimen especifico por su clave primaria.
   * @param {number} idRegimen Identificador del regimen.
   * @returns {Object|undefined} Registro del regimen o undefined.
   */
  getRegimenById(idRegimen) {
    return stmtRegimenById.get(idRegimen);
  },

  /**
   * CRUD Regimenes (Create): Inserta un nuevo regimen dietoterapeutico maestro (3FN).
   * @param {{ nombre_regimen: string, restriccion_nutricional: string }} datos
   * @returns {Object} Regimen creado con contadores FK inicializados en 0.
   */
  createRegimen({ nombre_regimen, restriccion_nutricional }) {
    return runInTransaction(() => {
      const existente = stmtRegimenByNombre.get(nombre_regimen);
      if (existente) {
        throw new AppError(
          `Ya existe un régimen dietoterapéutico denominado '${nombre_regimen}'.`,
          409
        );
      }

      const info = stmtInsertRegimen.run(nombre_regimen, restriccion_nutricional);
      return stmtRegimenDetalle3FN.get(Number(info.lastInsertRowid));
    });
  },

  /**
   * CRUD Regimenes (Update): Modifica un regimen maestro sin duplicar texto en Pacientes.
   * Al actualizar esta fila en 3FN, todos los pacientes enlazados por id_regimen reflejan
   * el cambio automaticamente en sus consultas JOIN.
   * @param {number} idRegimen Clave primaria del regimen.
   * @param {{ nombre_regimen: string, restriccion_nutricional: string }} datos
   * @returns {Object} Regimen actualizado con conteos FK.
   */
  updateRegimen(idRegimen, { nombre_regimen, restriccion_nutricional }) {
    return runInTransaction(() => {
      const actual = stmtRegimenDetalle3FN.get(idRegimen);
      if (!actual) {
        throw new AppError('El régimen dietoterapéutico indicado no existe.', 404);
      }

      const duplicado = stmtRegimenByNombre.get(nombre_regimen);
      if (duplicado && duplicado.id_regimen !== idRegimen) {
        throw new AppError(
          `Ya existe otro régimen registrado con el nombre '${nombre_regimen}'.`,
          409
        );
      }

      stmtUpdateRegimen.run(nombre_regimen, restriccion_nutricional, idRegimen);
      return stmtRegimenDetalle3FN.get(idRegimen);
    });
  },

  /**
   * CRUD Regimenes (Delete): Ejecuta DELETE fisico protegido por PRAGMA foreign_keys = ON
   * (ON DELETE RESTRICT). Si el regimen es referenciado por Pacientes o Historial_Minutas,
   * SQLite bloquea la eliminacion demostrando integridad referencial 3FN en vivo (HTTP 409).
   * @param {number} idRegimen Clave primaria del regimen a eliminar.
   * @returns {Object} Regimen eliminado cuando no tiene dependencias FK.
   */
  deleteRegimen(idRegimen) {
    return runInTransaction(() => {
      const actual = stmtRegimenDetalle3FN.get(idRegimen);
      if (!actual) {
        throw new AppError('El régimen dietoterapéutico indicado no existe.', 404);
      }

      try {
        stmtDeleteRegimen.run(idRegimen);
      } catch (err) {
        // Captura el bloqueo fisico de llave foranea ON DELETE RESTRICT (3FN activa)
        const isFkError =
          err &&
          (String(err.code || '').includes('FOREIGNKEY') ||
            String(err.message || '').toUpperCase().includes('FOREIGN KEY'));
        if (isFkError) {
          throw new AppError(
            `No se puede eliminar el régimen '${actual.nombre_regimen}' porque está asociado a ${actual.pacientes_totales} paciente(s) (${actual.pacientes_activos} activos) y ${actual.usos_historicos} registro(s) del historial clínico.`,
            409
          );
        }
        throw err;
      }

      return actual;
    });
  },

  /**
   * Obtiene el catalogo completo de consistencias normativas IDDSI (0 al 7)
   * agrupable por aplica_a_tipo ('LIQUIDO' o 'SOLIDO').
   * @returns {Array<Object>} Lista completa de niveles IDDSI.
   */
  getConsistenciasIddsi() {
    return stmtAllConsistencias.all();
  },

  /**
   * Obtiene una consistencia IDDSI por clave primaria para verificar si corresponde
   * estrictamente a LIQUIDO (0-4) o SOLIDO (3-7).
   * @param {number} idIddsi Identificador del registro IDDSI.
   * @returns {Object|undefined} Registro IDDSI o undefined.
   */
  getConsistenciaById(idIddsi) {
    return stmtConsistenciaById.get(idIddsi);
  }
};

module.exports = CatalogoModel;
