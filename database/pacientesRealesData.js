/**
 * @file database/pacientesRealesData.js
 * @description Padrón clínico seudonimizado (USR-001 a USR-051, conforme Ley N° 20.584 y Ley N° 19.628) estructurado a partir de las planillas extraído de las planillas
 * oficiales de Central de Alimentación para los 7 Tiempos de Comida (Módulos 1, 3 y 4).
 * Total: 51 pacientes activos (Módulo 1: 18, Módulo 3: 19, Módulo 4: 14).
 *
 * - DESAYUNO y ONCE: preparaciones específicas y observaciones de la planilla Desayuno y Once.
 * - HIDRATACIÓN: tipo (Jugo/Hierba/Agua/Otro), litros, IDDSI líquido (0/2/4), medidas blancas de goma xantana y observaciones.
 * - COLACIÓN AM: todos los pacientes activos con las observaciones extraídas de la planilla de Colación.
 * - ALMUERZO y CENA: consistencias detalladas, PAN, C.N. y observaciones de la planilla Almuerzo/Cena.
 * - COLACIÓN PM: solo las 31 personas listadas en Colación Nocturna y Suplementos 22:00 hrs + sus observaciones.
 */

const REGIMENES_OFICIALES = [
  [
    'Común',
    'Alimentación institucional completa y equilibrada sin restricciones metabólicas específicas.'
  ],
  [
    'Común Hiposódico',
    'Régimen común con restricción controlada de sodio (< 2000 mg/día), sin sal agregada ni alimentos altos en sodio.'
  ],
  [
    'Común Hipograso',
    'Régimen común con bajo aporte de grasas saturadas y colesterol; preparaciones sin frituras ni carnes grasas.'
  ],
  [
    'Hipocalórico',
    'Alimentación con déficit calórico controlado, porciones reguladas, baja en azúcares simples y grasas saturadas.'
  ],
  [
    'Diabético',
    'Control estricto de hidratos de carbono simples, sin azúcar añadida, con horario fraccionado y aporte controlado de CHO.'
  ],
  [
    'Diabético Hipercalórico',
    'Control glucémico sin azúcar añadida, con aporte energético reforzado para recuperación nutricional o prevención de baja de peso.'
  ],
  [
    'Liviano',
    'Preparaciones de fácil digestibilidad, sin frituras, irritantes gástricos, condimentos fuertes ni alimentos meteorizantes.'
  ],
  [
    'Diabético Bajo en Potasio',
    'Control glucémico sin azúcar añadida y restricción de potasio (remojo/doble cocción y selección de vegetales y frutas bajas en potasio).'
  ],
  [
    'Diabético Bajo en Potasio con Azúcar',
    'Régimen diabético con restricción de potasio e incorporación controlada de azúcar según indicación nutricional individual.'
  ],
  [
    'Hiposódico',
    'Restricción estricta de sodio (< 2000 mg/día), sin sal agregada en preparaciones ni alimentos procesados altos en sodio.'
  ],
  [
    'Diabético Hiposódico',
    'Control glucémico sin azúcar añadida combinado con restricción de sodio (< 2000 mg/día).'
  ]
];

