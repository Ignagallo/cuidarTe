# Cuidarte 2.0 · Preparación de la integración

**CAM-038 · Pendiente de validación manual del propietario.** Este informe cubre el árbol de trabajo local, incluida la cuarta etapa. No se consultó ni se modificó infraestructura del cliente. La referencia de Git disponible no demuestra qué código ni qué datos están desplegados hoy.

**Integración del código apta con condiciones.** Revisar los archivos nuevos, resolver la revisión manual, confirmar el estado remoto y aislar la integración de cualquier disparador automático. Una aprobación para revisar el código no autoriza una publicación.

**Despliegue efectivo bloqueado.** Falta comprobar respaldos restaurables, datos e índices actuales, infraestructura, acceso administrativo de recuperación, consentimiento de publicación, almacenamiento y ventana coordinada. No se ejecutó ninguna operación remota.

## 1. Alcance, estado y evidencia

La rama local feature/mejoras-profesionales-ui, main y origin/main apuntaban a f6e45aad9ef44cf99377832081e612eb91b50c90. El trabajo acumulado está en el directorio de trabajo. La comparación entre commits por sí sola devolvería una imagen incompleta. Sin cambios preparados, archivos borrados ni conflictos sin resolver. No se hizo fetch. Antes de integrar, comprobar de nuevo ambas puntas y los SHA que sirven realmente las dos aplicaciones. Hay solapamiento potencial en servicios, autenticación, modelos, estilos, rutas, manifiestos y lockfiles.

| Cambios | Resultado local | Pendiente |
|---|---|---|
| CAM-001, 002 y 003 | Resumen, prioridades, agenda y conservación del contexto probados | Revisar correspondencia con el mes elegido |
| CAM-004, 005 y 006 | Menú móvil, Finanzas simplificada y aislamiento verificados | Configuración efectiva del alojamiento |
| CAM-007 y 008 | Tablas y controles comunes probados en Chrome | Ergonomía en equipos reales |
| CAM-009 | Réplica local protegida, acceso y persistencia ensayados en etapas previas | Tres fotos faltantes y contraste con origen actualizado bajo permiso |
| CAM-010 y 011 | Acceso por rol y navegación compartida probados | Confirmar el titular de superadministración |
| CAM-012 y 013 | Dashboard, calendario y detalle diario verificados | Revisión operativa |
| CAM-014 y 018 | Identidad, cliente directo y pacientes relacionados probados | Vínculos históricos incompletos requieren evidencia |
| CAM-015, 016 y 017 | Recurrencia, cierre automático y carga histórica probados | Autorizar efecto de regularización al iniciar |
| CAM-019, 020 y 021 | Filtros, ficha y acciones contextuales probados | Revisión de uso |
| CAM-022, 023, 024, 025 y 026 | Cobros, caja, cierre, PDF, reimpresión y reversiones verificados | Impresión física y conciliación humana |
| CAM-027 | Detección y consulta implementadas | No regularizar históricos sin evidencia |
| CAM-028, 029 y 030 | Roles, credenciales, recuperación simulada y formularios probados | Proveedor y entrega real, gestor de claves |
| CAM-031, 032, 033 y 034 | Informes, versiones, rectificación, anulación y privacidad probados | Conservación clínica y volumen privado |
| CAM-035, 036 y 037 | Cancelación, anulación completa del remanente y trazabilidad verificadas | Práctica administrativa en base sintética |
| CAM-038 | Auditoría local, simulador y plan preparados | Referencias, origen y proveedores remotos sin verificar |
| CAM-039 y 040 | Carruseles, perfiles con permiso y avatares probados | Aprobación de nombres e imágenes |
| CAM-041, 042 y 043 | Pasos, sección condicional y preguntas probados | Textos y testimonios reales autorizados |
| CAM-044 | Composición, movimiento, contraste y navegación probados | Aceptación comercial, lector de pantalla y móviles físicos |

Ningún estado implica aceptación del titular. Detalle de archivos y ensayos en [seguimiento](CUIDARTE-2.0-MEJORAS.md) y [arquitectura](CUIDARTE-2.0.md).

### Cambios respecto de la referencia disponible

- API Express 5.1 y Mongoose 9.13.4 frente al rango anterior 8.x, multer, sharp, pdf-lib, write-excel-file y fflate para pruebas. Next 15.5.29 frente a 15.4.10, React 19.1, pdfjs-dist 6.5.438, Tailwind 4.3.5 y ESLint directo. Usar archivos de bloqueo de ambos proyectos. No hay una dependencia de animación nueva.
- Se incorporan /api/resumen, /api/auditoria, /api/pacientes, /api/portal, /api/informes y /api/finanzas además de las rutas anteriores. Las acciones administrativas y permanentes se autorizan en el servidor. Cambiaron autenticación, recuperación, proyección pública de profesionales y contrato de cancelación y cobranza. El detalle de cada módulo permanece en los registros de etapa.
- Se conservan los identificadores y relaciones de origen. No se sincronizan bases. Nunca subir directorios de desarrollo, archivos de pacientes, credenciales, datos de ensayo ni la copia de MongoDB al incorporar código. El árbol base ya contiene cinco JPG en cuidarte-backend/uploads. Exigir revisión de permisos, visibilidad del repositorio y exclusión del empaquetado público. No se abrieron, quitaron ni sustituyeron esos archivos.

## 2. Entornos y plataforma

