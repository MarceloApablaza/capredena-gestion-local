/**
 * @file config/swagger.js
 * @description Especificacion completa OpenAPI 3.0.3 servida dinamicamente en
 * GET /api/docs mediante swagger-ui-express. Documenta esquemas, codigos HTTP,
 * politicas RBAC, limites de velocidad y contratos de datos clinicos en 3FN.
 */

const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title:
      'API Trazabilidad Dietoterapéutica y Alertas Clínicas Tempranas - CAPREDENA Limache',
    version: '1.0.0',
    description:
      'API RESTful sin estado (Stateless JWT) con arquitectura MVC en 3 capas, persistencia relacional en 3FN, cifrado Bcrypt (10 rondas), control RBAC estricto y notificaciones en tiempo real vía Socket.IO (< 2.0s).'
  },
  servers: [
    {
      url: '/',
      description: 'Servidor Institucional Activo (Local o Producción)'
    }
  ],
  // ===========================================================================
  // ESQUEMAS DE DATOS Y CONTRATOS JSON (VALIDACION DE ENTRADA ANTI-XSS / SQLi)
  // ===========================================================================
  components: {
    // Autenticacion Stateless JWT firmada con algoritmo simetrico HS256
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description:
          'Token JWT obtenido en POST /api/auth/login (Roles: CLINICO o PRODUCCION)'
      }
    },
    schemas: {
      // Contrato de inicio de sesion institucional (CP01 / CP10 Rate Limit 5 req/min)
      LoginRequest: {
        type: 'object',
        required: ['correo_institucional', 'password'],
        properties: {
          correo_institucional: {
            type: 'string',
            example: 'nutricion.clinica@capredena.gob.cl'
          },
          password: {
            type: 'string',
            example: 'Clinica2026!'
          }
        }
      },
      RecuperarRequest: {
        type: 'object',
        required: ['correo_institucional'],
        properties: {
          correo_institucional: {
            type: 'string',
            example: 'nutricion.clinica@capredena.gob.cl'
          }
        }
      },
      RestablecerRequest: {
        type: 'object',
        required: ['correo_institucional', 'token_recuperacion', 'nueva_password'],
        properties: {
          correo_institucional: {
            type: 'string',
            example: 'nutricion.clinica@capredena.gob.cl'
          },
          token_recuperacion: {
            type: 'string',
            example: 'TKN-8A4F-CAPR'
          },
          nueva_password: {
            type: 'string',
            example: 'Clinica2026!'
          }
        }
      },
      IngresoPacienteRequest: {
        type: 'object',
        required: [
          'codigo_ficha',
          'numero_sala',
          'numero_cama',
          'id_regimen_actual',
          'id_iddsi_solido',
          'id_iddsi_liquido'
        ],
        properties: {
          codigo_ficha: { type: 'string', example: 'Pac. #071' },
          numero_sala: { type: 'integer', example: 1 },
          numero_cama: { type: 'integer', example: 8 },
          id_regimen_actual: { type: 'integer', example: 1 },
          id_iddsi_solido: { type: 'integer', example: 9 },
          id_iddsi_liquido: { type: 'integer', example: 1 },
          observacion_alergias: {
            type: 'string',
            example: 'Ingreso clínico basal; supervisar tolerancia oral.'
          }
        }
      },
      ModificarMinutaRequest: {
        type: 'object',
        required: ['id_regimen_actual', 'id_iddsi_solido', 'id_iddsi_liquido'],
        properties: {
          id_regimen_actual: { type: 'integer', example: 3 },
          id_iddsi_solido: { type: 'integer', example: 7 },
          id_iddsi_liquido: { type: 'integer', example: 3 },
          observacion_alergias: {
            type: 'string',
            example: 'Ajuste fonoaudiológico a Líquido IDDSI 2 Poco Espeso.'
          },
          motivo_cambio: {
            type: 'string',
            example: 'Evaluación deglutoria matinal'
          }
        }
      },
      AltaClinicaRequest: {
        type: 'object',
        required: ['motivo_alta'],
        properties: {
          motivo_alta: {
            type: 'string',
            example: 'Alta Médica Domiciliaria'
          }
        }
      },
      UsuarioCreateRequest: {
        type: 'object',
        required: ['nombre_completo', 'correo_institucional', 'id_rol', 'password'],
        properties: {
          nombre_completo: { type: 'string', example: 'Nut. Francisca Rojas Díaz' },
          correo_institucional: { type: 'string', example: 'francisca.rojas@capredena.gob.cl' },
          id_rol: { type: 'integer', example: 1, description: '1=CLINICO, 2=PRODUCCION (FK Roles)' },
          estado_activo: { type: 'boolean', example: true },
          password: { type: 'string', example: 'Capredena2026!' }
        }
      },
      UsuarioUpdateRequest: {
        type: 'object',
        required: ['nombre_completo', 'correo_institucional', 'id_rol'],
        properties: {
          nombre_completo: { type: 'string', example: 'Nut. Francisca Rojas Díaz' },
          correo_institucional: { type: 'string', example: 'francisca.rojas@capredena.gob.cl' },
          id_rol: { type: 'integer', example: 2 },
          estado_activo: { type: 'boolean', example: true },
          password: { type: 'string', example: 'NuevaClave2026!' }
        }
      },
      RegimenRequest: {
        type: 'object',
        required: ['nombre_regimen', 'restriccion_nutricional'],
        properties: {
          nombre_regimen: { type: 'string', example: 'Hipocalórico Hiperproteico' },
          restriccion_nutricional: {
            type: 'string',
            example: 'Control energético moderado con refuerzo proteico para rehabilitación.'
          }
        }
      }
    }
  },
  // ===========================================================================
  // DEFINICION DE ENDPOINTS RESTFUL (AUTH, 3 CRUDS 3FN, COCINA Y BIG DATA)
  // ===========================================================================
  paths: {
    // -------------------------------------------------------------------------
    // 1. AUTENTICACION, RECUPERACION DE CLAVE Y CIBERSEGURIDAD (CP01, CP02, CP10)
    // -------------------------------------------------------------------------
    '/api/auth/login': {
      post: {
        tags: ['Autenticación y Seguridad'],
        summary: 'Autenticación institucional con Bcrypt y emisión de JWT (Rate Limit: 5 req/min)',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } }
          }
        },
        responses: {
          200: { description: 'JWT emitido exitosamente junto al rol RBAC.' },
          401: { description: 'Credenciales inválidas.' },
          429: { description: 'Exceso de intentos (> 5 peticiones/minuto por IP).' }
        }
      }
    },
    '/api/auth/recuperar': {
      post: {
        tags: ['Autenticación y Seguridad'],
        summary: 'Genera token temporal único (15 min) para recuperación de contraseña',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RecuperarRequest' }
            }
          }
        },
        responses: {
          200: { description: 'Token temporal generado (incluye dev_token_preview sin SMTP).' },
          404: { description: 'Correo institucional no encontrado.' }
        }
      }
    },
    '/api/auth/restablecer': {
      post: {
        tags: ['Autenticación y Seguridad'],
        summary: 'Restablece contraseña validando token vigente y cifrando con Bcrypt',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RestablecerRequest' }
            }
          }
        },
        responses: {
          200: { description: 'Contraseña actualizada y token invalidado.' },
          400: { description: 'Token inválido, expirado o contraseña débil.' }
        }
      }
    },
    // -------------------------------------------------------------------------
    // 2. CRUD #1: GESTION DE PACIENTES, PRESCRIPCION IDDSI Y ALTAS (CP04-CP06)
    // -------------------------------------------------------------------------
    '/api/pacientes/censo': {
      get: {
        tags: ['Censo y Operaciones Clínicas CRUD'],
        summary: 'Consulta censo activo en 3FN, catálogos IDDSI y camas libres por sala',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Listado completo de pacientes activos y disponibilidad.' },
          401: { description: 'Token ausente o inválido.' }
        }
      }
    },
    '/api/pacientes/ingreso': {
      post: {
        tags: ['Censo y Operaciones Clínicas CRUD'],
        summary: 'CRUD #1 (Solo CLINICO): Registra ingreso hospitalario y emite Socket.IO',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/IngresoPacienteRequest' }
            }
          }
        },
        responses: {
          201: { description: 'Paciente ingresado y registrado en Historial_Minutas.' },
          403: { description: 'Forbidden: Rol PRODUCCION sin permisos de escritura.' },
          409: { description: 'Conflicto: Sala/Cama ocupada o ficha duplicada.' }
        }
      }
    },
    '/api/pacientes/{id}/minuta': {
      put: {
        tags: ['Censo y Operaciones Clínicas CRUD'],
        summary: 'CRUD #2 (Solo CLINICO): Modifica régimen/consistencias IDDSI y emite Socket.IO',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' }
          }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ModificarMinutaRequest' }
            }
          }
        },
        responses: {
          200: { description: 'Prescripción actualizada atómicamente.' },
          400: { description: 'Incoherencia IDDSI líquido vs sólido.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' }
        }
      }
    },
    '/api/pacientes/{id}/alta': {
      patch: {
        tags: ['Censo y Operaciones Clínicas CRUD'],
        summary: 'CRUD #3 (Solo CLINICO): Ejecuta alta clínica, libera cama y preserva Big Data',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' }
          }
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/AltaClinicaRequest' }
            }
          }
        },
        responses: {
          200: { description: 'Alta confirmada y alerta roja despachada a Cocina.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' }
        }
      }
    },
    '/api/pacientes/restaurar-demo': {
      post: {
        tags: ['Censo y Operaciones Clínicas CRUD'],
        summary: 'Solo CLINICO: Restaura limpiamente el censo demo institucional (70 pacientes activos)',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Censo restaurado a 70 activos (Sala 1 Cama 8 libre).' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' }
        }
      }
    },
    // -------------------------------------------------------------------------
    // 3. CRUD #2: GESTION DE USUARIOS INSTITUCIONALES CON ROLES RBAC (CP13)
    // -------------------------------------------------------------------------
    '/api/usuarios': {
      get: {
        tags: ['CRUD #2: Usuarios Institucionales (Roles 3FN)'],
        summary: 'Solo CLINICO: Lista cuentas institucionales y catálogo de Roles RBAC',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Listado de usuarios (sin password_hash) y roles 3FN.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' }
        }
      },
      post: {
        tags: ['CRUD #2: Usuarios Institucionales (Roles 3FN)'],
        summary: 'Solo CLINICO: Crea un nuevo usuario institucional con Bcrypt (10 rondas)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/UsuarioCreateRequest' } }
          }
        },
        responses: {
          201: { description: 'Usuario creado exitosamente con rol FK válido.' },
          400: { description: 'Datos inválidos o contraseña débil.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' },
          409: { description: 'Conflicto: Correo institucional ya registrado.' }
        }
      }
    },
    '/api/usuarios/{id}': {
      put: {
        tags: ['CRUD #2: Usuarios Institucionales (Roles 3FN)'],
        summary: 'Solo CLINICO: Edita nombre, correo, rol RBAC, estado o contraseña de un usuario',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/UsuarioUpdateRequest' } }
          }
        },
        responses: {
          200: { description: 'Usuario actualizado correctamente.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' },
          409: { description: 'Conflicto: Cuenta base protegida o correo duplicado.' }
        }
      },
      delete: {
        tags: ['CRUD #2: Usuarios Institucionales (Roles 3FN)'],
        summary: 'Solo CLINICO: Elimina usuario sin dependencias o bloquea por ON DELETE RESTRICT',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Usuario eliminado físicamente.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' },
          409: { description: 'Bloqueado: cuenta base protegida o referenciada en Historial_Minutas.' }
        }
      }
    },
    // -------------------------------------------------------------------------
    // 4. CRUD #3: CATALOGO MAESTRO REGIMENES — INTEGRIDAD REFERENCIAL 3FN (CP14-CP15)
    // -------------------------------------------------------------------------
    '/api/regimenes': {
      get: {
        tags: ['CRUD #3: Catálogo Regímenes (Integridad 3FN)'],
        summary: 'Lista catálogo Regimenes con conteo real de llaves foráneas en Pacientes e Historial',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Catálogo maestro 3FN con métricas de integridad referencial.' }
        }
      },
      post: {
        tags: ['CRUD #3: Catálogo Regímenes (Integridad 3FN)'],
        summary: 'Solo CLINICO: Crea un nuevo régimen dietoterapéutico maestro (3FN)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/RegimenRequest' } }
          }
        },
        responses: {
          201: { description: 'Régimen incorporado al catálogo maestro y disponible en selectores.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' },
          409: { description: 'Conflicto: Régimen ya existente.' }
        }
      }
    },
    '/api/regimenes/{id}': {
      put: {
        tags: ['CRUD #3: Catálogo Regímenes (Integridad 3FN)'],
        summary: 'Solo CLINICO: Actualiza régimen propagando el cambio por FK sin redundancia 3FN',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/RegimenRequest' } }
          }
        },
        responses: {
          200: { description: 'Régimen actualizado y propagado vía FK a Pacientes y Cocina.' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' }
        }
      },
      delete: {
        tags: ['CRUD #3: Catálogo Regímenes (Integridad 3FN)'],
        summary: 'Solo CLINICO: Elimina régimen libre o bloquea con 409 por ON DELETE RESTRICT (3FN)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Régimen eliminado físicamente (0 referencias FK).' },
          403: { description: 'Forbidden: Rol PRODUCCION bloqueado.' },
          409: { description: 'Integridad Referencial 3FN Activa: bloqueado por ON DELETE RESTRICT.' }
        }
      }
    },
    // -------------------------------------------------------------------------
    // 5. MONITOR MURAL DE COCINA (SOLO LECTURA) Y REPOSITORIO BIG DATA INMUTABLE
    // -------------------------------------------------------------------------
    '/api/cocina/dashboard': {
      get: {
        tags: ['Monitor Mural Cocina (Producción)'],
        summary: 'Obtiene KPIs en vivo, gramos de espesante, series Big Data, alertas 24h y salas',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Consolidado analítico completo para Monitor Mural.' }
        }
      }
    },
    '/api/historial': {
      get: {
        tags: ['Repositorio Big Data e Historial Inmutable'],
        summary: 'Solo CLINICO: Consulta paginada y filtrable de Historial_Minutas',
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'tipo_movimiento',
            in: 'query',
            schema: { type: 'string', enum: ['INGRESO', 'MODIFICACION', 'ALTA'] }
          },
          { name: 'paciente', in: 'query', schema: { type: 'string' } },
          { name: 'fecha_desde', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'fecha_hasta', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'pagina', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limite', in: 'query', schema: { type: 'integer', default: 25 } }
        ],
        responses: {
          200: { description: 'Registros históricos auditados y estadísticas acumuladas.' },
          403: { description: 'Forbidden: Rol PRODUCCION sin acceso a Big Data clínico.' },
          405: { description: 'Method Not Allowed: Historial_Minutas es inmutable (PUT/DELETE bloqueados).' }
        }
      }
    },
    '/api/historial/respaldo': {
      get: {
        tags: ['Repositorio Big Data e Historial Inmutable'],
        summary: 'Solo CLINICO: Exporta respaldo lógico íntegro JSON de las 6 tablas 3FN (sin hashes ni tokens)',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Snapshot JSON descargable de las 6 entidades 3FN con metadatos de integridad.' },
          403: { description: 'Forbidden: Rol PRODUCCION sin privilegios de respaldo.' }
        }
      }
    }
  }
};

module.exports = swaggerSpec;
