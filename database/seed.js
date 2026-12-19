/**
 * @file database/seed.js
 * @description Poblado inicial realista e idempotente para la version en red local
 * de CAPREDENA Limache:
 *  - 2 Roles RBAC ('CLINICO', 'PRODUCCION')
 *  - 2 Usuarios base (Nutricionista y Produccion)
 *  - 3 Modulos clinicos reales: Modulo 1, Modulo 3 y Modulo 4 (capacidad base 25 c/u)
 *  - Regimenes dietoterapeuticos oficiales + 10 niveles normativos IDDSI
 *  - 51 Pacientes reales distribuidos en Modulo 1 (18), Modulo 3 (19) y Modulo 4 (14)
 *    con sus observaciones y consistencias oficiales cargadas en Almuerzo y Cena
 *  - 7 Tiempos de comida + 4 Alarmas programadas en hora oficial de Chile
 */

const bcrypt = require('bcryptjs');
const { db, initializeSchema, runInTransaction } = require('../config/database');
const {
  REGIMENES_OFICIALES,
  GRUPOS_MODULOS,
  buildDetallePreparacion,
  buildObservacionTiempo,
  buildRecibeTiempo,
  buildIddsiLiquidoTiempo
} = require('./pacientesRealesData');

const TIEMPOS_COMIDA_BASE = [
  { codigo: 'DESAYUNO', nombre: 'Desayuno', orden: 1, inicio: '06:30', fin: '09:30' },
  { codigo: 'HIDRATACION', nombre: 'Hidratación', orden: 2, inicio: '09:30', fin: '11:30' },
  { codigo: 'COLACION_AM', nombre: 'Colación AM', orden: 3, inicio: '09:30', fin: '11:30' },
  { codigo: 'ALMUERZO', nombre: 'Almuerzo', orden: 4, inicio: '11:30', fin: '15:00' },
  { codigo: 'ONCE', nombre: 'Once', orden: 5, inicio: '15:00', fin: '18:00' },
  { codigo: 'CENA', nombre: 'Cena', orden: 6, inicio: '18:00', fin: '21:00' },
  { codigo: 'COLACION_PM', nombre: 'Colación PM', orden: 7, inicio: '21:00', fin: '06:30' }
];