| Entorno | Configuración que se debe comprobar |
|---|---|
| Runtime | Node 24.22.0 y npm 11.19.1 usados localmente. Verificar rama de Node 24 compatible en ambos alojamientos y módulos nativos de la plataforma. Backend declara mínimo 20.19, web 22.13. Validar npm ci en checkout limpio de cada raíz y npm run build en web. |
| Web | Raíz cuidarte-web, Next.js, NEXT_PUBLIC_API_BASE con origen HTTPS de la API sin /api al compilar. Un cambio exige recompilación. Fijar un entorno de preview sin credenciales productivas. Confirmar dominios, HTTPS, redirecciones, imágenes y política de indexación. |
| API | Raíz cuidarte-backend, npm ci y npm start. APP_ENV=production, NODE_ENV=production, PORT del proveedor, MONGO_URI y DB_NAME de la misma base original, JWT_SECRET exclusivo de alta entropía, FRONTEND_ORIGINS con orígenes HTTPS exactos separados por comas. No cargar el archivo local de desarrollo en el servidor. |
| Sesión | Cookie token, HttpOnly, Secure y SameSite=None en producción. Probar preflight OPTIONS, envío de credenciales, cierre de sesión y bloqueo de orígenes ajenos con los dominios reales. Comprobar políticas de cookies de cada navegador y que el proxy confiable coincida con la infraestructura. Acordar rotación del JWT si corresponde, con cierre de sesiones previsto. |
| Servicios | FEATURE_HONORARIOS=false y FEATURE_FINANZAS_AVANZADAS=false según la configuración actual. No habilitar reglas pendientes. UPLOADS_DIR y PRIVATE_FILES_DIR en rutas absolutas persistentes distintas. Correo según el apartado 4. |
| Réplica privada | CUIDARTE_DEV_DATA_ROOT bajo LocalAppData fuera de OneDrive, usuario exclusivo de cuidarte_dev, 127.0.0.1:27183 y cuidarteDev. API localhost:31846, web localhost:31845, cookie cuidarte_dev_token, JWT independiente y correo simulado. No usar seed, restauración o copia sobre esta réplica para practicar. |
| Pruebas | APP_ENV=test desde scripts/run-tests.js, URI heredada descartada, proceso temporal local con cuidarteTest y base nueva cuidarte_test_ seguida de 32 caracteres hexadecimales. Fijar CUIDARTE_TEST_MONGOD para no omitir la integración. Chrome usa 31848 e intercepta el origen de API hacia el puerto efímero. |

La topología debe admitir [transacciones de MongoDB](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/). Confirmar en Atlas versión, réplica o clúster compatible, conectividad TLS, lista de redes, tiempos de transacción y permisos mínimos de lectura, escritura e índices en la base correcta. Revisar la regla amplia de red vista históricamente con el operador antes de cualquier cambio. Se desconoce su estado actual. Mantener separadas las identidades de extracción, aplicación y restauración. Revocar el acceso temporal de copia cuando el titular confirme que ya no se necesita.

## 3. Compatibilidad y orden de actualización

No hay una conversión masiva requerida por la anulación. El código no importa registros de prueba, no reescribe usuarios ni contraseñas y no liquida deudas anteriores. Antes del arranque, ensayar lo siguiente sobre una restauración aislada y actualizada.

| Modelo | Campos y compatibilidad |
|---|---|
| Usuario | Nombre, email único y hash requeridos. Roles cliente, profesional, admin y superadmin. Referencias de perfil opcionales, activo, tokenVersion, cambio obligatorio, asistencia, códigos y expiración. Controlar emails normalizados y vínculos. No promover automáticamente. |
| Cliente, Profesional, Asignacion | Revisar identificación, DNI único por colección, razón social y campos fiscales cuando apliquen, matrícula, referencias históricas y combinación cliente/profesional única. Un profesional necesita activo y publicarPerfil explícitos. La omisión impide publicación. No habilitar en masa. |
| Paciente, AccesoPaciente | DNI único parcial cuando es cadena. Un vínculo por paciente, tipo y perfil. Permiso de informes separado. No deducir representantes ni crear pacientes por similitud de nombre. |
| Servicio | Requiere cliente, profesional, tipo, inicio, días y horas. El creador es opcional en el esquema. Importe por defecto cero, activo por defecto, pausado, finalizado y cancelado. Paciente, historial profesional, pausas, cierre y referencias históricas opcionales. Documentos cerrados sin vínculos requieren revisión previa a edición. |
| Cobertura | Un servicio, total contratado, pagado por defecto cero, pagos previos con importe, fecha y responsable, referencia de caja y movimiento opcionales para históricos. Estados impago, parcial, pago, anulado y cerrado_anulacion. Sin instantánea de anulación se descuenta cero. Nunca inferir anulación de un servicio cancelado. |
| Caja y Movimiento | Número único, una sola caja abierta por índice parcial. Movimientos con sentido, origen, centavos, operación, huella, fecha, período y autor. Distinción de gasto, transferencia, ajuste y reversión. Caja cerrada y su comprobante se conservan. CuentaFinanciera, CierreFinanciero y ObligacionPago conservan datos previos. No asignar caja ficticia a cobros antiguos. |
| Informe, ArchivoPrivado | Informe por cliente o paciente, profesional y servicio según contexto, autor, identificación, borrador y versiones. Estados borrador, publicado, rectificado, archivado y anulado. Archivos con clave única, tipo informe o comprobante, nombre, bytes, páginas, SHA-256 y autor. No convertir ni borrar originales. |
| Auditoria y BloqueoOperacion | Actor, rol, acción, entidad, identificador, fecha y resultado. Operación, estados, motivo y centavos opcionales para registros anteriores. Identidad de sistema reservada para cierres automáticos. Bloqueos por recurso para transacciones. |

