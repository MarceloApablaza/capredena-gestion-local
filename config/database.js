/**
 * @file config/database.js
 * @description Gestiona la conexion relacional SQLite (better-sqlite3) en red local
 * con integridad referencial (PRAGMA foreign_keys = ON), modo concurrente WAL
 * (multiples equipos leyendo/escribiendo en red) y transacciones atomicas ACID.
 *
 * Entidades:
 *  1. Roles
 *  2. Usuarios (cuentas de acceso del personal: Nutricionista Clinico y Produccion)
 *  3. Modulos (Modulo 1, Modulo 3 y Modulo 4 con capacidad base 25 editable)
 *  4. Regimenes
 *  5. Consistencias_IDDSI
 *  6. Pacientes (nombre completo, modulo, cama, regimen, IDDSI solido/liquido, observacion)
 *  7. Historial_Minutas (trazabilidad inmutable)
 *  8. Alertas_Manuales (alertas emitidas desde Produccion y disparos de alarmas horarias)
 *  9. Alarmas_Programadas (alarmas por hora oficial de Chile gestionadas por Clinico)
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const env = require('./env');

const dbDir = path.dirname(env.SQLITE_DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(env.SQLITE_DB_PATH);

db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('busy_timeout = 5000');

/**
 * Inicializa la estructura relacional completa del sistema local CAPREDENA Limache.
 * @returns {void}
 */