const PACIENTES_MODULO_1 = [
  {
    sala: '1A',
    nombre: 'Residente USR-001',
    regimen: 'Común',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: true,
    obs: 'S/ Lactosa; ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'LECHE PUDDING',
    once: 'LECHE PUDDING',
    obsDyo: 'S/ Lactosa; ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: true,
    obsColacion: 'S/ Lactosa',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1.5 LT',
    hidObs: 'Goma xantana: 3 medidas blancas'
  },
  {
    sala: '1B',
    nombre: 'Residente USR-002',
    regimen: 'Común',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: false,
    obs: 'SOS alimentar con jeringa',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'SOS alimentar con jeringa',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '2A',
    nombre: 'Residente USR-003',
    regimen: 'Común Hiposódico',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: true,
    obs: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1.5 LT',
    hidObs: 'Goma xantana: 3 medidas blancas'
  },
  {
    sala: '3B',
    nombre: 'Residente USR-004',
    regimen: 'Común Hiposódico',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: false,
    obs: '',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1.5 LT',
    hidObs: 'Goma xantana: 3 medidas blancas'
  },
  {
    sala: '3B',
    nombre: 'Residente USR-005',
    regimen: 'Hiposódico',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: false,
    obs: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'PAPILLA DULCE',
    once: 'LECHE PUDDING',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 2 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '1B',
    nombre: 'Residente USR-006',
    regimen: 'Común',
    cSolido: 'Licuado',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: '',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1 LT',
    hidObs: ''
  },
  {
    sala: '1A',
    nombre: 'Residente USR-007',
    regimen: 'Común',
    cSolido: 'Licuado',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: '',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 2 LT',
    hidObs: ''
  },
  {
    sala: '2B',
    nombre: 'Residente USR-008',
    regimen: 'Común',
    cSolido: 'Licuado* (7EC)',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: '',
    desayuno: 'TE C/ LECHE + MB S/ORILLA',
    once: 'TE + MB S/ ORILLA',
    obsDyo: 'Sin paté',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Hierba IDDSI 0 — 1 LT',
    hidObs: 'TIBIA'
  },
  {
    sala: '3B',
    nombre: 'Residente USR-009',
    regimen: 'Común',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: 'Preferir fruta cruda por sobre la compota',
    desayuno: 'TE + MB',
    once: 'TE + MB',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 2 LT',
    hidObs: ''
  },
  {
    sala: '4A',
    nombre: 'Residente USR-010',
    regimen: 'Común Hipograso',
    cSolido: 'Licuado',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: false,
    obs: '',
    desayuno: 'LECHE NECTAR + PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1.5 LT',
    hidObs: 'Goma xantana: 3 medidas blancas'
  },
  {
    sala: '2B',
    nombre: 'Residente USR-011',
    regimen: 'Común Hiposódico',
    cSolido: 'Licuado',
    sol: 5,
    cLiquido: 'Normal*',
    liq: 2,
    pan: 'NO',
    cn: false,
    obs: 'CUCHARA PEQUEÑA',
    desayuno: 'NESTUM AL AGUA',
    once: 'AVENA AL AGUA',
    obsDyo: 'CUCHARA PEQUEÑA',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1.5 LT',
    hidObs: 'Goma xantana: 3 medidas blancas'
  },
  {
    sala: '2A',
    nombre: 'Residente USR-012',
    regimen: 'Hipocalórico',
    cSolido: 'Picado (7 EC)',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: false,
    obs: '',
    desayuno: 'TE C/ LECHE + MB',
    once: 'TE C/ LECHE + MB',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Hierba IDDSI 0 — 2 LT',
    hidObs: ''
  },
  {
    sala: '1A',
    nombre: 'Residente USR-013',
    regimen: 'Hipocalórico',
    cSolido: 'Picado (7 EC)',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: false,
    obs: '',
    desayuno: 'TE + MF',
    once: 'TE + MF',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 2 LT',
    hidObs: ''
  },
  {
    sala: '5',
    nombre: 'Residente USR-014',
    regimen: 'Hipocalórico',
    cSolido: 'Licuado',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: true,
    obs: 'Sobre sal en alm y cena; ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'LECHE NECTAR',
    once: 'LECHE NECTAR',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 2 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '3B',
    nombre: 'Residente USR-015',
    regimen: 'Diabético',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: '',
    desayuno: 'LECHE + MF',
    once: 'LECHE + MF',
    obsDyo: 'Sin cacao; Sin mermelada',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 2 LT',
    hidObs: ''
  },
  {
    sala: '2A',
    nombre: 'Residente USR-016',
    regimen: 'Diabético',
    cSolido: 'Picado (7 EC)',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: true,
    obs: '2 sobres de sal',
    desayuno: 'TE C/ LECHE + MF',
    once: 'CAFÉ C/LECHE + MF',
    obsDyo: '',
    colacionPm: true,
    obsColacion: 'CN doble NO YOGURT, NO FRUTA CONSERVA',
    hidLiq: 0,
    hidPrep: 'Hierba IDDSI 0 — 2.5 LT',
    hidObs: ''
  },
  {
    sala: '1A',
    nombre: 'Residente USR-017',
    regimen: 'Diabético Hipercalórico',
    cSolido: 'Licuado',
    sol: 5,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: true,
    obs: '',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: '',
    colacionPm: true,
    suplemento22: 'Glucerna',
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1.5 LT',
    hidObs: 'Goma xantana: 3 medidas blancas'
  },
  {
    sala: '4A',
    nombre: 'Residente USR-018',
    regimen: 'Liviano',
    cSolido: 'Picado (7 EC)',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: false,
    obs: 'Preferir fruta cruda por sobre la compota; NO DAR YOGUR',
    desayuno: 'TE + MB',
    once: 'TE + MB',
    obsDyo: '',
    colacionPm: false,
    suplemento22: 'Supportan',
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Hierba IDDSI 0 — 2 LT',
    hidObs: ''
  }
];