**Inventario de 32 índices declarados**, además del _id de MongoDB. U indica unicidad, P indica condición parcial. Los signos menos indican orden descendente. Comparar las definiciones reales antes de crearlos.

| Modelo | Claves |
|---|---|
| AccesoPaciente, ArchivoPrivado, Asignacion | paciente+tipo+perfil U, tipo+perfil+activo · clave U · cliente+profesional U |
| Auditoria | operacion+accion U P con operación cadena, fecha−+_id−, entidad+entidadId+fecha− |
| Cliente, Profesional, TipoServicio, Usuario | dni U por cada perfil, nombre U por tipo, email U |
| Cobertura, Servicio | servicio U, estado · estado+fechaFin |
| Caja, CuentaFinanciera, CierreFinanciero, ObligacionPago | numero U, abierta U P sólo true, cierre− · nombre U · periodo U · vencimiento |
| Movimiento | caja+createdAt, operacion+sentido U, cuenta+fecha−+_id−, periodo+_id−, origen+origenId, contrapartida U P para reversión con ObjectId |
| Informe | cliente+estado+updatedAt−, servicio, paciente+estado+updatedAt−, profesional+updatedAt− |
| Paciente | activo−+nombreApellido, dni U P para cadenas |

1. Ejecutar desde el backend con la raíz privada seleccionada `node scripts/preflight-local.js --dry-run`. Solo acepta la réplica local. Inspecciona documentos, fotos y PDF, compara índices en orden y opciones, y agrupa por cada clave única aplicando sus filtros, sin listar valores. Las alertas requieren revisión aunque el comando termine con código cero. Un conflicto, duplicado o incoherencia en los importes contabilizados devuelve 2. Una falla técnica devuelve 1. No usarlo apuntando a Atlas.
2. Esta copia mostró 16 restricciones únicas, ningún grupo duplicado, ningún índice incompatible, un único índice ausente (auditoría por operación y acción), cero vencidos a regularizar y cero perfiles publicables. Hay **31 cobros históricos en 17 coberturas** sin movimiento asociado, cuatro sobrepagos y tres fotos faltantes. No confundir coberturas afectadas con cantidad de pagos. Se preservan íntegramente. En el arranque posterior exclusivamente local se creó el índice, se repitió la simulación sin faltantes y coincidió la huella global de todos los documentos antes y después.
3. Con autorización futura, obtener una restauración actual del origen en otra estación aislada. Repetir la inspección allí bajo la configuración local protegida, sin reemplazar la réplica de trabajo. Revisar documentos anteriores, referencias, nombres faltantes, totales y diferencias por colección y archivo. El simulador no reemplaza un ensayo real de creación de índices con volumen de producción. Ante conflicto detener la activación y preparar corrección individual revisada con simulación, registro e inversa. No usar syncIndexes, drop, importación masiva ni seed.
4. Ensayar arranque en esa restauración. index.js ejecuta ensureIndexes con createIndexes aditivo y luego startCycle. Éste finaliza servicios activos o pausados con fin anterior al día argentino y audita cada uno. También corre periódicamente y antes de ciertas lecturas. Confirmar la cantidad esperada, registrar autorización para esas escrituras y repetir el arranque comprobando que no se duplican. El inicio de sesión administrativo y GET /api/finanzas/caja pueden abrir una caja. Ninguno es una sonda de sólo lectura.
5. Repetir conciliación y evaluar el retorno posible antes de liberar tráfico. Cambios de deuda, reglas de recuperación, promoción de roles y política de conservación clínica requieren decisión específica.

## 4. Correo, archivos y recuperación administrativa

El restablecimiento implementa POST /api/usuarios/forgot-password, /verificar-codigo y /reset-password, código de seis cifras, vencimiento y permiso de un solo uso. La asistencia por /asistencia y el cambio temporal por un superadministrador ofrecen otra vía. Los administradores comunes no reciben acceso a la promoción de roles ni al restablecimiento administrativo. La copia local carece de superadmin. No se eligió ni se cambió ninguna cuenta.