function toSqliteUtc(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function hoursBeforeNow(hoursAgo) {
  const target = new Date(Date.now() - Math.round(hoursAgo * 3600 * 1000));
  return toSqliteUtc(target);
}

function ensureSeedData(forceLog = true) {
  initializeSchema();

  const existingRoles = db.prepare('SELECT COUNT(*) AS total FROM Roles').get();
  const existingModulos = db.prepare('SELECT COUNT(*) AS total FROM Modulos').get();
  const existingPatients = db.prepare('SELECT COUNT(*) AS total FROM Pacientes').get();

  if (existingRoles.total > 0 && existingModulos.total > 0 && existingPatients.total > 0) {
    const activos = db
      .prepare('SELECT COUNT(*) AS total FROM Pacientes WHERE estado_hospitalizado = 1')
      .get().total;
    const historial = db
      .prepare('SELECT COUNT(*) AS total FROM Historial_Minutas')
      .get().total;
    return {
      seeded: false,
      resumen: { pacientesActivos: activos, registrosHistorial: historial }
    };
  }

  const resumen = runInTransaction(() => {
    // 1. ROLES RBAC
    const insertRol = db.prepare(`
      INSERT INTO Roles (nombre_rol, descripcion_permisos)
      VALUES (?, ?)
    `);

    const rolClinicoId = Number(
      insertRol.run(
        'CLINICO',
        'Nutricionista: Gestión completa de módulos (1, 3 y 4), usuarios/pacientes, capacidades, tiempos de comida, alertas manuales, alarmas horarias, personal y regímenes.'
      ).lastInsertRowid
    );

    const rolProduccionId = Number(
      insertRol.run(
        'PRODUCCION',
        'Producción: Solo visualización en televisor del carrusel de Módulos 1, 3 y 4 y alertas en vivo.'
      ).lastInsertRowid
    );

    // 2. USUARIOS INSTITUCIONALES (Bcrypt 10 rondas)
    const insertUsuario = db.prepare(`
      INSERT INTO Usuarios (
        id_rol, nombre_completo, correo_institucional, password_hash, fecha_creacion, estado_activo
      ) VALUES (?, ?, ?, ?, ?, 1)
    `);

    const hashClinico = bcrypt.hashSync('Clinica2026!', bcrypt.genSaltSync(10));
    const hashCocina = bcrypt.hashSync('Cocina2026!', bcrypt.genSaltSync(10));

    const idUsuarioClinico = Number(
      insertUsuario.run(
        rolClinicoId,
        'Nut. Diana Escobar',
        'nutricion.clinica@capredena.gob.cl',
        hashClinico,
        hoursBeforeNow(24 * 60)
      ).lastInsertRowid
    );

    insertUsuario.run(
      rolProduccionId,
      'Pantalla Producción Limache',
      'produccion.cocina@capredena.gob.cl',
      hashCocina,
      hoursBeforeNow(24 * 60)
    );

    // 3. MODULOS REALES DEL CENTRO: MODULO 1, MODULO 3 Y MODULO 4 (BASE 25 C/U)
    const insertModulo = db.prepare(`
      INSERT INTO Modulos (numero_modulo, nombre_modulo, capacidad_base, capacidad_maxima, descripcion)
      VALUES (?, ?, ?, ?, ?)
    `);

    insertModulo.run(1, 'Módulo 1', 25, 25, 'Módulo 1 de residentes CAPREDENA Limache (capacidad base 25)');
    insertModulo.run(3, 'Módulo 3', 25, 25, 'Módulo 3 de residentes CAPREDENA Limache (capacidad base 25)');
    insertModulo.run(4, 'Módulo 4', 25, 25, 'Módulo 4 de residentes CAPREDENA Limache (capacidad base 25)');

    // 4. REGIMENES DIETOTERAPEUTICOS OFICIALES
    const insertRegimen = db.prepare(`
      INSERT INTO Regimenes (nombre_regimen, restriccion_nutricional)
      VALUES (?, ?)
    `);

    const regimenesMap = {};
    for (const [nombre, restriccion] of REGIMENES_OFICIALES) {
      regimenesMap[nombre] = Number(insertRegimen.run(nombre, restriccion).lastInsertRowid);
    }

    // 5. CATALOGO NORMATIVO INTERNACIONAL IDDSI (5 LIQUIDOS + 5 SOLIDOS)
    const iddsiSeed = [
      [0, 'Fino (Líquido Normal)', 'LIQUIDO', 'Fluye rápidamente como el agua sin espesante.'],
      [1, 'Ligeramente Espeso', 'LIQUIDO', 'Viscosidad superior al agua; residuo 1–4 ml en jeringa IDDSI.'],
      [2, 'Poco Espeso', 'LIQUIDO', 'Bebible en vaso con flujo lento; residuo 4–8 ml (2.4g espesante/ración).'],
      [3, 'Moderadamente Espeso', 'LIQUIDO', 'Goteo lento en dientes de tenedor; residuo >= 8 ml.'],
      [4, 'Extremadamente Espeso', 'LIQUIDO', 'Se administra exclusivamente con cuchara y mantiene forma.'],
      [3, 'Licuado', 'SOLIDO', 'Alimento procesado suave y uniforme libre de grumos o fibras.'],
      [4, 'Puré / Papilla Homogénea', 'SOLIDO', 'Textura cohesiva, húmeda y sin grumos que mantiene forma en cuchara.'],
      [5, 'Picado y Húmedo', 'SOLIDO', 'Partículas blandas y húmedas de tamaño máximo 4 mm x 4 mm.'],
      [6, 'Blando y Tamaño Bocado', 'SOLIDO', 'Trozos tiernos de máximo 15 mm x 15 mm compresibles con tenedor.'],
      [7, 'Normal / Fácil de Masticar', 'SOLIDO', 'Textura sólida institucional estándar para deglución segura.']
    ];

    const insertIddsi = db.prepare(`
      INSERT INTO Consistencias_IDDSI (nivel_iddsi, nombre_oficial, aplica_a_tipo, descripcion_clinica)
      VALUES (?, ?, ?, ?)
    `);

    const iddsiLiquido = {};
    const iddsiSolido = {};
    for (const [nivel, nombre, tipo, desc] of iddsiSeed) {
      const id = Number(insertIddsi.run(nivel, nombre, tipo, desc).lastInsertRowid);
      if (tipo === 'LIQUIDO') iddsiLiquido[nivel] = id;
      else iddsiSolido[nivel] = id;
    }

    // 6. 7 TIEMPOS DE COMIDA EN ORDEN OFICIAL
    const insertTiempo = db.prepare(`
      INSERT INTO Tiempos_Comida (codigo_tiempo, nombre_tiempo, orden_visual, hora_inicio, hora_fin, activo)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    for (const t of TIEMPOS_COMIDA_BASE) {
      insertTiempo.run(t.codigo, t.nombre, t.orden, t.inicio, t.fin);
    }

    // 7. PACIENTES REALES EN MODULOS 1 (18), 3 (19) Y 4 (14) = 51 ACTIVOS
    const insertPaciente = db.prepare(`
      INSERT INTO Pacientes (
        codigo_ficha, nombre_paciente, numero_modulo, sala, numero_cama,
        id_regimen_actual, id_iddsi_solido, id_iddsi_liquido,
        observacion_alergias, estado_hospitalizado, ultima_actualizacion
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertHistorial = db.prepare(`
      INSERT INTO Historial_Minutas (
        id_paciente, id_usuario_autor, id_regimen_asignado,
        id_iddsi_solido_asignado, id_iddsi_liquido_asignado,
        tipo_movimiento, detalle_clinico, fecha_hora_registro
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertPacienteTiempo = db.prepare(`
      INSERT INTO Pacientes_Tiempos_Comida (
        id_paciente, codigo_tiempo, recibe, id_regimen,
        id_iddsi_solido, id_iddsi_liquido, detalle_preparacion, observacion, ultima_actualizacion
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const tsNow = toSqliteUtc(new Date());
    let correlativo = 1;

    for (const grupo of GRUPOS_MODULOS) {
      grupo.lista.forEach((p, idx) => {
        const codigoFicha = `USR-${String(correlativo).padStart(3, '0')}`;
        const cama = idx + 1;
        const idReg = regimenesMap[p.regimen];
        const idSol = iddsiSolido[p.sol];
        const idLiq = iddsiLiquido[p.liq];
        if (!idReg || !idSol || !idLiq) {
          throw new Error(
            `Error de mapeo en paciente ${p.nombre}: regimen=${p.regimen}, sol=${p.sol}, liq=${p.liq}`
          );
        }

        const idPac = Number(
          insertPaciente.run(
            codigoFicha,
            p.nombre,
            grupo.modulo,
            p.sala,
            cama,
            idReg,
            idSol,
            idLiq,
            '',
            1,
            tsNow
          ).lastInsertRowid
        );

        const obsAlm = buildObservacionTiempo(p, 'ALMUERZO');
        const obsCena = buildObservacionTiempo(p, 'CENA');
        const resumenObs =
          obsAlm && obsCena && obsAlm !== obsCena
            ? `Almuerzo: ${obsAlm} | Cena: ${obsCena}`
            : obsAlm || obsCena || 'Sin observaciones especiales.';

        insertHistorial.run(
          idPac,
          idUsuarioClinico,
          idReg,
          idSol,
          idLiq,
          'INGRESO',
          `Carga padrón Almuerzo/Cena — ${p.nombre} (Módulo ${grupo.modulo}, Sala ${p.sala} | ${p.regimen} | Sólido IDDSI ${p.sol} (${p.cSolido}) | Líquido IDDSI ${p.liq} (${p.cLiquido})). ${resumenObs}`,
          tsNow
        );

        for (const t of TIEMPOS_COMIDA_BASE) {
          const idLiqTiempo = iddsiLiquido[buildIddsiLiquidoTiempo(p, t.codigo)];
          insertPacienteTiempo.run(
            idPac,
            t.codigo,
            buildRecibeTiempo(p, t.codigo),
            idReg,
            idSol,
            idLiqTiempo,
            buildDetallePreparacion(p, t.codigo),
            buildObservacionTiempo(p, t.codigo),
            tsNow
          );
        }

        correlativo++;
      });
    }

    // 8. ALARMAS PROGRAMADAS POR HORA (HORA OFICIAL DE CHILE)
    const insertAlarma = db.prepare(`
      INSERT INTO Alarmas_Programadas (
        titulo, mensaje, hora_chile, dias_semana, activa, id_usuario_autor
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertAlarma.run(
      'Lavarse las manos',
      'Inicio turno desayuno: todo el equipo debe realizar lavado clínico de manos.',
      '08:00',
      'TODOS',
      1,
      idUsuarioClinico
    );
    insertAlarma.run(
      'Lavarse las manos',
      'Previo a distribución de almuerzo: lavado clínico de manos obligatorio.',
      '12:00',
      'TODOS',
      1,
      idUsuarioClinico
    );
    insertAlarma.run(
      'Lavarse las manos',
      'Previo a servicio de once / cena: lavado clínico de manos y sanitización de mesón.',
      '16:00',
      'TODOS',
      1,
      idUsuarioClinico
    );
    insertAlarma.run(
      'Control de temperatura y cierre',
      'Verificar temperatura de bandejas de cena y registro final de jornada.',
      '19:30',
      'TODOS',
      0,
      idUsuarioClinico
    );

    db.prepare(`
      INSERT INTO Alertas_Manuales (tipo_alerta, titulo, mensaje, id_usuario_autor, fecha_hora_registro)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      'ALARMA_HORARIA',
      'Lavarse las manos',
      'Recordatorio de higiene clínica de manos para todo el turno.',
      idUsuarioClinico,
      hoursBeforeNow(0.8)
    );

    const totalActivos = db
      .prepare('SELECT COUNT(*) AS total FROM Pacientes WHERE estado_hospitalizado = 1')
      .get().total;
    const totalHistorial = db
      .prepare('SELECT COUNT(*) AS total FROM Historial_Minutas')
      .get().total;
    const totalAlarmas = db
      .prepare('SELECT COUNT(*) AS total FROM Alarmas_Programadas')
      .get().total;

    return {
      pacientesActivos: totalActivos,
      registrosHistorial: totalHistorial,
      alarmasProgramadas: totalAlarmas
    };
  });

  if (forceLog) {
    console.log(
      `[CAPREDENA LOCAL] Base inicializada: ${resumen.pacientesActivos} usuarios activos (Módulos 1, 3 y 4), ` +
        `${resumen.registrosHistorial} registros en historial y ${resumen.alarmasProgramadas} alarmas horarias.`
    );
  }

  return { seeded: true, resumen };
}

function resetSeedData(forceLog = false) {
  runInTransaction(() => {
    db.exec(`
      DELETE FROM Pacientes_Tiempos_Comida;
      DELETE FROM Tiempos_Comida;
      DELETE FROM Alertas_Manuales;
      DELETE FROM Alarmas_Programadas;
      DELETE FROM Historial_Minutas;
      DELETE FROM Pacientes;
      DELETE FROM Modulos;
      DELETE FROM Usuarios;
      DELETE FROM Roles;
      DELETE FROM Regimenes;
      DELETE FROM Consistencias_IDDSI;
      DELETE FROM sqlite_sequence;
    `);
  });

  const res = ensureSeedData(forceLog);
  const TiempoComidaModel = require('../models/TiempoComidaModel');
  TiempoComidaModel.ensureTiemposYDatosPacientes();
  return res;
}

if (require.main === module) {
  if (process.argv.includes('--reset')) {
    resetSeedData(true);
  } else {
    ensureSeedData(true);
  }
}

module.exports = {
  ensureSeedData,
  resetSeedData
};