const PACIENTES_MODULO_3 = [
  {
    sala: '1B',
    nombre: 'Residente USR-019',
    regimen: 'Común',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: false,
    suplemento22: 'Yogurt con 20 g Caseinato Calcio',
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 2 LT',
    hidObs: ''
  },
  {
    sala: '1B',
    nombre: 'Residente USR-020',
    regimen: 'Común',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: true,
    obs: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'LECHE PUDDING',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '3B',
    nombre: 'Residente USR-021',
    regimen: 'Común',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: false,
    obs: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '2B',
    nombre: 'Residente USR-022',
    regimen: 'Común',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: false,
    obs: 'Sin legumbres; CUCHARA PEQUEÑA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'CUCHARA PEQUEÑA',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1 LT',
    hidObs: 'Goma xantana: 2 medidas blancas'
  },
  {
    sala: '1B',
    nombre: 'Residente USR-023',
    regimen: 'Diabético',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Normal',
    liq: 4,
    pan: 'NO',
    cn: true,
    obs: 'ALIMENTACIÓN ASISTIDA',
    desayuno: 'CHUÑO C/ LECHE',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '2B',
    nombre: 'Residente USR-024',
    regimen: 'Diabético',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: true,
    obs: 'CUCHARA PEQUEÑA',
    desayuno: 'LECHE PUDDING',
    once: 'PAPILLA DULCE',
    obsDyo: 'CUCHARA PEQUEÑA',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '3B',
    nombre: 'Residente USR-025',
    regimen: 'Diabético Bajo en Potasio',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: true,
    obs: 'Papilla alm y cena con 1gr sal; ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: true,
    obsColacion: 'CN DOBLE (22.00 HRS Y 6.00 HRS)',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '3B',
    nombre: 'Residente USR-026',
    regimen: 'Diabético Bajo en Potasio con Azúcar',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: true,
    obsAlmuerzo: 'S/pescado; sin legumbres; ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    obsCena: 'SOLO POSTRE (cena); S/pescado; sin legumbres; ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    prepCenaExtra: 'SOLO POSTRE',
    desayuno: 'LECHE PUDDING',
    once: '',
    recibeOnce: 0,
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: true,
    obsColacion: 'Doble CN',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '2B',
    nombre: 'Residente USR-027',
    regimen: 'Común',
    cSolido: 'Licuado',
    sol: 4,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: '',
    desayuno: 'PAPILLA DULCE + TE',
    once: 'PAPILLA DULCE + TE',
    obsDyo: '',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1 LT',
    hidObs: ''
  },
  {
    sala: '3A',
    nombre: 'Residente USR-028',
    regimen: 'Común',
    cSolido: 'Licuado* (7EC)',
    sol: 5,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: true,
    obsAlmuerzo: 'Sin pan desayuno y almuerzo (alm); + 6 g de sal; ALIMENTACIÓN ASISTIDA',
    obsCena: '+ 6 g de sal; ALIMENTACIÓN ASISTIDA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE + MF',
    obsDesayuno: 'Sin pan desayuno y almuerzo (des); ALIMENTACIÓN ASISTIDA',
    obsOnce: 'ALIMENTACIÓN ASISTIDA',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1 LT',
    hidObs: 'Goma xantana: 2 medidas blancas'
  },
  {
    sala: '3A',
    nombre: 'Residente USR-029',
    regimen: 'Común',
    cSolido: 'Licuado',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: true,
    obsAlmuerzo: '',
    obsCena: 'Sin cena (cena)',
    recibeCena: 0,
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: '',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '1A',
    nombre: 'Residente USR-030',
    regimen: 'Común',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: 'Sin pollo',
    desayuno: 'TE + MB',
    once: 'TE + MB',
    obsDyo: 'Sin paté',
    colacionPm: true,
    obsColacion: 'CN avena+yogurt',
    hidLiq: 0,
    hidPrep: 'Hierba IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '4B',
    nombre: 'Residente USR-031',
    regimen: 'Hipocalórico',
    cSolido: 'Licuado* (6)',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: 'ALIMENTACIÓN ASISTIDA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1 LT',
    hidObs: ''
  },
  {
    sala: '2B',
    nombre: 'Residente USR-032',
    regimen: 'Hipocalórico',
    cSolido: 'Licuado* (7EC)',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: '',
    desayuno: 'TE + MF',
    once: 'TE + MF',
    obsDyo: 'Solo dar mermelada, manjar o margarina',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Agua IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '4A',
    nombre: 'Residente USR-033',
    regimen: 'Diabético',
    cSolido: 'Picado/Blando (7 EC)',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: 'CARNES PICADAS PEQUEÑO',
    desayuno: 'TE C/ LECHE + MB S/ ORILLAS',
    once: 'TE C/ LECHE + MB S/ ORILLAS',
    obsDyo: '',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '2A',
    nombre: 'Residente USR-034',
    regimen: 'Diabético',
    cSolido: 'Picado/Blando',
    sol: 6,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obsAlmuerzo: 'S/ postres de leche; Sin cochayuyo; sin mariscos; Fruta 14:00 RETIRA FONO (alm)',
    obsCena: 'S/ postres de leche; Sin cochayuyo; sin mariscos',
    desayuno: 'TE C/LECHE + PAPILLA DULCE',
    once: 'TE C/LECHE + PAPILLA DULCE',
    obsDyo: '',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '1A',
    nombre: 'Residente USR-035',
    regimen: 'Diabético',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: false,
    obsAlmuerzo:
      'Sin brócoli ni coliflor; Preferir fruta cruda por sobre la compota; Agregar Aceite en entrada/ sopa y fondo (alm)',
    obsCena: 'Sin brócoli ni coliflor; Preferir fruta cruda por sobre la compota',
    desayuno: 'TE + 1/2 BATIDO',
    once: 'TE + 1/2 BATIDO',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Hierba IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '4B',
    nombre: 'Residente USR-036',
    regimen: 'Diabético',
    cSolido: 'Licuado',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: 'ALIMENTACIÓN ASISTIDA',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA',
    colacionPm: true,
    obsColacion: 'CN DOBLE 1 común 1 diet',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '2A',
    nombre: 'Residente USR-037',
    regimen: 'Diabético Bajo en Potasio',
    cSolido: 'Licuado',
    sol: 4,
    cLiquido: 'Néctar',
    liq: 2,
    pan: 'NO',
    cn: true,
    obs: '',
    desayuno: 'PAPILLA DULCE',
    once: 'NESTUM AL AGUA',
    obsDyo: '',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 2,
    hidPrep: 'Jugo IDDSI 2 — 1.5 LT',
    hidObs: 'Goma xantana: 3 medidas blancas'
  }
];