- Simulación verificada en memoria para pruebas y redirección a la carpeta privada mail en desarrollo. Los archivos de correo local pueden contener códigos. No enviarlos, sincronizarlos ni copiarlos al repositorio.
- Proveedor real y entrega externa sin verificar. Aprobar remitente, autenticación del proveedor, dominio y plantilla. En el gestor de secretos del backend configurar PASSWORD_RESET_EMAIL_ENDPOINT HTTPS y PASSWORD_RESET_EMAIL_TOKEN, y ajustar PASSWORD_RESET_MINUTES si corresponde (1 a 60, valor predeterminado 10). El contrato de utils/resetEmail.js envía POST JSON con action igual a password-reset, email, code y expiresAt, cabecera de autorización Bearer y espera 2xx antes de ocho segundos. No admite redirecciones. El flujo de código no necesita una URL de enlace secreta.
- Ensayar en staging con un buzón controlado y autorización. Comprobar entrega, expiración, límite de intentos, invalidación al pedir otro código, imposibilidad de reutilizarlo y cierre de sesión anterior. Una respuesta 202 no acredita recepción. No registrar código, destinatario ni secretos en logs. Validar asistencia con un superadministrador identificado antes de depender de ella. La promoción inicial sólo se considera con autorización independiente y si no existe otro superadministrador activo.
- Las imágenes institucionales son parte de cuidarte-web/public. Las fotografías dinámicas proceden de UPLOADS_DIR. Los informes y comprobantes privados usan PRIVATE_FILES_DIR y autorización al descargar. No montar el directorio privado dentro de la raíz pública. Ejemplo futuro de volumen en /var/data con /var/data/uploads y /var/data/privados, permisos del usuario del servicio y acceso a privados restringido. Verificar el plan, punto de montaje, capacidad, cifrado, copias y estrategia de instancias. [Persistencia en Render](https://render.com/docs/disks) exige comprobar la ruta montada. Las escrituras al sistema efímero pueden perderse al cambiar de instancia o publicar.
- Antes de cambiar el montaje, recuperar todos los archivos del alojamiento anterior y comparar el inventario con MongoDB. Probar lectura tras reinicio y reemplazo de instancia en staging. Revisar tres fotos faltantes de la réplica sin inferir que se perdieron en origen. Confirmar que una solicitud sin permiso jamás devuelve bytes privados. No exponer URLs históricas completas ni servir PDFs desde /uploads.

## 5. Respaldo previo y prueba de restauración

Sólo con ventana y permisos posteriores. Pausar escrituras de usuarios, integraciones y tareas programadas, incluidas instancias antiguas y cierre automático. Registrar hora de corte, operador, repositorio, SHA y despliegues activos por servicio, estado de colas, versiones, dominios y referencias versionadas de secretos en un gestor protegido. No enviar secretos por chat ni guardarlos en un archivo del proyecto.

1. Obtener respaldo completo del clúster mediante la opción de [Atlas correspondiente al plan contratado](https://www.mongodb.com/docs/atlas/backup/cloud-backup/overview/). Verificar estado finalizado y posibilidad de restaurar en un destino independiente. Registrar aparte configuración de usuarios técnicos, roles, red y cifrado. Si se usa copia lógica, incluir todas las bases operativas autorizadas y sus metadatos. Un dump de una base solo cubre esa base.
2. Para un archivo lógico adicional de la base de la aplicación usar MongoDB Database Tools compatibles, origen con rol exclusivamente read sobre la base confirmada y archivo YAML de conexión fuera de Git, en un directorio cifrado con ACL privada. Mantener los comandos y los manifiestos de integridad en el procedimiento privado de la estación autorizada.
3. Copiar por un canal protegido los dos árboles de archivos del mismo corte, con permisos, lista de rutas relativas, tamaños, totales y SHA-256. Incluir comprobantes históricos, PDF externos, originales y fotos aunque estén sin vincular. Almacenar el manifiesto de integridad en un lugar protegido independiente. Exigir política de acceso y conservación del responsable, sin inventar plazos.
4. En una máquina de ensayo aislada sin salida a producción, disponer de un replica set desechable vacío, sin aplicaciones, en 127.0.0.1:27293. Comprobar la huella del archivo antes de restaurar y usar exclusivamente credenciales de ese destino. La guía privada contiene las instrucciones operativas.
5. Comprobar inventarios por colección, ObjectId y BSON, índices y unicidad, vínculos, fechas y estados, pagos netos, anulaciones, cajas, cierres, archivos y huellas. Restaurar archivos en rutas de prueba, verificar dimensiones y descarga controlada. No iniciar la aplicación normal sobre la copia cruda ni usar roles reales en automatizaciones. Para el ensayo de actualización con preflight-local.js usar el procedimiento aislado de CAM-009 en otra estación, que invalida sesiones y establece entorno independiente. Verificar la restauración física y lógica antes de continuar. Si no se demuestra la recuperación íntegra, cancelar la publicación.

## 6. Secuencia futura de integración y despliegue

**Instrucciones para cuando el propietario autorice cada operación. No ejecutadas.** Antes incluso del push revisar los disparadores de [Vercel Git](https://vercel.com/docs/git) y [Render Deploys](https://render.com/docs/deploys), incluidos previews. Confirmar que no exponen datos ni despliegan producción desde la rama de trabajo. Coordinar desactivación o aprobación manual antes de integrar y evitar que se adelanten los servicios.

1. Cerrar la revisión funcional. Repetir la matriz local, revisar cada cambio y las rutas sin seguimiento. Ejecutar desde la raíz en Git Bash. La revisión remota futura requiere autorización.

```bash
git status --short --branch --untracked-files=all
git diff --check
git diff main --stat
git ls-files --others --exclude-standard
git fetch origin
git log --oneline --left-right origin/main...HEAD
git diff --name-status origin/main
git diff --name-status HEAD origin/feature/mejoras-profesionales-ui
```

2. Si hay divergencias, conservar el trabajo y resolver en una rama de integración revisada, sin reset, push forzado ni cambios directos sobre main. Preparar fuera del árbol una lista de rutas que se revisaron individualmente, una por línea, incluidas las nuevas, con ruta relativa desde la raíz. Excluir uploads, privados, datos, entornos, copias y artefactos locales. No subir esta guía con datos locales sensibles si el repositorio es público. Repetir el control de secretos en el contenido exacto preparado antes del commit.

```bash
git branch --show-current
git --literal-pathspecs add --pathspec-from-file="${LISTA_REVISADA:?falta lista aprobada}"
git diff --cached --name-status
git diff --cached --check
git diff --cached
```

3. Después de aprobar el contenido en feature/mejoras-profesionales-ui y verificar los disparadores, ejecutar únicamente con permiso para publicar la rama.

```bash
git commit -m "Cuidarte 2.0: gestión administrativa, finanzas y portada"
git push -u origin feature/mejoras-profesionales-ui
git diff --stat origin/main...HEAD
git diff --check origin/main...HEAD
gh pr create --draft --base main --head feature/mejoras-profesionales-ui --title "Cuidarte 2.0" --body "Revisión de compatibilidad, pruebas y ventana de publicación según CUIDARTE-2.0-PREPRODUCCION.md"
```

4. Comprobar SHA, conflictos, CI, revisión entre pares y que el checkout limpio instala con npm ci en cada subdirectorio. Probar staging con bases, secretos, certificados y almacenamiento independientes. Hacer el respaldo del apartado 5, confirmar variables y ensayar índices y regularización. Si el corte cambió desde el respaldo repetirlo. Obtener aprobación explícita del PR, ventana, migraciones y despliegue.

| Combinación | Decisión |
|---|---|
| API anterior + web nueva | Incompatible. Faltan rutas y confirmaciones, y el endpoint anterior de profesionales puede publicar sin la nueva condición. |
| API nueva + web anterior | Incompatible para escrituras. El cliente anterior desconoce decisiones, importes anulados, versiones e identificadores de operación. |
| API y web nuevas | Verificado localmente. Dominios, usuarios, fotos, almacenamiento, transacciones y cargas reales siguen sujetos a validación. |
| Modelos nuevos + documentos anteriores | Compatibilidad aditiva con datos revisados. Revisar otra vez el estado actual del origen. La versión anterior no comprende anulaciones ni cierres nuevos. |

5. Activar mantenimiento en ambos accesos, impedir escrituras de sesiones viejas, detener tareas antiguas y verificar el último respaldo. Con disparadores controlados y según la política del repositorio, el responsable puede finalizar el PR desde GitHub o con `gh pr ready NUMERO` y, sólo tras la aprobación, `gh pr merge NUMERO --merge --match-head-commit SHA_REVISADO`. Identificar el SHA integrado. No ejecutar un segundo método de integración.
6. En Render seleccionar el commit integrado autorizado, comprobar variables y volumen y activar la API primero. Verificar inicio, índices, regularizaciones previstas y registros sin fallos. En Vercel generar o promover la compilación del mismo SHA, con API y variables de producción verificadas. Los identificadores, dominios y permisos de los proyectos deben confirmarse en cada consola. No se han supuesto nombres de servicio ni endpoints de deploy.
7. Antes de levantar mantenimiento comprobar la versión conjunta, invalidar el uso de clientes obsoletos y revisar la lista siguiente. Reabrir tráfico sólo tras confirmación del operador. Vigilar errores de autorización, escrituras duplicadas, cierres, latencia, uso de disco y correo durante la primera operación real y el primer cierre. Registrar incidencias y responsable.

## 7. Verificación posterior y retorno

- [ ] Probar portada, servicios, equipo autorizado, fotos, anclas, contacto y móvil sin iniciar conversaciones.
- [ ] Comprobar login y roles con cuentas autorizadas sólo tras aprobar explícitamente la posible apertura automática de caja y la invalidación al salir. Verificar cookies, orígenes, acceso denegado y permisos sin exponer credenciales.
- [ ] Revisar dashboard, agenda, clientes, profesionales, servicios y pagos pendientes. Autorizar previamente los efectos automáticos del ciclo.
- [ ] Contrastar históricos, coberturas, pagos, estados, totales de caja y comprobantes contra el corte aprobado. Si no existe caja abierta, evitar consultar la vista que crea una hasta autorización.
- [ ] Comprobar informes y archivos privados únicamente con destinatarios habilitados. Exportar sólo información autorizada a almacenamiento protegido. Revisar logs de web y API, errores HTTP, CORS, archivos y trazas sin secretos. No generar pruebas ficticias en producción.

Ante acceso indebido, discrepancia monetaria, pérdida de documentos, imposibilidad de autenticarse, fallos persistentes de transacción o corrupción de índices, volver a mantenimiento y **detener escrituras y tareas**. Conservar diagnóstico, nuevo respaldo del estado posterior y línea temporal de operaciones legítimas.

- Código. Comparar esquema y nuevas operaciones. Sin escrituras incompatibles, restaurar la pareja previa de despliegues por sus identificadores verificados, manteniendo mantenimiento. Con anulaciones o informes nuevos, bloquear el uso de versiones que los ignoran. Priorizar una corrección compatible y su revisión.
- Configuración. Reponer las versiones aprobadas de las variables, dominios, secretos y montajes, recompilar la web si cambia el destino y volver a validar sesiones. No reactivar secretos comprometidos.
- Archivos. Restaurar primero en un volumen separado, comparar huellas y recuperar sólo versiones confirmadas, conservando originales y archivos nuevos.
- Datos. Revertir código no revierte MongoDB. Restaurar el corte en un clúster aparte y conciliar diferencias posteriores por identificador, operación, versión y archivo con el responsable. Cualquier cambio de base o reparación requiere autorización, ensayo, respaldo y plan para conservar toda operación legítima posterior. No reemplazar ciegamente la base en uso ni trasladar desarrollo. Repetir la verificación completa antes de reabrir.


## 8. Validación local y recorrido manual

El cierre técnico comprende **97/97 pruebas del backend, 10/10 de frontend y 26/26 en la ejecución de integración con Chrome**, que repite parte del backend. Cero omitidas o fallidas en las últimas ejecuciones. ESLint limpio. Build local de Next de 19 páginas, 118 kB iniciales en la portada. npm audit en cero en los dos árboles después de correcciones compatibles. git diff --check limpio. Se verificaron escritorio y móvil emulado en Chrome en siete anchos. Los ensayos instrumentados no certifican WCAG completa, tiempos de producción ni operación en equipos físicos.

### Comandos reproducibles de verificación local

PowerShell desde la raíz, con los servidores web de desarrollo detenidos para que no compartan .next. La prueba de navegador de esta estación usa el Playwright instalado en el entorno de herramientas y Chrome. Si no están disponibles, instalar las herramientas de pruebas en un entorno aislado antes de dar por probado el navegador.

```powershell
Set-Location .\cuidarte-web
$env:NEXT_PUBLIC_API_BASE = 'http://localhost:31846'
$env:NEXT_TELEMETRY_DISABLED = '1'
npm.cmd test
npm.cmd run lint
npm.cmd run build
npm.cmd audit
Set-Location ..\cuidarte-backend
$env:CUIDARTE_TEST_MONGOD = Join-Path $env:LOCALAPPDATA 'CuidarteDev\bin\mongod.exe'
if (!(Test-Path -LiteralPath $env:CUIDARTE_TEST_MONGOD)) { throw 'Falta mongod de prueba' }
npm.cmd test
npm.cmd audit
$env:NODE_PATH = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
$env:CUIDARTE_TEST_CHROME = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
$env:CUIDARTE_BROWSER_QA = '1'
node scripts/run-tests.js test/mongo.integration.test.js
Remove-Item Env:CUIDARTE_BROWSER_QA, Env:CUIDARTE_TEST_CHROME, Env:CUIDARTE_TEST_MONGOD, Env:NODE_PATH
Set-Location ..
git diff --check
git diff --cached --check
git status --short --branch --untracked-files=all
```

### Revisión de la portada

1. Abrir [inicio local](http://localhost:31845/) en escritorio y emular 390 y 360 px. Revisar el primer encuadre, el trazo, el contraste, los botones y la alternancia blanco, azul y verde. Activar movimiento reducido en el sistema y volver a cargar.
2. Ir a Servicios desde el menú. Recorrer las diez fotos y revisar las descripciones. Probar botones, arrastre y teclado sobre el carrusel. Comprobar que Consultar por correo prepara el asunto correcto y cancelar sin enviar.
3. Revisar Por qué Cuidarte y Cómo funciona. En ausencia de consentimiento se ve una presentación del equipo. La prueba aislada cubre iniciales, nombres largos, imagen disponible, error de foto y caída de API. No habilitar fichas reales por probar. No debe haber testimonios ni enlace a ellos.
4. Desplegar las cinco preguntas con teclado, revisar las respuestas y verificar los destinos de correo, WhatsApp, redes e inicio de sesión. Probar el menú compacto, Escape y regreso al inicio desde el pie.

### Práctica financiera sin tocar la réplica

Usar un entorno **exclusivamente sintético**. Para practicar en esta estación cerrar primero todos los servicios de la réplica y la sesión de navegador. No alternar dos bases en el mismo puerto al mismo tiempo. En una nueva terminal PowerShell del backend iniciar Mongo con una carpeta distinta y vacía. La segunda terminal debe usar exactamente esa raíz. Una instalación de ensayo ya creada se puede reiniciar sin repetir el seed.

```powershell
# Terminal 1, exclusivamente para probar con registros inventados
$env:CUIDARTE_DEV_DATA_ROOT = Join-Path $env:LOCALAPPDATA 'CuidarteDev\practica-cam035'
$env:CUIDARTE_DEV_MONGOD = Join-Path $env:LOCALAPPDATA 'CuidarteDev\bin\mongod.exe'
npm.cmd run dev:mongo
```

```powershell
# Terminal 2, sólo después del aviso de Mongo listo en la primera
$env:CUIDARTE_DEV_DATA_ROOT = Join-Path $env:LOCALAPPDATA 'CuidarteDev\practica-cam035'
npm.cmd run dev:seed
if ($LASTEXITCODE -ne 0) { throw 'Verificar raíz de ensayo y Mongo local' }
npm.cmd run dev
```

En la tercera terminal de cuidarte-web usar `$env:NEXT_PUBLIC_API_BASE='http://localhost:31846'` y `npm.cmd run dev`. En una ventana privada iniciar sesión como admin@example.test con DEV_SEED_PASSWORD del archivo .env.development.local de **practica-cam035**. Leerlo sólo en el equipo, sin compartirlo. La carpeta data de la réplica nunca se usa para esta práctica. Para regresar, cerrar los tres procesos y seguir el arranque habitual de CAM-009.

1. Anotar la caja inicial y las prioridades. En Servicios crear A con perfil y profesional sintéticos activos, fecha vigente, horario y $500.000. Cancelar, elegir mantener la deuda, escribir el motivo y confirmar. En Finanzas debe seguir pendiente.
2. Buscar A en Pendientes, elegir Anular saldo, revisar el importe, justificar y confirmar. Debe salir de pendientes, quedar cancelado y aparecer en Anulaciones. Comparar con el tablero actualizado. Caja debe permanecer idéntica.
3. Crear B por $500.000. Desde Registrar pago cobrar $200.000 y luego $300.000. Verificar pendiente intermedio $300.000 y final cero. Deben existir dos cobros y exactamente $500.000 adicionales de ingresos. No cargar ingresos de nuevo. El historial de A sigue separado. Cerrar la caja de prueba e imprimir en PDF. Al abrir la siguiente el período arranca en cero.
4. Crear C por $500.000. Cancelar y anular en la misma operación, reutilizando el motivo. Verificar ambas entradas de auditoría con la cuenta superadmin sintética. Crear D, cobrar $200.000 y anular $300.000. Debe mostrar Cerrado con anulación, conservar el pago y dejar sólo $200.000 nuevos en caja.
5. Probar la cancelación de un servicio ya pagado, sin opción de anular ni devolución. Abrir un modal antes de pagar desde otra sesión y confirmar que se rechace un saldo desactualizado. Revisar estados en ficha, servicio, agenda, PDF y Excel, y comprobar que la reimpresión anterior no varía.

## 9. Riesgos y condiciones de salida

| Clasificación | Acción y evidencia solicitada |
|---|---|
| Bloqueante para integrar | Revisión del propietario, comparación con referencias vigentes, clasificación de los JPG históricos y de todos los archivos nuevos, control del destino de previews y automatismos antes del push. |
| Bloqueante para publicar | Versiones efectivas y despliegue coordinado, identidad administrativa y recuperación operativa, aprobación de acceso y redes, almacenamiento persistente verificado, respaldo completo restaurado, topología y ensayo de índices y regularización sobre el origen actualizado. |
| Bloqueante por función | Sin aprobación individual no publicar fichas, fotos ni testimonios. Sin proveedor verificado no ofrecer recuperación por correo como disponible. Sin respaldo documental no anular ni regularizar históricos. Mantener desactivados honorarios y operaciones avanzadas sin definición. |
| No bloqueante para revisar localmente | Tres fotos ausentes, cuatro sobrepagos, históricos sin movimiento, un servicio cerrado sin fin informado y ausencia de superadmin en la copia. Conservar, revisar con administración y verificar el origen antes de decidir. |
| Mejora futura | Mediciones de campo, más motores y dispositivos, revisión con tecnología asistiva, impresión en papel, pruebas de volumen y recuperación periódica. |

## 10. Integración final · CAM-045 a CAM-047

**Estado local.** Tras `git fetch origin`, HEAD, origin/main y origin/feature/mejoras-profesionales-ui coinciden en `f6e45aa`. Sin divergencia actual. El lote final de CAM-049 tiene 188 rutas, 76 modificadas, 110 nuevas y dos bajas de seguimiento. La lista para altas y modificaciones tiene 186 rutas. Las bajas corresponden únicamente a la preferencia local de VS Code y al lock vacío de la raíz. Revisar el índice con `git diff --cached --name-status`. El archivo de rutas queda fuera del repositorio. Los cinco JPG antiguos de uploads siguen en Git y requieren clasificación antes de compartir. La sección 9 sigue vigente. Revisar permisos del repositorio, automatismos y vistas previas antes del push.

**CAM-045.** En desarrollo, 31 pagos sin movimiento y 2 con movimiento sin caja quedaron agrupados como anteriores al sistema. Cero pagos pendientes de vínculo. Los 4 sobrepagos requieren revisión independiente. El relevamiento físico de CAM-027 seguirá contando las referencias ausentes. La agrupación agrega evidencia en Auditoria, sin contabilizar un ingreso. Sólo se vincula un cierre real por operación única, movimiento, cobertura, importe y datos compatibles. **CAM-046** conserva la API y los permisos de publicación. Sin variables nuevas de aplicación, migraciones de perfiles, volúmenes ni índices adicionales. Antes del lote se requiere el índice único parcial existente de auditorías en `operacion, accion`.

### Publicación futura por etapas, sólo con autorización

1. Con el índice revisado, desde la raíz en Git Bash. Detenerse ante errores o si cambió alguna referencia. Ejecutar cada paso tras su aprobación. Para marcar el PR listo y fusionar, seguir el paso 5 de la sección 6 con el SHA revisado y los controles del repositorio.

```bash
git fetch origin
git diff --cached --check
git diff --cached --name-status origin/main
git commit -m "Cuidarte 2.0 con gestión administrativa, finanzas y portada"
git push -u origin feature/mejoras-profesionales-ui
gh pr create --draft --base main --head feature/mejoras-profesionales-ui --title "Cuidarte 2.0" --body "Validación y salida según CUIDARTE-2.0-PREPRODUCCION.md, sección 10."
```

2. Ensayar sobre una restauración aislada actual y verificar las secciones 3 a 7, incluida la recuperación. Con mantenimiento activo, automatismos controlados y el PR integrado, usar el mismo SHA para ambos servicios. Comandos alternativos a los botones de consola, desde la raíz en PowerShell con GitHub CLI autenticada. Inyectar tokens de proveedor mediante gestor de secretos y confirmar los identificadores en cada consola. No pegar claves en el historial. [API de Render](https://api-docs.render.com/reference/create-deploy) para el servicio Git del backend.

```powershell
$pr = Read-Host 'Número de PR integrado y aprobado'
$sha = gh pr view $pr --json mergeCommit --jq '.mergeCommit.oid'
git fetch origin
if ($LASTEXITCODE -ne 0 -or $sha -notmatch '^[a-f0-9]{40}$' -or $sha -ne (git rev-parse origin/main)) { throw 'Revisar SHA integrado' }
if (!$env:RENDER_API_KEY -or !$env:RENDER_SERVICE_ID) { throw 'Confirmar acceso y servicio de API' }
$render = Invoke-RestMethod -Method Post -Uri "https://api.render.com/v1/services/$env:RENDER_SERVICE_ID/deploys" -Headers @{Authorization="Bearer $env:RENDER_API_KEY"} -ContentType 'application/json' -Body (@{commitId=$sha} | ConvertTo-Json)
$render.id
```

3. Esperar API operativa y verificar SHA, índices aditivos, finalizaciones automáticas aprobadas y persistencia. Antes de abrir sesiones o caja, simular en shell Bash del servicio, desde la raíz del backend con APP_ENV=production y secretos del servicio. Para el ensayo local usar `node scripts/regularizar-historicos.js --dry-run` en la raíz del backend de desarrollo. Cada base genera su propio plan. No trasladar datos, credenciales ni plan de desarrollo.

```bash
node scripts/regularizar-historicos.js --produccion --dry-run
```

La primera apertura determina el límite. Si falta, los pagos sin evidencia quedan pendientes. Sólo si hay un corte documentado y aprobado, añadir `--corte=YYYY-MM-DDTHH:mm:ss.sssZ` en las tres invocaciones. Revisar candidatos, exclusiones y excepciones. Con permiso específico de escritura, ingresar el nombre de base corroborado y el valor de plan de esa simulación. Si cambia el lote, detener y revisar.

```bash
read -r -p 'Base verificada: ' BASE
read -r -p 'Plan aprobado: ' PLAN
node scripts/regularizar-historicos.js --produccion --aplicar --confirmar-base="$BASE" --plan="$PLAN"
node scripts/regularizar-historicos.js --produccion --dry-run
```

4. Verificar cero candidatos repetidos, pagos originales, saldos, cierres y casos manuales. Para la web, en la misma sesión PowerShell del paso 2, confirmar equipo, proyecto existente, repositorio GitHub conectado, raíz cuidarte-web y NEXT_PUBLIC_API_BASE de producción. La [API de Vercel](https://vercel.com/docs/rest-api/deployments/create-a-new-deployment) toma el código de Git sin subir carpetas locales.

```powershell
$repoId = gh api 'repos/{owner}/{repo}' --jq .id
if (!$repoId -or !$env:VERCEL_TOKEN -or !$env:VERCEL_TEAM_ID -or !$env:VERCEL_PROJECT_ID -or !$env:VERCEL_PROJECT_NAME -or $sha -notmatch '^[a-f0-9]{40}$') { throw 'Revisar proyecto y acceso web' }
$body = @{name=$env:VERCEL_PROJECT_NAME; project=$env:VERCEL_PROJECT_ID; target='production'; gitSource=@{type='github'; repoId=[long]$repoId; ref='main'; sha=$sha}}
$web = Invoke-RestMethod -Method Post -Uri "https://api.vercel.com/v13/deployments?teamId=$env:VERCEL_TEAM_ID" -Headers @{Authorization="Bearer $env:VERCEL_TOKEN"} -ContentType 'application/json' -Body ($body | ConvertTo-Json -Depth 4)
$web.id
```

Confirmar SHA servido y dominios antes de reabrir. Aplicar la sección 7 si falla. Conservar la auditoría al revertir código. Una versión anterior puede volver a contabilizar alertas pendientes. Nunca borrar eventos, rehacer cierres ni restaurar encima de operaciones nuevas. Ningún comando remoto de publicación se ejecutó en esta etapa.

### CAM-048 · Visibilidad del equipo

Sin migración ni configuración adicional. Las autorizaciones del entorno local no se trasladan. Tras la publicación de la versión y con autorización individual, revisar en Profesionales → Editar la opción **Mostrar en la página principal**. Verificar desde una ventana anónima el nombre, profesión y foto o iniciales. El mismo control permite retirar el perfil. Los perfiles inactivos permanecen ocultos.

### CAM-049 · Contenido de la versión 2.0

Las herramientas privadas de copia de MongoDB y restauración de cuentas, sus pruebas y la guía operativa quedan fuera del repositorio. Para reproducir la revisión en otra estación se necesita una instancia aislada provista por un responsable autorizado. El proyecto conserva el diagnóstico de solo lectura, el arranque de desarrollo, los datos sintéticos de prueba y la regularización de CAM-045. El despliegue de la 2.0 no cambia roles ni importa una base de desarrollo.

Si se reconstruye el índice desde el árbol local, el listado de 186 rutas incluye únicamente altas y modificaciones. Verificar además las bajas de seguimiento de `.vscode/settings.json` y `package-lock.json` en la raíz. Conservar ambos manifiestos y sus locks en los directorios de la API y la web. El índice actual ya está preparado.
