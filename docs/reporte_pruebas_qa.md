# Reporte Técnico Cuantitativo de Pruebas QA (CP01–CP16)

**Proyecto:** Sistema Web de Trazabilidad Dietoterapéutica y Alertas Clínicas Tempranas — CAPREDENA Limache  
**Ejecución automatizada:** `2026-11-28T20:05:39.188Z` (`npm run verify`, entorno `NODE_ENV=production`)  

---

## 1. Resumen Cuantitativo de Cumplimiento

| Indicador de Calidad | Resultado Medido | Meta Exigida | Estado |
| :--- | :---: | :---: | :---: |
| **Casos de prueba ejecutados** | 16 | >= 12 | **CUMPLIDO** |
| **Casos aprobados / fallidos** | 16 aprobados · 0 fallidos | 0 fallidos | **100.0%** |
| **Cobertura Requerimientos Funcionales (RF01–RF10 + 3 CRUDs)** | 100.0% | 100% | **CUMPLIDO** |
| **Cobertura Requerimientos No Funcionales (RNF01–RNF10)** | 100.0% | 100% | **CUMPLIDO** |
| **Peso real de `public/css/styles.css` (RNF01)** | 14494 B (14.15 KB) | < 15.0 KB | **CUMPLIDO** |
| **Contraste WCAG 2.1 Nivel AAA (RNF02)** | 17.38:1 / 11.64:1 | >= 7.0:1 | **CUMPLIDO** |
| **Latencia WebSockets Socket.IO (RNF05)** | 5 ms | < 2,000 ms | **CUMPLIDO** |
| **Densidad de comentarios en español (RNF08)** | 15.3% | >= 15.0% | **CUMPLIDO** |
| **Consulta analítica Big Data e índices (RNF09)** | 5 ms | < 3,000 ms | **CUMPLIDO** |
| **Escritura atómica de auditoría ACID (RNF10)** | 5 ms | < 500 ms | **CUMPLIDO** |
| **Base de datos restaurada al finalizar** | 70 pacientes activos | 70 activos | **CUMPLIDO** |

---

## 2. Matriz Detallada de Resultados (`CP01`–`CP16`)

| Código | Categoría | Prueba Validada | Estado | Tiempo | Evidencia Medida |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **CP01** | Autenticación y Seguridad | Login Bcrypt (10 rondas) y emisión JWT HS256 | **APROBADO** | 116 ms | Hash=$2a$10$..., CLINICO=200, PRODUCCION=200 |
| **CP02** | Autenticación y Seguridad | Recuperación de clave con token temporal de 1 solo uso | **APROBADO** | 130 ms | Token=TKN-6CE1-CAPR, 1er uso=200, 2do uso=400 |
| **CP03** | Control RBAC | Aislamiento estricto rol PRODUCCION (HTTP 403 y Solo Lectura) | **APROBADO** | 10 ms | minuta=403, usuarios=403, regimenes=403, historial=403 |
| **CP08** | Analítica Inteligente | Consolidado Cocina: 70 bandejas, prevalencia disfagia y espesante diario | **APROBADO** | 8 ms | Bandejas=70, Disfagia=24 (34.3%), Espesante=144g/dia |
| **CP04** | CRUD 1: Pacientes | Ingreso Pac. #071 (S1-C08) y bloqueo físico de cama ocupada (S2-C14) | **APROBADO** | 5 ms | Ingreso=201, Colisión S2-C14=409 |
| **CP05** | CRUD 1 + Tiempo Real | Edición Pac. #042 (S2-C14) y alerta Socket.IO < 2.0s en Cocina | **APROBADO** | 5 ms | PUT=200, WS=5ms, Espesante=153.6g |
| **CP06** | CRUD 1 + Big Data | Alta Pac. #033 (S3-C19), liberación cama, alerta roja y traza histórica | **APROBADO** | 5 ms | Alta=200, historial=4->5, WS=5ms |
| **CP07** | Big Data Inmutable | Consulta indexada Historial_Minutas (< 3.0s) y bloqueo 405 PUT/DELETE | **APROBADO** | 5 ms | GET=200 (5ms), índices=4, DELETE/PUT=405/405 |
| **CP09** | Ciberseguridad OWASP | Mitigación SQL Injection mediante Prepared Statements | **APROBADO** | 6 ms | Login SQLi=400, DROP TABLE en obs=200, Pacientes intacta=true |
| **CP10** | Ciberseguridad OWASP | Escape XSS almacenado y Rate Limit anti-fuerza bruta (6° intento = 429) | **APROBADO** | 320 ms | XSS="&lt;script&gt;alert(1)&lt;/script&gt;", login=[401,401,401,401,401,429] |
| **CP11** | Seguridad de Sesión | Temporizador de inactividad 15 min (RF10) y atajo demostración 10s | **APROBADO** | 1 ms | Aviso previo 90s, limpieza JWT, redirección ?motivo=inactividad y Alt+Shift+I activos |
| **CP13** | CRUD 2: Usuarios | Ciclo CRUD completo de Usuarios (Bcrypt, Login, Edit, Delete y protección base) | **APROBADO** | 136 ms | GET=200, POST=201, Login=200, PUT=200, DEL=200, DEL demo=409 |
| **CP14** | CRUD 3: Regímenes 3FN | Ciclo CRUD completo del catálogo maestro Regimenes sin redundancia | **APROBADO** | 11 ms | GET=200 (7 base), POST=201, PUT=200, DEL libre=200 |
| **CP15** | Integridad 3FN | 6 tablas exactas y bloqueo físico FOREIGN KEY ON DELETE RESTRICT | **APROBADO** | 3 ms | FK=1, 6 tablas (Consistencias_IDDSI, Historial_Minutas, Pacientes, Regimenes, Roles, Usuarios), DELETE Regimen#1=409 |
| **CP16** | Respaldo 3FN | Exportación segura de respaldo JSON (6 tablas sin hashes) y bloqueo RBAC | **APROBADO** | 4 ms | CLINICO=200 (389 reg.), PRODUCCION=403, sinHashes=true |
| **CP12** | Calidad y Estándares | CSS3 puro (< 15 KB), AAA, Diagrama Chen, Swagger completo y RNF08 >= 15% | **APROBADO** | 12 ms | styles.css=14494B (14.15 KB), AAA=17.38:1/11.64:1, Chen=true, Swagger=true, RNF08=15.3% |