const PACIENTES_MODULO_4 = [
  {
    sala: '3A',
    nombre: 'Residente USR-038',
    regimen: 'Diabético Bajo en Potasio',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: true,
    obs: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    desayuno: 'SEMOLA AL AGUA',
    once: 'PAPILLA DULCE',
    obsDyo: 'ALIMENTACIÓN ASISTIDA; CUCHARA PEQUEÑA',
    colacionPm: true,
    suplemento22: 'Yogurt con 30 g caseinato de calcio',
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1.5 LT',
    hidObs: 'Goma xantana: 6 medidas blancas'
  },
  {
    sala: '4A',
    nombre: 'Residente USR-039',
    regimen: 'Hipocalórico',
    cSolido: 'Papilla',
    sol: 4,
    cLiquido: 'Pudding',
    liq: 4,
    pan: 'NO',
    cn: false,
    obs: 'Sin legumbres; ALIMENTACIÓN ASISTIDA',
    desayuno: 'LECHE PUDDING',
    once: 'LECHE PUDDING',
    obsDyo: 'ALIMENTACIÓN ASISTIDA',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 4,
    hidPrep: 'Jugo IDDSI 4 — 1 LT',
    hidObs: 'Goma xantana: 4 medidas blancas'
  },
  {
    sala: '2A',
    nombre: 'Residente USR-040',
    regimen: 'Común',
    cSolido: 'Licuado',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: 'Sin pescado',
    desayuno:
      'YOGUR C/AVENA MARTES Y JUEVES; LUNES, MIERCOLES, VIERNES, SABADO Y DOMINGO CAFE C/ LECHE',
    once: 'PAPILLA DULCE',
    obsDyo: '',
    colacionPm: true,
    suplemento22: 'SUPPORTAN',
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Agua IDDSI 0 — 1 LT',
    hidObs: ''
  },
  {
    sala: '4B',
    nombre: 'Residente USR-041',
    regimen: 'Común',
    cSolido: 'Picado',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: '',
    desayuno: 'LECHE + MB',
    once: 'LECHE + MB',
    obsDyo: 'Sin Quesillo',
    colacionPm: true,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Agua IDDSI 0 — 1 LT',
    hidObs: ''
  },
  {
    sala: '1A',
    nombre: 'Residente USR-042',
    regimen: 'Común',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: 'Sin zapallito italiano; sin pescado; Preferir fruta cruda por sobre la compota',
    desayuno: 'TE C/LECHE + MARRAQUETA',
    once: 'TE C/LECHE + 1/2 MARRAQUETA',
    obsDyo: 'Pan con quesillo, queso, huevo según disponibilidad',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Agua IDDSI 0 — 1 LT',
    hidObs: ''
  },
  {
    sala: '4A',
    nombre: 'Residente USR-043',
    regimen: 'Hipocalórico',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: '',
    desayuno: 'TE + 1/2 MARRAQUETA',
    once: 'TE + 1/2 MARRAQUETA',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: 'P',
    nombre: 'Residente USR-044',
    regimen: 'Hipocalórico',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: false,
    obs: 'Sin garbanzos; ALIMENTACIÓN ASISTIDA',
    desayuno: 'PAPILLA DULCE',
    once: 'CAFÉ C/LECHE + 1/2 BATIDO',
    obsDyo: 'Sin paté; sin pasta de pollo; ALIMENTACIÓN ASISTIDA',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Agua IDDSI 0 — 0.7 LT',
    hidObs: 'RESTRICCIÓN HÍDRICA'
  },
  {
    sala: '1A',
    nombre: 'Residente USR-045',
    regimen: 'Hipocalórico',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: false,
    obs: 'Preferir fruta cruda por sobre la compota',
    desayuno: 'CAFÉ C/LECHE + 1/2 MARRAQUETA',
    once: 'AGUA HERVIDA C/END. + 1/2 MARRAQUETA',
    obsDyo: '',
    colacionPm: false,
    obsColacion: '',
    hidLiq: 0,
    hidPrep: 'Agua IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '2B',
    nombre: 'Residente USR-046',
    regimen: 'Hipocalórico',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obsAlmuerzo: '2gr de sal; Preferir fruta cruda SIN CÁSCARA',
    obsCena: 'CENA: Té + MB + Postre cena; 2gr de sal; Preferir fruta cruda SIN CÁSCARA',
    prepCenaExtra: 'CENA: Té + MB + Postre cena',
    desayuno: 'TE C/ LECHE + 1/2 MARRAQUETA',
    once: 'TE C/ LECHE',
    obsDyo: 'Sin paté',
    colacionPm: true,
    obsColacion: 'CN: G.INTEGR 4',
    hidLiq: 0,
    hidPrep: 'Agua IDDSI 0 — 1 LT',
    hidObs: 'RESTRICCIÓN HÍDRICA'
  },
  {
    sala: '2B',
    nombre: 'Residente USR-047',
    regimen: 'Hipocalórico',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obsAlmuerzo: 'Preferir fruta cruda Picada',
    obsCena: 'CENA: Té + MB + Postre cena; Preferir fruta cruda Picada',
    prepCenaExtra: 'CENA: Té + MB + Postre cena',
    desayuno: 'CAFE c/ LECHE + MARRAQUETA',
    once: 'TE C/LECHE',
    obsDyo: 'Sin paté',
    colacionPm: true,
    obsColacion: 'G. INTEGRAL 4',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '3A',
    nombre: 'Residente USR-048',
    regimen: 'Diabético',
    cSolido: 'Licuado* (7EC)',
    sol: 5,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: 'S/Lactosa',
    desayuno: 'PAPILLA DULCE',
    once: 'PAPILLA DULCE',
    obsDyo: 'S/Lactosa',
    colacionPm: true,
    obsColacion: 'S/Lactosa',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '2A',
    nombre: 'Residente USR-049',
    regimen: 'Diabético',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: true,
    obs: 'Preferir fruta cruda por sobre la compota',
    desayuno: 'TE C/LECHE + MF',
    once: 'TE C/LECHE + MF',
    obsDyo: 'Sin mermelada',
    colacionPm: true,
    obsColacion: 'CN s/postre de leche',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  },
  {
    sala: '1B',
    nombre: 'Residente USR-050',
    regimen: 'Diabético',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'NO',
    cn: true,
    obs: 'Sin pescado; sin carne; Preferir fruta cruda por sobre la compota',
    desayuno: 'TE + 1 Marraqueta + AVENA',
    once: 'TÉ + 1 Marraqueta',
    obsDyo: '',
    colacionPm: true,
    obsColacion: 'CN fruta o yogurt; Preferir fruta cruda por sobre la compota',
    hidLiq: 0,
    hidPrep: 'Otro IDDSI 0 — 1.5 LT',
    hidObs: 'BOTELLA'
  },
  {
    sala: '4B',
    nombre: 'Residente USR-051',
    regimen: 'Diabético Hiposódico',
    cSolido: 'Entero',
    sol: 7,
    cLiquido: 'Normal',
    liq: 0,
    pan: 'SÍ',
    cn: true,
    obs: '',
    desayuno: 'TE C/ LECHE + 1/2 MARRAQUETA',
    once: 'TE C/ LECHE + 1/2 MARRAQUETA',
    obsDyo: '',
    colacionPm: true,
    obsColacion: 'CN s/postre de leche; DOBLE',
    hidLiq: 0,
    hidPrep: 'Jugo IDDSI 0 — 1.5 LT',
    hidObs: ''
  }
];

