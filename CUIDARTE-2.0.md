# Cuidarte 2.0

Seguimiento técnico de la rama `feature/mejoras-profesionales-ui`, iniciado el 13/12/2026.

> Para trabajar hoy, consultá la arquitectura de la tercera etapa y el [registro de pruebas y arranque](CUIDARTE-2.0-MEJORAS.md#arranque-actual-tres-terminales). Los diagnósticos anteriores se mantienen como historial.

## Arquitectura vigente de la tercera etapa

### Entorno y límites de datos

La configuración instalada para validación manual reside en %LOCALAPPDATA%\CuidarteDev\data, fuera de la carpeta sincronizada. El frontend local usa http://localhost:31845 y la API http://localhost:31846. La API valida la base cuidarte_dev, la cuenta dedicada con readWrite limitado a esa base, el replica set cuidarteDev y su puerto 27183 antes de crear índices. El marcador de réplica bloquea el seed. La sesión usa cuidarte_dev_token, HttpOnly, SameSite Lax y JWT exclusivo. El buzón local en mail simula las entregas. FEATURE_HONORARIOS y FEATURE_FINANZAS_AVANZADAS permanecen desactivados. La única conexión de datos para pruebas automáticas es un proceso de MongoDB creado para el ensayo, con el conjunto cuidarteTest, puerto aleatorio y nombre aleatorio bajo el prefijo cuidarte_test_.

### Personas, cuentas e informes

- Cliente representa a la persona atendida habitual. Tipo de persona, tipo y número de documento y preservación de escritura se aplican en altas y modificaciones explícitas. No se convierte un nombre en razón social automáticamente. El correo de contacto puede repetirse. El correo de ingreso sigue siendo único. Paciente y AccesoPaciente siguen vigentes para personas diferenciadas y permisos explícitos. Una asignación administrativa no concede permiso clínico. Los vínculos preexistentes se mantienen.
- La autorización consulta Usuario activo, rol efectivo y tokenVersion. Tanto el cambio de credenciales como un cambio de permisos revocan sesiones previas. Los cambios protegidos se serializan mediante BloqueoOperacion. El restablecimiento de otras cuentas y la asistencia corresponden a superadmin. La acción de deshabilitar es distinta de la eliminación con previsualización de dependencias. Al menos un superadministrador debe permanecer activo una vez que exista. En la copia actual la provisión inicial está pendiente de decisión del titular.
- La recuperación valida el correo, limita solicitudes, guarda el HMAC del código de seis cifras, controla vencimiento e intentos y consume una autorización aleatoria de cinco minutos en una transacción. El historial de auditoría excluye el secreto. PASSWORD_RESET_MINUTES acepta enteros de 1 a 60 y tiene valor predeterminado 10. La configuración de un proveedor HTTPS y el secreto de acceso quedan fuera del repositorio. Los códigos del buzón de desarrollo son sensibles y nunca deben sincronizarse.
- Informe relaciona cliente o paciente, servicio opcional y profesional responsable. Cada versión distingue al autor del profesional. La selección de servicio se vuelve a validar en la API. El historial de cambios sólo acredita asignaciones registradas. El editor compartido usa bloques estructurados. El borrador puede modificarse, la publicación lo incorpora a versiones y cada rectificación requiere motivo. El cliente autorizado consulta la versión vigente. La anulación conserva las versiones y registra el motivo. Las publicaciones se preservan al descartar un borrador de corrección.
- Los documentos institucionales se generan con utils/documentos.js. Los PDF externos se guardan como ArchivoPrivado en PRIVATE_FILES_DIR con identificador interno fuera de la carpeta pública, bajo privados en la réplica. Se comprueba el alcance también al descargar. Se conserva el original, sin añadirle membrete ni firma. Las fotos usan UPLOADS_DIR y quedan separadas de los originales asistenciales. En un alojamiento futuro ambos directorios requieren volumen persistente independiente, respaldo coordinado con MongoDB y prueba de restauración. La política de conservación y purga de archivos clínicos sigue sin definirse. No se ejecuta limpieza de estos originales.

### Servicios y agenda

Las fechas civiles siguen America/Argentina/La_Rioja. La fecha de fin es inclusiva. El inicio de la API, el control periódico cada minuto y las consultas operativas recuperan vencidos incluso después de una interrupción. Se actualizan sólo activos y pausados con fecha final anterior al día actual, en una transacción con evento finalizacion_automatica por servicio. Los cancelados y los importes se mantienen. Un alta ya vencida exige confirmación y queda finalizada. La agenda calcula recurrencias a partir de días, período, pausas y cierre operativo. Los servicios antiguos sin fecha de cierre fiable quedan señalados para revisión. La agenda reconstruye programación y no acredita asistencia efectiva.

### Pagos y caja compartida

1. Una cobertura por servicio conserva el historial embebido de pagos en pesos. Para operar se valida el importe y se calcula en centavos enteros. En una transacción se comprueban el saldo y el acumulado, se registra un movimiento de ingreso, se vincula el pago, se recalcula la cobertura y se audita. Para reintentos se reutiliza la misma operación. La fecha de finalización del servicio no cancela la deuda.
2. Caja es el período compartido de movimientos. El primer ingreso administrativo habilitado o la operación financiera reutiliza la abierta o la inicia. Un índice único parcial sobre abierta y el bloqueo transaccional protegen la concurrencia. El egreso nace en la caja sin obligación ni cuenta obligatoria. El flujo neto es ingresos menos egresos y se desglosa por medio. Las cuentas y cierres financieros anteriores se conservan por separado.
3. El cierre requiere confirmación manual, caja abierta y cantidad de movimientos sin cambios. Guarda resumen, responsables, fecha, observaciones y versión del documento, y abre otra caja en cero dentro de la misma transacción. Los importes, datos descriptivos y responsables de cada movimiento se conservan con la operación. Una corrección posterior produce una contrapartida vinculada en la caja actual. La reimpresión lee la caja original y sus movimientos. No se reasignan pagos anteriores ni se generan períodos ficticios.
4. Las cuentas, obligaciones, honorarios, conciliaciones y archivos de movimientos permanecen preservados. El modo simplificado oculta estas funciones y restringe las escrituras avanzadas. Los PDF asistenciales siguen disponibles. CAM-027 sólo releva inconsistencias y mantiene los pagos históricos consultables.

### Informe de migración local · etapa 3 v1

| Área | Incorporaciones compatibles y efecto |
|---|---|
| Usuario, Cliente y Profesional | Campos de recuperación, solicitud de asistencia e identificación. Sin reescritura global de perfiles, hashes ni roles. |
| Servicio | Historial profesional, pausas y cierre operativo. Índice por estado y fechaFin. El primer arranque puede finalizar servicios vencidos y escribir auditoría. |
| Cobertura y Movimiento | Vínculo de pago y movimiento con caja, operación y responsable. Saldo posterior sólo para pagos que lo acreditan. Índice de caja y creación, operación y sentido únicos y referencia de reversión única bajo filtro. |
| Caja | Colección de períodos, número único, una única abierta y orden por cierre. Ningún saldo de una cuenta previa se traslada. |
| Informe y ArchivoPrivado | Cliente directo, identidad registrada, autor por versión y anulación. Índices por servicio y por cliente, estado y actualización. Se conservan versiones y referencias existentes. |
| Auditoria y BloqueoOperacion | Eventos de sistema y de operadores, serialización de operaciones relacionadas. |

**Ensayo y aplicación local.** Con la instancia de desarrollo activa, autenticada y la API detenida, usar `node scripts/preflight-local.js --dry-run` desde el backend con la raíz de desarrollo configurada. Este diagnóstico revisa modelos, índices y archivos en modo lectura. Preparar y verificar un respaldo privado antes del arranque, que crea índices faltantes y regulariza servicios vencidos. La copia y la recuperación quedan en el procedimiento local autorizado, fuera de la versión distribuida.

**Riesgos pendientes.** No activar la versión fuera del equipo hasta validar la copia manualmente, revisar los 31 cobros vigentes sin movimiento y 4 sobrepagos, la asistencia administrativa, las tres fotografías faltantes y los volúmenes externos. Sin autorización para regularizar importes ni reconstruir cierres o asignaciones sin evidencia. Una futura operación en producción requiere su propio respaldo, ensayo aislado y aprobación.

## Restricción sobre la base del cliente

El MongoDB configurado actualmente contiene datos reales del cliente. Queda fuera de las tareas de desarrollo y verificación. Para probar la aplicación, ensayar migraciones o ejecutar reconciliaciones, usá una instancia independiente y descartable con datos sintéticos. El archivo `.env` actual se debe tratar como configuración de producción. Verificá que no se cargue al iniciar una prueba local.

## Diagnóstico inicial

- El frontend Next.js 15.4 usa React 19 y consume una API Express 5 con Mongoose 8. Hay perfiles de cliente, profesional, usuario y asignación. El panel ya incluye agenda, servicios, coberturas y registro de cobros parciales. Los portales de cliente y profesional muestran páginas iniciales sin flujos operativos.
- La rama ya tenía diez archivos modificados en fotos y acciones administrativas. El backend tenía 50 pruebas que pasaban. ESLint informó tres advertencias en imágenes y el build local se detuvo al descargar Geist.
- El flujo de fotos usa `POST /api/upload` con el campo `foto`, un archivo público del servidor y una segunda operación para actualizar el perfil. Con `parts: 1`, la versión instalada de Busboy emite `partsLimit` al alcanzar la primera parte y Multer lo trata como error. El validador también rechazaba la extensión `.jpeg`. La ubicación `UPLOADS_DIR` preexistente depende del volumen disponible en el servidor.
- Los endpoints de eliminación definitiva heredados admitían el rol `admin`. Las consultas de asignaciones por perfil se protegían con sesión, pero sin exigir permiso administrativo o titularidad.
- La cobertura conserva sus pagos junto al total del servicio. Todavía faltan el libro de caja, la conciliación, los cierres, los honorarios, los informes versionados y las exportaciones compartidas.

## Orden de trabajo

| Fase | Estado inicial |
| --- | --- |
| Auditoría y estabilización | Primera entrega verificada localmente. Se corrigieron el multipart, el soporte de `.jpeg`, la marca y la compilación sin descargas de fuentes. |
| Permisos y administración | Parcial. Eliminación de los cinco endpoints existentes reservada a `superadmin`, consultas administrativas de asignaciones protegidas y reactivación de clientes y profesionales. Faltan auditoría persistente, eliminación de otras entidades y resolución de dependencias históricas. |
| Pacientes y responsables | Pendiente. Modelar identidades y autorizaciones explícitas con revisión de datos ambiguos. |
| Finanzas | Parcial. Las coberturas impagas y parciales preceden a las cobradas. Pendientes el libro de movimientos, la migración simulable, la conciliación, los cierres y los reportes. |
| Informes y portales | Pendiente. Archivos privados, permisos por recurso, publicación y rectificaciones. |
| Documentos, panel y validación | Pendiente. PDF A4, Excel, tablas reutilizables, tablero, pruebas integrales y documentación. |

La automatización de honorarios, el membrete definitivo y la política de conservación documental requieren definiciones del propietario. La persistencia entre despliegues requiere verificación por separado en la infraestructura de destino.

## Verificación local y configuración

- Usá los archivos `.env.example` para configurar un MongoDB de desarrollo y la URL local del backend. `JWT_SECRET` se configura localmente. Para instalar las dependencias, ejecutá `npm ci` en cada aplicación. El backend prueba con `npm test`. El frontend valida con `npm run lint` y `npm run build`.
- La suite HTTP inicia Express en un puerto temporal, usa un directorio temporal y sustituye el acceso a MongoDB con datos sintéticos. Cubre carga, lectura pública, creación y reemplazo de fotos, conservación ante fallos, permisos de eliminación, reactivación y orden de coberturas. El build de Next.js sirvió la portada, tres páginas administrativas y los tres iconos por HTTP local. Falta repetir los flujos completos con un MongoDB descartable y realizar la verificación visual en navegador.
- Para fotos públicas, `UPLOADS_DIR` debe apuntar a un directorio exclusivo para imágenes. Si se configura un volumen persistente, respaldá y copiá primero las fotos existentes manteniendo sus nombres y verificá lectura, escritura y recuperación tras reinicio. Los originales históricos con nombre anterior conservan su URL. Al reemplazar o quitar una foto, el backend elimina la anterior si la generó el sistema de cargas actual y ya no tiene referencias. Falta una reconciliación para cargas abandonadas tras un cierre de la aplicación.
- La integración nueva incorpora `sharp` para decodificar, orientar y redimensionar las fotos sin copiar metadatos del original. La interfaz usa su pila de fuentes de sistema, incluida Arial, para que el build y la vista funcionen sin Google Fonts. Los iconos se generaron a partir del recurso gráfico existente.
- La admisión de archivos públicos corresponde únicamente al módulo de fotos. Los informes clínicos y comprobantes privados siguen pendientes de un almacenamiento autenticado independiente. El correo de recuperación sigue sin proveedor configurado.

## Continuación del 14/12/2026

### Permisos, eliminaciones y auditoría

- `utils/eliminacionAdministrativa.js` comparte la revisión previa y la eliminación para clientes, profesionales, usuarios, tipos de servicio, asignaciones, servicios, coberturas y pacientes. Las operaciones que afectan dependencias requieren revisar y confirmar el mismo impacto. Los servicios cerrados pueden conservar identificadores históricos. Los servicios operativos requieren reasignación o cierre, y las coberturas con importes o historial de cobros se conservan.
- `models/Auditoria.js`, `utils/operaciones.js` y `routes/auditoria.js` guardan actor, rol, operación, entidad, fecha, resultado y códigos de impacto. Las eliminaciones y sus eventos se confirman en la misma transacción. Las transiciones administrativas de usuarios usan el mismo bloqueo para proteger al último superadministrador. Las consultas generales de agenda requieren rol administrativo.
- El flujo HTTP en MongoDB temporal verificó el rechazo del administrador común, la confirmación para el superadministrador, el snapshot de una prestación cerrada y la persistencia simultánea de auditoría. Está pendiente consolidar la verificación global de flujos, incluidas las pantallas y dependencias que agregan las fases posteriores.

### Pacientes y responsables

- `models/Paciente.js`, `models/AccesoPaciente.js`, `utils/accesoPaciente.js` y `routes/pacientes.js` permiten gestionar personas asistidas y autorizar explícitamente clientes o profesionales. La autorización de informes es independiente del vínculo básico. `models/Servicio.js` agrega un paciente opcional para que el historial anterior siga siendo legible.
- El entorno real temporal verificó la creación con un vínculo explícito y la ausencia de permisos de informes predeterminados. Los clientes históricos se conservan y la asociación a un paciente exige revisión administrativa.

### Finanzas

- `models/Finanzas.js`, `utils/finanzas.js`, `services/cobros.js` y `routes/finanzas.js` incorporan cuentas, movimientos en centavos, obligaciones manuales, conciliación y cierres. Elegir cuenta, fecha e importe forma parte del cobro. La transacción actualiza cobertura, movimiento y auditoría. Se deduplican reintentos. La anulación de cobros nuevos genera un movimiento de reversión.
- La integración real verificó dos solicitudes concurrentes del mismo cobro, saldo y estado parcial correctos, y bloqueo de una reversión durante el cierre. La declaración de honorarios sigue siendo manual. Los cobros históricos se conservan en coberturas y necesitan conciliación para derivar movimientos si falta cuenta o fecha operativa.

### MongoDB descartable

- `test/mongo.integration.test.js` inicia un servidor independiente con un conjunto de réplica local, un puerto dinámico y un directorio nuevo, verificando los flujos con documentos sintéticos. Usá `CUIDARTE_TEST_MONGOD` con la ruta al binario y corré `node --test test/mongo.integration.test.js` desde el backend. La prueba no admite una URI externa. El ZIP oficial utilizado para validar la suite fue verificado por SHA-256. [Instalación oficial mediante ZIP para Windows](https://www.mongodb.com/docs/v8.0/tutorial/install-mongodb-on-windows-zip/)

### Archivos, informes, portales y documentos

- `utils/archivosPrivados.js` y `models/ArchivoPrivado.js` guardan PDF originales en una ubicación independiente. La API registra hash, tamaño y número de páginas y verifica la integridad al descargar. Los comprobantes se adjuntan al movimiento. Los documentos quedan accesibles por su contexto y rol, con autenticación y sin caché pública. Para la persistencia se necesitan rutas de volumen independientes, respaldos coordinados de MongoDB y de ambos directorios, y una prueba de reinicio antes de habilitar el entorno real.
- `models/Informe.js` y `routes/informes.js` separan el borrador de las versiones publicadas. Los clientes requieren autorización activa para el paciente y permiso de informe. `routes/portal.js` proyecta perfil, pacientes y prestaciones con los campos necesarios. `components/InformesPanel.js` ofrece edición por bloques, vista previa y consulta de versiones. `components/PrivatePdfPreview.js` dibuja el PDF externo en un lienzo con PDF.js, con anotaciones, XFA y evaluación de código deshabilitadas. La descarga autenticada conserva los bytes originales. [API de renderizado de PDF.js](https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html)
- `utils/documentos.js` centraliza el PDF A4 y la exportación `.xlsx`, con logo institucional configurable y celdas numéricas y de fechas. Las exportaciones cubren caja, coberturas, obligaciones y cierres. La integración real verificó filtros, borradores y rectificaciones, revocación de acceso, igualdad binaria del PDF original, autorización de comprobantes y tipos de las celdas de la exportación.
- `app/admin/finanzas` integra coberturas, obligaciones, caja y cierres. Los honorarios y pagos de una cobertura se gestionan también desde el mismo contexto. `app/admin/clientes/PacientesClienteModal.js` reúne asignaciones, pacientes, responsables, permisos e informes. `routes/resumen.js` genera las prioridades de Inicio con cifras reales. Las tablas de clientes, profesionales, coberturas, servicios y usuarios comparten paginación. La búsqueda insensible a acentos y los filtros de estado se aplican en las cinco vistas. Las colecciones operativas principales mantienen las consultas del listado existente; la paginación del servidor queda disponible en caja y auditoría.

### Operación y recuperación

- `scripts/reconciliar-fotos.js` simula por defecto y revisa exclusivamente las fotos generadas con UUID al menos siete días atrás. La aplicación requiere `--aplicar --confirmar-base=<base>`. Revisá la simulación con el repositorio de fotos montado y usá una ventana sin altas o cambios de fotos para el modo de aplicación. La limpieza de fotografías históricas utiliza una revisión independiente.
- `scripts/revisar-cobros-historicos.js` produce un listado interno para conciliar pagos anteriores que todavía no tienen referencia de caja. Se conserva la fecha registrada y se señalan la cuenta y la fecha operativa faltantes. La asociación de un cobro histórico requiere evidencia o revisión administrativa.
- `utils/resetEmail.js` habilita un envío HTTPS a un servicio de correo autorizado cuando se configuran las tres variables `PASSWORD_RESET_*`. El proveedor recibe `action`, `email`, `name`, `resetUrl` y `expiresAt` mediante `POST` con autenticación Bearer. La disponibilidad real del servicio se valida al configurarlo. La API limita intentos por IP y revisa el origen de las mutaciones del navegador.

### Dependencias y preparación del entorno

- Se actualizaron Next.js dentro de la línea 15, Mongoose a 9 y dependencias de archivos y compilación por los avisos reportados por `npm audit`. El backend requiere Node.js 20.19 o posterior. El build web requiere Node.js 22.13 o posterior por PDF.js. Ambas aplicaciones se validaron con Node.js 24. El backend usa transacciones y necesita MongoDB configurado como conjunto de réplica. [Guía de migración de Mongoose 9](https://mongoosejs.com/docs/migrating_to_9.html)
- Tras instalar las versiones corregidas, `npm audit --omit=dev` devolvió cero vulnerabilidades en ambas aplicaciones. El chequeo describe la base de avisos consultada en el momento de la ejecución. Las configuraciones remotas y credenciales permanecen fuera de esta entrega.
- Para integrar posteriormente, respaldá MongoDB y ambos volúmenes, probá la restauración en un entorno aislado, instalá desde los dos archivos de bloqueo y corré la suite antes de promover el código. Corré la simulación de fotos y el inventario de cobros históricos primero. Probá reinicio, recuperación por correo, permisos y descarga segura en un entorno de ensayo con datos sintéticos.

### Pendientes de decisión y aceptación

- Los honorarios se registran por el valor acordado. El cálculo automático requiere la regla comercial. Los documentos financieros identifican su uso interno. El perfil del cliente admite datos fiscales opcionales. La integración con ARCA requiere definir tratamiento tributario, tipos de comprobantes, puntos de venta y numeración.
- Los informes conservan el historial y los originales. Antes de trabajar con historias reales, hace falta una política aprobada de guarda, consentimiento, revocación, acceso por responsables y ejercicio de derechos. [Protección de datos personales](https://www.argentina.gob.ar/normativa/nacional/ley-25326-64790/actualizacion) · [Derechos del paciente](https://www.argentina.gob.ar/normativa/nacional/160432/actualizacion)
- El chequeo visual con datos sintéticos cubrió el formulario de cobertura a 1248 y 390 píxeles y el contexto de pacientes a 768 y 1024 píxeles. Se corrigió y volvió a comprobar el contraste del diálogo. El navegador mostró el saldo pendiente, las acciones en contexto y dos páginas del PDF externo de prueba. La matriz completa de navegadores, dispositivos y casos de uso queda como verificación previa a la activación comercial.

### Resultado de validación

- 73 pruebas aprobadas con Node.js 24, incluida la suite que inicia MongoDB 8.0.40 en loopback con una réplica y un directorio nuevos. Se verificaron la eliminación con historial, las autorizaciones clínicas, la reconciliación de fotos, las reversiones y transferencias, la deduplicación concurrente, la integridad de PDF y la generación de Excel. Se usaron datos sintéticos en todas las operaciones de la suite.
- ESLint, build de producción local, compatibilidad entre manifiestos y archivos de bloqueo, `git diff --check` y revisión de la presencia de archivos o patrones de credenciales terminaron satisfactoriamente. La compilación local generó 18 rutas. `npm audit --omit=dev` informó cero vulnerabilidades en ambas aplicaciones con el registro consultado.
- Rama local `feature/mejoras-profesionales-ui`. El trabajo queda disponible para revisión local. La verificación de volúmenes entre reinicios, la activación del proveedor de correo y la conciliación de cobros con información comercial real requieren un entorno de ensayo y las definiciones documentadas.

### Inventario de la rama local

Incluye la estabilización previa y las fases de esta continuación.

<details>
<summary>Archivos de la rama local</summary>

| Archivo | Estado |
| --- | --- |
| `.gitignore` | Modificado |
| `CUIDARTE-2.0.md` | Nuevo |
| `cuidarte-backend/.env.example` | Nuevo |
| `cuidarte-backend/assets/logo-institucional.png` | Nuevo |
| `cuidarte-backend/index.js` | Modificado |
| `cuidarte-backend/middleware/limitRequests.js` | Nuevo |
| `cuidarte-backend/models/AccesoPaciente.js` | Nuevo |
| `cuidarte-backend/models/ArchivoPrivado.js` | Nuevo |
| `cuidarte-backend/models/Asignacion.js` | Modificado |
| `cuidarte-backend/models/Auditoria.js` | Nuevo |
| `cuidarte-backend/models/BloqueoOperacion.js` | Nuevo |
| `cuidarte-backend/models/Cliente.js` | Modificado |
| `cuidarte-backend/models/Cobertura.js` | Modificado |
| `cuidarte-backend/models/Finanzas.js` | Nuevo |
| `cuidarte-backend/models/Informe.js` | Nuevo |
| `cuidarte-backend/models/Paciente.js` | Nuevo |
| `cuidarte-backend/models/Profesional.js` | Modificado |
| `cuidarte-backend/models/Servicio.js` | Modificado |
| `cuidarte-backend/models/Usuario.js` | Modificado |
| `cuidarte-backend/package-lock.json` | Modificado |
| `cuidarte-backend/package.json` | Modificado |
| `cuidarte-backend/routes/agenda.js` | Modificado |
| `cuidarte-backend/routes/asignaciones.js` | Modificado |
| `cuidarte-backend/routes/auditoria.js` | Nuevo |
| `cuidarte-backend/routes/clientes.js` | Modificado |
| `cuidarte-backend/routes/coberturas.js` | Modificado |
| `cuidarte-backend/routes/finanzas.js` | Nuevo |
| `cuidarte-backend/routes/informes.js` | Nuevo |
| `cuidarte-backend/routes/pacientes.js` | Nuevo |
| `cuidarte-backend/routes/portal.js` | Nuevo |
| `cuidarte-backend/routes/profesionales.js` | Modificado |
| `cuidarte-backend/routes/resumen.js` | Nuevo |
| `cuidarte-backend/routes/servicios.js` | Modificado |
| `cuidarte-backend/routes/tiposServicio.js` | Modificado |
| `cuidarte-backend/routes/upload.js` | Modificado |
| `cuidarte-backend/routes/usuarios.js` | Modificado |
| `cuidarte-backend/scripts/promote-superadmin.js` | Modificado |
| `cuidarte-backend/scripts/reconciliar-fotos.js` | Nuevo |
| `cuidarte-backend/scripts/revisar-cobros-historicos.js` | Nuevo |
| `cuidarte-backend/services/cobros.js` | Nuevo |
| `cuidarte-backend/services/reportesOperativos.js` | Nuevo |
| `cuidarte-backend/test-support/transaction.js` | Nuevo |
| `cuidarte-backend/test/authorization.test.js` | Modificado |
| `cuidarte-backend/test/deleteEndpoints.test.js` | Modificado |
| `cuidarte-backend/test/mongo.integration.test.js` | Nuevo |
| `cuidarte-backend/test/servicioCoberturaSync.test.js` | Modificado |
| `cuidarte-backend/test/upload.test.js` | Nuevo |
| `cuidarte-backend/test/validateImage.test.js` | Modificado |
| `cuidarte-backend/utils/accesoPaciente.js` | Nuevo |
| `cuidarte-backend/utils/archivosPrivados.js` | Nuevo |
| `cuidarte-backend/utils/documentos.js` | Nuevo |
| `cuidarte-backend/utils/eliminacionAdministrativa.js` | Nuevo |
| `cuidarte-backend/utils/finanzas.js` | Nuevo |
| `cuidarte-backend/utils/operaciones.js` | Nuevo |
| `cuidarte-backend/utils/publicPhotos.js` | Nuevo |
| `cuidarte-backend/utils/recalcularCobertura.js` | Modificado |
| `cuidarte-backend/utils/resetEmail.js` | Nuevo |
| `cuidarte-backend/utils/validateImage.js` | Modificado |
| `cuidarte-web/.env.example` | Nuevo |
| `cuidarte-web/.gitignore` | Modificado |
| `cuidarte-web/22.13.0` | Nuevo |
| `cuidarte-web/app/admin/auditoria/page.js` | Nuevo |
| `cuidarte-web/app/admin/clientes/ClienteModal.js` | Modificado |
| `cuidarte-web/app/admin/clientes/PacientesClienteModal.js` | Nuevo |
| `cuidarte-web/app/admin/clientes/page.js` | Modificado |
| `cuidarte-web/app/admin/coberturas/GestionPagosModal.js` | Modificado |
| `cuidarte-web/app/admin/coberturas/HonorariosServicio.js` | Nuevo |
| `cuidarte-web/app/admin/coberturas/page.js` | Modificado |
| `cuidarte-web/app/admin/finanzas/page.js` | Nuevo |
| `cuidarte-web/app/admin/layout.js` | Modificado |
| `cuidarte-web/app/admin/page.js` | Modificado |
| `cuidarte-web/app/admin/Prioridades.js` | Nuevo |
| `cuidarte-web/app/admin/profesionales/page.js` | Modificado |
| `cuidarte-web/app/admin/profesionales/ProfesionalModal.js` | Modificado |
| `cuidarte-web/app/admin/servicios/page.js` | Modificado |
| `cuidarte-web/app/admin/servicios/ServicioFormModal.js` | Modificado |
| `cuidarte-web/app/admin/usuarios/page.js` | Modificado |
| `cuidarte-web/app/cambiar-password/page.js` | Modificado |
| `cuidarte-web/app/cliente/layout.js` | Modificado |
| `cuidarte-web/app/cliente/page.js` | Modificado |
| `cuidarte-web/app/globals.css` | Modificado |
| `cuidarte-web/app/layout.js` | Modificado |
| `cuidarte-web/app/panel/page.js` | Modificado |
| `cuidarte-web/app/profesional/layout.js` | Modificado |
| `cuidarte-web/app/profesional/page.js` | Modificado |
| `cuidarte-web/components/AdminAuthContext.js` | Modificado |
| `cuidarte-web/components/AdminLoading.js` | Modificado |
| `cuidarte-web/components/AdminTableControls.js` | Nuevo |
| `cuidarte-web/components/DeletePermanentlyButton.js` | Modificado |
| `cuidarte-web/components/InformesPanel.js` | Nuevo |
| `cuidarte-web/components/Modal.js` | Modificado |
| `cuidarte-web/components/PortalAsistencial.js` | Nuevo |
| `cuidarte-web/components/PrivatePdfPreview.js` | Nuevo |
| `cuidarte-web/components/ProfesionalesGrid.js` | Modificado |
| `cuidarte-web/components/RecordStatusFilter.js` | Nuevo |
| `cuidarte-web/eslint.config.mjs` | Modificado |
| `cuidarte-web/lib/api.js` | Modificado |
| `cuidarte-web/lib/regional.js` | Nuevo |
| `cuidarte-web/lib/search.js` | Nuevo |
| `cuidarte-web/next.config.mjs` | Modificado |
| `cuidarte-web/package-lock.json` | Modificado |
| `cuidarte-web/package.json` | Modificado |
| `cuidarte-web/public/apple-touch-icon.png` | Nuevo |
| `cuidarte-web/public/favicon-192.png` | Nuevo |
| `cuidarte-web/public/favicon.png` | Modificado |

</details>

## Entorno de desarrollo independiente (CAM-006)

En desarrollo no se utiliza el archivo `.env` anterior. Desde `cuidarte-backend`, ejecutar `npm run dev:mongo` con MongoDB instalado (o configurar `CUIDARTE_DEV_MONGOD` con la ruta al ejecutable `mongod`). Mantener esa terminal abierta. En otra terminal ejecutar `npm run dev:seed` y luego `npm run dev`. El seed incorpora únicamente datos ficticios; repetirlo crea los registros faltantes sin sobrescribir los existentes. Desde `cuidarte-web` ejecutar `npm run dev` y abrir `http://localhost:31845`. Se reserva ese puerto porque el 3000 ya estaba ocupado por otro proceso.

El ejecutable local verificado se encuentra en `%LOCALAPPDATA%\CuidarteDev\bin\mongod.exe`. Los comandos completos para Git Bash y PowerShell, junto con la prueba de persistencia tras reiniciar el replica set, están registrados en [CUIDARTE-2.0-MEJORAS.md](./CUIDARTE-2.0-MEJORAS.md#procedimiento-exacto-para-arrancar-en-windows).

- Base `cuidarte_dev`, replica set `cuidarteDev`, puerto MongoDB 27183, API 31846. El bootstrap crea credenciales exclusivas y el archivo ignorado `cuidarte-backend/.env.development.local`. Los usuarios de muestra son `superadmin@example.test`, `admin@example.test`, `cliente1@example.test`, `cliente2@example.test`, `profesional1@example.test` y `profesional2@example.test`, con contraseña proveniente de `DEV_SEED_PASSWORD` en ese archivo. Si se desea personalizarla, definirla antes del primer seed. Los datos existentes se preservan al repetir el seed.
- `.local-dev` almacena la base, credenciales locales, fotos, documentos privados y recuperación de contraseña simulada (JSON en `mail`, solo dominios `example.test`). No copiar estos archivos a producción. Para reiniciar completamente el entorno de prueba: detener su proceso Mongo local y API, respaldar o renombrar el directorio `.local-dev` junto con `.env.development.local`; volver a ejecutar el bootstrap y el seed. No borrar archivos del proyecto ni usar la configuración anterior.
- Test: `npm test` desde backend. Para incluir la integración real descartable, definir `CUIDARTE_TEST_MONGOD` con la ruta al ejecutable. El test crea una base de nombre único y replica set efímero en loopback; no recibe URI de producción ni de desarrollo. Frontend: `npm test`, `npm run lint`, `npm run build`.
- Validación de aislamiento: el arranque de desarrollo exige nombre `cuidarte_dev`, host local y replica set indicados (o Atlas explícito), usuario dedicado, JWT exclusivo y rol autenticado único `readWrite` limitado a esa base. Sin ese cumplimiento falla antes de inicializar índices. La API sólo acepta los orígenes locales de desarrollo y la sesión local usa su propia cookie.
- Atlas opcional, requiere intervención del propietario: desde Atlas, crear un usuario de base de datos `cuidarte_dev_app` con contraseña nueva, rol `readWrite` limitado a `cuidarte_dev`, sin roles sobre otras bases. Definir en `.env.development.local` `APP_ENV=development`, `DB_NAME=cuidarte_dev`, `DEV_ATLAS_HOST` igual al host SRV autorizado, `MONGO_URI` con ese usuario, contraseña codificada y ruta `/cuidarte_dev`, `JWT_SECRET` y `DEV_SEED_PASSWORD` exclusivos. Habilitar exclusivamente el acceso de red requerido por el propietario. No usar la URI ni el usuario de producción. Después, ejecutar seed y API, sin iniciar el Mongo local. No se creó ninguna infraestructura o usuario remoto.
- Producción futura: configurar explícitamente `APP_ENV=production`, `MONGO_URI`, `DB_NAME`, `JWT_SECRET`, `UPLOADS_DIR`, `PRIVATE_FILES_DIR`, `FRONTEND_ORIGINS` y configuración real de correo en la plataforma de alojamiento autorizada. No hay fallback automático al archivo `.env` anterior. Los scripts administrativos productivos requieren `--produccion` y, para escritura, `--confirmar-base=<nombre>`, además de los controles propios de cada script.

## Cuarta etapa · Operaciones y página pública

### Operación y deuda

Servicios y Cobertura tienen ciclos separados. El administrador o superadministrador revisa en BalanceModal el servicio, cliente, total, cobrado y saldo. La API comprueba el rol y usa el estado persistido. Un cobro crea su movimiento de caja en la misma operación. Una reversión corrige un cobro. Anular el saldo extingue únicamente el remanente exigible y no mueve dinero.

- POST /api/coberturas/:id/anular-saldo recibe operacion (UUID), confirmar (booleano verdadero), saldoEsperado (entero de centavos) y motivoAnulacion. DELETE /api/servicios/:id usa el mismo contrato de confirmación con motivoCancelacion. Sólo ante deuda positiva exige decision igual a mantener o anular. En este último caso requiere ambos motivos y permite que coincidan. Una cancelación con todo abonado no devuelve dinero.
- services/anulaciones.js adquiere los documentos de bloqueo de administración y finanzas en ese orden. La edición del precio usa el mismo orden y los pagos y reversiones toman el financiero. La transacción de réplica compara el saldo y la suma de pagos vigentes al anular, conserva una instantánea en Cobertura y deja una o dos filas de Auditoria asociadas al UUID. Una huella distingue los reintentos de las reutilizaciones incompatibles. Si el saldo cambió, la interfaz indica volver a revisar. Una falla de auditoría revierte la operación completa.
- utils/saldo.js calcula contratado menos cobrado neto menos anulado en centavos enteros. Los importes previos en pesos se leen sin reescribirlos. Si no hay anulación, se descuentan cero centavos. Se conservan saldos negativos como sobrepagos para revisión. Nunca se corrige deuda antigua automáticamente. Una deuda impaga o parcial sólo puede vencer con saldo positivo. Pago completo, anulado y cerrado_anulacion son distintos. Anular impide modificar importes y revertir pagos que regenerarían deuda. Recuperarla requeriría otra decisión y trazabilidad específica.
- La consulta administrativa de Finanzas separa pendientes, registrados y anulaciones, además de Caja e historial. GET /api/finanzas/pagos?vista=anulaciones entrega la instantánea y admite filtros, PDF y Excel por /pagos/pdf y /pagos/xlsx. El tablero invalida recursos después de mutaciones. Los motivos se reservan a administración. En los portales se conserva el alcance previo sin información administrativa de cobros.

### Composición de la portada

app/page.js sirve el contenido y los metadatos de la portada. app/landing.css acota la paleta y las animaciones a .cu-home. Los fondos completos alternan blanco, azul #17476B y azul profundo #102F46. Verde #08786E para interacción en claro, menta #A9E6DA para interacción en oscuro, #334155 y #E2E8F0 para lectura. Se utiliza el logo original y fotografías institucionales desde public. Next Image reserva las dimensiones, prioriza la foto inicial y carga el resto bajo demanda. Se excluyen rutas privadas de indexación mediante cabecera X-Robots-Tag.

PublicNavigation indica la sección actual, compensa la barra fija y permite cerrar el menú con Escape. HomeCarousel comparte controles, posición, flechas, Inicio, Fin, arrastre y desplazamiento táctil nativo con ajuste por tarjeta. Sin avance automático. Las animaciones CSS de entrada, trazo y desplazamiento de imagen se limitan a quienes permiten movimiento. IntersectionObserver activa entradas una vez. Los textos permanecen visibles por defecto y los desplegables de preguntas usan details y summary nativos.

lib/landing.mjs concentra servicios, canales institucionales, navegación, preguntas y testimonios. Para activar testimonios, revisar permisos y cargar entradas aprobadas con text y sólo los campos opcionales autorizados name, relation, photo y rating. Publicar imágenes autorizadas en public sin metadatos personales. Con cero entradas se omiten sección y enlace. No hay estadísticas ni valoraciones generadas.

ProfesionalesGrid solicita una vez GET /api/profesionales/publicos, sin cookies ni caché persistente. El modelo Profesional requiere activo y publicarPerfil verdaderos para incluir nombre, profesión y foto. Ausencia del campo se interpreta como falta de autorización y no se habilita mediante edición genérica. Registrar consentimiento y revisar por persona antes de una habilitación controlada. Las referencias absolutas históricas se reducen a la ruta válida /uploads/ y se resuelven en el servidor del entorno. Si la ruta no sirve o el archivo no carga se muestran iniciales y una indicación accesible, diferenciada del perfil sin foto. El directorio de fotografías es público por URL y nunca debe contener documentación clínica. Quitar una tarjeta no revoca un archivo público conocido. Ante retiro de consentimiento coordinar la baja de publicación y del acceso al archivo según corresponda, preservando el original protegido.

### CAM-045 · Trazabilidad de los pagos anteriores a Caja

`Auditoria.historico` conserva el vínculo al original y su evidencia. `services/historicos.js` lee pagos sin aplicar valores predeterminados del modelo, identifica cada uno por cobertura e ID o por huella inequívoca y registra la decisión bajo el bloqueo financiero. La unicidad parcial de operación y acción impide repetirla. El historial se consulta por separado de los totales de Caja. Los registros sin evidencia quedan pendientes. Ver la sección 10 de [preproducción](CUIDARTE-2.0-PREPRODUCCION.md).