function initializeSchema() {
  db.exec(`
    -- 1. Roles RBAC
    CREATE TABLE IF NOT EXISTS Roles (
      id_rol INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre_rol VARCHAR(50) NOT NULL UNIQUE CHECK (nombre_rol IN ('CLINICO', 'PRODUCCION')),
      descripcion_permisos VARCHAR(255) NOT NULL
    );

    -- 2. Usuarios institucionales (Personal: Nutricionistas Clinicos y Produccion)
    CREATE TABLE IF NOT EXISTS Usuarios (
      id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
      id_rol INTEGER NOT NULL,
      nombre_completo VARCHAR(120) NOT NULL,
      correo_institucional VARCHAR(120) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      token_recuperacion VARCHAR(255) NULL,
      token_expiracion DATETIME NULL,
      fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      estado_activo INTEGER NOT NULL DEFAULT 1 CHECK (estado_activo IN (0, 1)),
      FOREIGN KEY (id_rol) REFERENCES Roles(id_rol) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    -- 3. Modulos clinicos del centro (Modulo 1, Modulo 3 y Modulo 4; base 25 pacientes c/u)
    CREATE TABLE IF NOT EXISTS Modulos (
      numero_modulo INTEGER PRIMARY KEY CHECK (numero_modulo IN (1, 3, 4)),
      nombre_modulo VARCHAR(60) NOT NULL,
      capacidad_base INTEGER NOT NULL DEFAULT 25 CHECK (capacidad_base >= 1),
      capacidad_maxima INTEGER NOT NULL DEFAULT 25 CHECK (capacidad_maxima >= 1),
      descripcion VARCHAR(255) NOT NULL DEFAULT ''
    );

    -- 4. Catalogo maestro de Regimenes Dietoterapeuticos
    CREATE TABLE IF NOT EXISTS Regimenes (
      id_regimen INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre_regimen VARCHAR(100) NOT NULL UNIQUE,
      restriccion_nutricional VARCHAR(255) NOT NULL
    );

    -- 5. Catalogo normativo internacional IDDSI (Niveles 0 al 7)
    CREATE TABLE IF NOT EXISTS Consistencias_IDDSI (
      id_iddsi INTEGER PRIMARY KEY AUTOINCREMENT,
      nivel_iddsi INTEGER NOT NULL CHECK (nivel_iddsi BETWEEN 0 AND 7),
      nombre_oficial VARCHAR(100) NOT NULL,
      aplica_a_tipo VARCHAR(20) NOT NULL CHECK (aplica_a_tipo IN ('LIQUIDO', 'SOLIDO')),
      descripcion_clinica VARCHAR(255) NOT NULL,
      UNIQUE (nivel_iddsi, aplica_a_tipo)
    );

    -- 6. Pacientes / Usuarios de los Modulos 1, 3 y 4
    CREATE TABLE IF NOT EXISTS Pacientes (
      id_paciente INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo_ficha VARCHAR(30) NOT NULL UNIQUE,
      nombre_paciente VARCHAR(120) NOT NULL,
      numero_modulo INTEGER NOT NULL,
      sala VARCHAR(40) NOT NULL DEFAULT 'Sala 1',
      numero_cama INTEGER NOT NULL CHECK (numero_cama >= 1),
      id_regimen_actual INTEGER NOT NULL,
      id_iddsi_solido INTEGER NOT NULL,
      id_iddsi_liquido INTEGER NOT NULL,
      observacion_alergias VARCHAR(255) NOT NULL DEFAULT '',
      estado_hospitalizado INTEGER NOT NULL DEFAULT 1 CHECK (estado_hospitalizado IN (0, 1)),
      ultima_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (numero_modulo) REFERENCES Modulos(numero_modulo) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_regimen_actual) REFERENCES Regimenes(id_regimen) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_iddsi_solido) REFERENCES Consistencias_IDDSI(id_iddsi) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_iddsi_liquido) REFERENCES Consistencias_IDDSI(id_iddsi) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    -- Dos pacientes activos no pueden ocupar el mismo Modulo + Cama
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pacientes_cama_unica_activa
      ON Pacientes (numero_modulo, numero_cama)
      WHERE estado_hospitalizado = 1;

    CREATE INDEX IF NOT EXISTS idx_pacientes_estado_modulo
      ON Pacientes (estado_hospitalizado, numero_modulo, numero_cama);

    -- 7. Historial_Minutas: Tabla inmutable de trazabilidad clinica
    CREATE TABLE IF NOT EXISTS Historial_Minutas (
      id_historial INTEGER PRIMARY KEY AUTOINCREMENT,
      id_paciente INTEGER NOT NULL,
      id_usuario_autor INTEGER NOT NULL,
      id_regimen_asignado INTEGER NOT NULL,
      id_iddsi_solido_asignado INTEGER NOT NULL,
      id_iddsi_liquido_asignado INTEGER NOT NULL,
      tipo_movimiento VARCHAR(50) NOT NULL CHECK (tipo_movimiento IN ('INGRESO', 'MODIFICACION', 'ALTA')),
      detalle_clinico VARCHAR(255) NULL,
      fecha_hora_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_paciente) REFERENCES Pacientes(id_paciente) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_usuario_autor) REFERENCES Usuarios(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_regimen_asignado) REFERENCES Regimenes(id_regimen) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_iddsi_solido_asignado) REFERENCES Consistencias_IDDSI(id_iddsi) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_iddsi_liquido_asignado) REFERENCES Consistencias_IDDSI(id_iddsi) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_historial_fecha
      ON Historial_Minutas (fecha_hora_registro);

    CREATE INDEX IF NOT EXISTS idx_historial_analitica_dietas
      ON Historial_Minutas (id_regimen_asignado, id_iddsi_solido_asignado, id_iddsi_liquido_asignado);

    -- 8. Alertas_Manuales: Registro de alertas manuales de produccion y disparos de alarmas horarias
    CREATE TABLE IF NOT EXISTS Alertas_Manuales (
      id_alerta INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo_alerta VARCHAR(30) NOT NULL CHECK (tipo_alerta IN ('MANUAL', 'ALARMA_HORARIA')),
      titulo VARCHAR(120) NOT NULL,
      mensaje VARCHAR(255) NOT NULL DEFAULT '',
      id_usuario_autor INTEGER NOT NULL,
      fecha_hora_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_usuario_autor) REFERENCES Usuarios(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_alertas_manuales_fecha
      ON Alertas_Manuales (fecha_hora_registro);

    -- 9. Alarmas_Programadas: Alarmas por hora oficial de Chile (America/Santiago)
    CREATE TABLE IF NOT EXISTS Alarmas_Programadas (
      id_alarma INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo VARCHAR(120) NOT NULL,
      mensaje VARCHAR(255) NOT NULL DEFAULT '',
      hora_chile CHAR(5) NOT NULL,
      dias_semana VARCHAR(30) NOT NULL DEFAULT 'TODOS',
      activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
      ultimo_disparo_clave VARCHAR(20) NULL,
      id_usuario_autor INTEGER NOT NULL,
      fecha_creacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_usuario_autor) REFERENCES Usuarios(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    -- 10. Tiempos_Comida: 7 tiempos de comida con rango horario configurable (Hora Chile)
    CREATE TABLE IF NOT EXISTS Tiempos_Comida (
      codigo_tiempo VARCHAR(20) PRIMARY KEY CHECK (codigo_tiempo IN (
        'DESAYUNO', 'HIDRATACION', 'COLACION_AM', 'ALMUERZO', 'ONCE', 'CENA', 'COLACION_PM'
      )),
      nombre_tiempo VARCHAR(50) NOT NULL,
      orden_visual INTEGER NOT NULL UNIQUE,
      hora_inicio CHAR(5) NOT NULL,
      hora_fin CHAR(5) NOT NULL,
      activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
      ultima_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- 11. Pacientes_Tiempos_Comida: Prescripcion e indicaciones independientes por tiempo de comida
    CREATE TABLE IF NOT EXISTS Pacientes_Tiempos_Comida (
      id_paciente INTEGER NOT NULL,
      codigo_tiempo VARCHAR(20) NOT NULL,
      recibe INTEGER NOT NULL DEFAULT 1 CHECK (recibe IN (0, 1)),
      id_regimen INTEGER NOT NULL,
      id_iddsi_solido INTEGER NOT NULL,
      id_iddsi_liquido INTEGER NOT NULL,
      detalle_preparacion VARCHAR(180) NOT NULL DEFAULT '',
      observacion VARCHAR(255) NOT NULL DEFAULT '',
      ultima_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id_paciente, codigo_tiempo),
      FOREIGN KEY (id_paciente) REFERENCES Pacientes(id_paciente) ON UPDATE CASCADE ON DELETE CASCADE,
      FOREIGN KEY (codigo_tiempo) REFERENCES Tiempos_Comida(codigo_tiempo) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_regimen) REFERENCES Regimenes(id_regimen) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_iddsi_solido) REFERENCES Consistencias_IDDSI(id_iddsi) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (id_iddsi_liquido) REFERENCES Consistencias_IDDSI(id_iddsi) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_pac_tiempos_codigo
      ON Pacientes_Tiempos_Comida (codigo_tiempo, recibe);
  `);

  // Migracion segura si existe una base previa sin la columna 'sala'
  const colsPacientes = db.prepare('PRAGMA table_info(Pacientes)').all();
  if (!colsPacientes.some((c) => c.name === 'sala')) {
    db.exec("ALTER TABLE Pacientes ADD COLUMN sala VARCHAR(40) NOT NULL DEFAULT 'Sala 1'");
  }
}

function runInTransaction(workFn) {
  const transactionalExecution = db.transaction(workFn);
  return transactionalExecution.immediate();
}

initializeSchema();

module.exports = {
  db,
  initializeSchema,
  runInTransaction
};