function buildDetallePreparacion(p, codigoTiempo) {
  if (codigoTiempo === 'DESAYUNO') {
    return p.desayuno || '';
  }
  if (codigoTiempo === 'HIDRATACION') {
    return p.hidPrep || '';
  }
  if (codigoTiempo === 'ONCE') {
    if (p.recibeOnce === 0) return 'Sin once';
    return p.once || '';
  }
  if (codigoTiempo === 'COLACION_AM') {
    return '';
  }
  if (codigoTiempo === 'COLACION_PM') {
    const tieneCn = Boolean(p.colacionPm);
    const tieneSupl = Boolean(p.suplemento22);
    if (!tieneCn && !tieneSupl) return '';
    if (tieneCn && tieneSupl) {
      return `Colación Nocturna + Suplemento 22:00 hrs: ${p.suplemento22}`;
    }
    if (tieneSupl) {
      return `Suplemento 22:00 hrs: ${p.suplemento22}`;
    }
    return 'Colación Nocturna';
  }
  if (codigoTiempo !== 'ALMUERZO' && codigoTiempo !== 'CENA') {
    return '';
  }
  const parts = [];
  if (codigoTiempo === 'CENA' && p.recibeCena === 0) {
    return 'Sin cena';
  }
  if (codigoTiempo === 'CENA' && p.prepCenaExtra) {
    parts.push(p.prepCenaExtra);
  }
  parts.push(`${p.cSolido} / Líq: ${p.cLiquido}`);
  parts.push(`Pan: ${p.pan}`);
  if (p.cn) {
    parts.push('C.N.: SÍ');
  }
  return parts.join(' • ');
}

