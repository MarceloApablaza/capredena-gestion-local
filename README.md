# Sistema Digital de Comunicación y Alerta Visual para Modificaciones Dietoterapéuticas y Consistencias IDDSI — CAPREDENA Limache (Versión Red Local LAN)

**Proyecto de Mejora Continua (PMC) — Internado de Nutrición Clínica (Gestión y Calidad)**  
**Autor:** Marcelo Apablaza Pérez · Carrera de Nutrición y Dietética, Universidad Andrés Bello (Sede Viña del Mar)  
**Establecimiento:** Centro de Salud y Rehabilitación CAPREDENA Limache — Unidad Central de Producción (UCP)  
**Año:** 2026  

> **Confidencialidad y Protección de Datos (Ley N° 20.584 y Ley N° 19.628):** En este repositorio público el padrón de residentes se encuentra **100% seudonimizado (`Residente USR-001` a `Residente USR-051`)**, manteniendo la estructura clínica real de módulos, regímenes, consistencias IDDSI y los 7 tiempos de comida sin exponer identidades civiles ni archivos `.sqlite` o `.env`.

---

## 1. Propósito del Sistema

Eliminar la dependencia de avisos verbales informales y planillas impresas estáticas en la Unidad Central de Producción (UCP) de CAPREDENA Limache, mediante una aplicación web local en red compartida (LAN) sin costos de licenciamiento que sincroniza en tiempo real (< 2 s) las modificaciones dietoterapéuticas y consistencias bajo el **Marco Internacional IDDSI** entre la oficina de Nutrición y la pantalla de Producción.

---

## 2. Principales Funcionalidades

1. **Despliegue 100% Local en Red Interna (LAN) sin Dependencia de Internet:**
   - Arranque con doble clic en `INICIAR_SERVIDOR_LOCAL.bat` (servidor Express + Socket.IO en `0.0.0.0:3000`).
   - Detección automática de IP local y generación dinámica de `ABRIR_SISTEMA_DESDE_RED.html` para acceso desde cualquier estación del establecimiento.
   - Script `HABILITAR_FIREWALL_RED_LOCAL.bat` y guía operativa rápida (`GUIA_USO_RED_LOCAL.txt`).
2. **Gestión de los 3 Módulos Operativos Reales (Módulo 1, Módulo 3 y Módulo 4):**
   - Capacidad base configurable de **25 residentes por módulo** (expansible automáticamente desde el perfil Nutricionista).
   - Catálogo institucional de **11 regímenes dietoterapéuticos** y **10 consistencias normativas IDDSI** (Líquidos 0–4 y Sólidos 3–7).
   - **7 Tiempos de Comida** con conmutación horaria automática en Hora Oficial de Chile (`America/Santiago`): Desayuno, Hidratación + Colación AM (modo pareado), Almuerzo, Once, Cena y Colación PM.
3. **Vistas Diferenciadas por Rol (RBAC + JWT + Bcrypt):**
   - **Perfil Nutricionista (`/clinico.html`):** gestión integral CRUD de residentes por módulo, tiempos de comida, capacidades, personal, catálogo de regímenes, historial auditable, emisión de alertas manuales a TV y configuración de alarmas programadas.
   - **Perfil Producción (`/cocina.html`):** pantalla mural tipo televisor de solo lectura (sin mouse ni teclado), con **3 carruseles verticales sincronizados** (Módulos 1, 3 y 4), reloj oficial de Chile y alertas en vivo.
4. **Sistema de Alertas Visuales y Sonoras + Alarmas Programadas (POES):**
   - Cada ingreso, modificación de régimen/consistencia o alta clínica dispara en tiempo real (`Socket.IO`) un **letrero central rojo** con **señal acústica offline** (Web Audio API) en la pantalla de Producción.
   - Emisión de **alertas manuales inmediatas** y **alarmas horarias programadas** (por ejemplo, recordatorios de lavado clínico de manos POES previo a distribución de almuerzo).

---

## 3. Arquitectura Técnica

- **Backend:** Node.js + Express (MVC + API REST documentada en OpenAPI 3.0 `/api/docs`) + `Socket.IO`.
- **Persistencia:** SQLite transaccional (`better-sqlite3`, modo WAL, `PRAGMA foreign_keys = ON`, 12 tablas relacionales normalizadas + respaldo JSON 3FN en `database/backup.js`).
- **Seguridad:** `bcryptjs` (10 rondas), JWT `HS256`, RBAC (`CLINICO` / `PRODUCCION`), `helmet`, `cors`, `express-rate-limit` y consultas preparadas anti-SQLi.
- **Frontend:** HTML5 semántico, Vanilla CSS3 puro (paleta clara morado/rosado de alto contraste) y JavaScript ES6+ sin dependencias externas.

---

## 4. Estructura del Proyecto

```text
capredena-gestion-local/
├── config/          # database.js, env.js, network.js, swagger.js (OpenAPI 3.0)
├── controllers/     # auth, paciente, modulo, alerta, tiempoComida, usuario, regimen, cocina, historial
├── database/        # seed.js, pacientesRealesData.js (seudonimizado), backup.js, schema_produccion_sql.sql
├── docs/            # diagrama_er_chen.svg/.html, verify_qa.js, reporte_pruebas_qa.md
├── middlewares/     # authMiddleware (JWT/RBAC), securityMiddleware, errorHandler
├── models/          # Alerta, Catalogo, Cocina, Historial, Modulo, Paciente, TiempoComida, Usuario
├── public/          # login.html, clinico.html, cocina.html, css/styles.css, js/ (alertEngine, carouselEngine, etc.)
├── routes/          # Rutas REST API (/api/*)
├── INICIAR_SERVIDOR_LOCAL.bat
├── HABILITAR_FIREWALL_RED_LOCAL.bat
├── ABRIR_SISTEMA_DESDE_RED.html
├── GUIA_USO_RED_LOCAL.txt
├── package.json
└── server.js
```

---

## 5. Instalación y Ejecución Local

```bash
npm install
npm start          # Inicia el servidor local en http://localhost:3000 y en la IP de la red LAN
npm run backup     # Exporta respaldo lógico JSON en database/backups/
```

### Credenciales Iniciales de Demostración
- **Nutricionista (`CLINICO`):** `nutricion.clinica@capredena.gob.cl` / `Clinica2026!`
- **Producción TV (`PRODUCCION`):** `produccion.cocina@capredena.gob.cl` / `Cocina2026!`