function buildObservacionTiempo(p, codigoTiempo) {
  if (codigoTiempo === 'DESAYUNO') {
    return p.obsDesayuno !== undefined ? p.obsDesayuno : p.obsDyo || '';
  }
  if (codigoTiempo === 'HIDRATACION') {
    return p.hidObs || '';
  }
  if (codigoTiempo === 'ONCE') {
    return p.obsOnce !== undefined ? p.obsOnce : p.obsDyo || '';
  }
  if (codigoTiempo === 'COLACION_AM') {
    return p.obsColacion || '';
  }
  if (codigoTiempo === 'COLACION_PM') {
    const tieneCn = Boolean(p.colacionPm);
    const tieneSupl = Boolean(p.suplemento22);
    if (!tieneCn && !tieneSupl) return '';
    const parts = [];
    if (p.obsColacion) parts.push(p.obsColacion);
    if (tieneSupl) parts.push(`Suplemento 22:00 hrs: ${p.suplemento22}`);
    return parts.join(' • ');
  }
  if (codigoTiempo === 'ALMUERZO') {
    return p.obsAlmuerzo !== undefined ? p.obsAlmuerzo : p.obs || '';
  }
  if (codigoTiempo === 'CENA') {
    return p.obsCena !== undefined ? p.obsCena : p.obs || '';
  }
  return '';
}

function buildRecibeTiempo(p, codigoTiempo) {
  if (codigoTiempo === 'CENA' && p.recibeCena === 0) {
    return 0;
  }
  if (codigoTiempo === 'ONCE' && p.recibeOnce === 0) {
    return 0;
  }
  if (codigoTiempo === 'COLACION_PM') {
    return p.colacionPm || p.suplemento22 ? 1 : 0;
  }
  return 1;
}

function buildIddsiLiquidoTiempo(p, codigoTiempo) {
  if (codigoTiempo === 'HIDRATACION' && p.hidLiq !== undefined) {
    return p.hidLiq;
  }
  return p.liq;
}

module.exports = {
  REGIMENES_OFICIALES,
  PACIENTES_MODULO_1,
  PACIENTES_MODULO_3,
  PACIENTES_MODULO_4,
  GRUPOS_MODULOS: [
    { modulo: 1, lista: PACIENTES_MODULO_1 },
    { modulo: 3, lista: PACIENTES_MODULO_3 },
    { modulo: 4, lista: PACIENTES_MODULO_4 }
  ],
  buildDetallePreparacion,
  buildObservacionTiempo,
  buildRecibeTiempo,
  buildIddsiLiquidoTiempo
};
