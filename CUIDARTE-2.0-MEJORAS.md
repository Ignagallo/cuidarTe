# Cuidarte 2.0 — Registro de mejoras

> La entrega vigente está al final, en la cuarta etapa. Para iniciar la réplica instalada seguí [Arranque actual](#arranque-actual-tres-terminales). Para pruebas automáticas usá sólo la instancia descartable. La configuración inicial y las credenciales de las primeras etapas se conservaron como antecedentes y ya no aplican.

## Primera etapa — Inicio y agenda

Seguimiento independiente de `CUIDARTE-2.0.md`. Alcance de esta entrega: CAM-001, CAM-002 y CAM-003. No se modificaron esquemas de MongoDB ni se ejecutaron migraciones. La base real del cliente queda fuera de las pruebas. Las validaciones del backend utilizan una instancia local nueva, efímera y con datos sintéticos.

## CAM-003 — Pérdida de servicios al cerrar el detalle

- **Módulo y prioridad.** Agenda administrativa. Crítica.
- **Problema.** Al abrir un indicador, podía cambiar la vista automáticamente a Día. El resumen de otras fechas desaparecía al regresar a Mes. El filtro temporal de categoría también podía sobrevivir al cierre desde el fondo.
- **Causa técnica.** La vista mensual y diaria compartían `resumenPorDia`. El efecto de la vista diaria y `datesSet` solicitaban diferentes rangos, sin cancelar ni identificar las solicitudes. Una respuesta diaria sobrescribía la colección mensual. `lastRangeRef` podía impedir que se solicitara de nuevo el mes al volver. La selección del indicador podía propagarse a `dateClick`. El tratamiento del día mediante `toISOString` sobre una fecha local añadía riesgo de desplazamiento.
- **Reproducción.** Se reprodujo la secuencia de los controladores anteriores con tres fechas sintéticas (8, 16 y 22). La respuesta diaria reemplazó el conjunto de tres fechas por el día 8. La deduplicación rechazó la nueva consulta mensual y quedaron ausentes los días 16 y 22. La prueba de navegador de la versión anterior no pudo completar la autenticación en el primer entorno sintético.
- **Solución.** Un recurso mensual incluye los servicios únicos y el índice de ocurrencias por fecha. Los conteos, la lista diaria y el panel se derivan de ese recurso. El reducer distingue mes visible, fecha, vista, filtros explícitos y panel. Se cancela la solicitud anterior y se verifica su vigencia antes de aplicar una respuesta. El error de recarga conserva los datos del mismo rango si estaban disponibles. Cerrar un detalle solo limpia su selección temporal.
- **Archivos.** `cuidarte-backend/routes/agenda.js`, `cuidarte-backend/utils/agenda.js`, `cuidarte-web/lib/agenda.mjs`, `cuidarte-web/app/admin/{page.js,Agenda.js,useDashboardData.js}`, `cuidarte-web/components/Modal.js`.
- **Pruebas.** `cuidarte-web/test/agenda.test.mjs`, casos CAM-003 en `cuidarte-backend/test/mongo.integration.test.js`. Comparan IDs y cantidades exactos en varias fechas; comprueban categorías, filtros, navegación, cierre, respuestas tardías, errores y recuperación, modificación real de fechas contra MongoDB descartable, permisos y datos históricos.
- **Resultado y estado.** Implementado y verificado mediante pruebas automatizadas. Aceptación manual del propietario pendiente.

## CAM-001 — Resumen financiero y prioridades operativas

- **Módulo y prioridad.** Inicio administrativo. Alta.
- **Problema.** Resumen financiero rígido, prioridades duplicadas, enlaces generales sin filtros efectivos y operaciones frecuentes dispersas.
- **Solución.** Cuatro indicadores con período mensual seleccionado por defecto según Argentina. La caja agrupa movimientos por sentido en la fecha operativa. Excluye transferencias, ajustes, saldos iniciales y las reversiones de esos orígenes. Las reversiones de operaciones efectivas se contabilizan en el sentido y período en que se registran. El flujo neto representa ingresos menos egresos. El conteo de coberturas usa sus estados financieros, con alcance global explícito. La advertencia identifica pagos históricos no anulados sin movimiento asociado. Las prioridades son operativas a la fecha actual y excluyen superposiciones entre vencidas y vigentes, y entre honorarios y demás obligaciones. El acceso a caja conserva rango de fechas. Los demás accesos aplican el filtro exacto y reutilizan las pantallas, formularios y editor existentes. Nuevo paciente selecciona primero el cliente; crear informe selecciona el paciente. Los borradores se ofrecen en el dashboard con paginación y acceso al editor. Las obligaciones admiten navegación adicional del listado y exportaciones coherentes con los filtros. La API continúa autorizando las operaciones.
- **Sincronización.** Recarga al abrir Inicio, al retomar el foco/visibilidad o al solicitar actualización manual. Una mutación exitosa publica el recurso afectado para que solo las consultas interesadas se invaliden cuando el dashboard permanece montado. No se recarga el documento completo.
- **Archivos.** `cuidarte-backend/routes/{resumen.js,finanzas.js,informes.js}`, `cuidarte-backend/services/reportesOperativos.js`, `cuidarte-web/app/admin/{page.js,Prioridades.js,DashboardContext.js,useDashboardData.js}`, `cuidarte-web/app/admin/{finanzas,coberturas,servicios,clientes,profesionales}/page.js`, `cuidarte-web/app/admin/clientes/PacientesClienteModal.js`, `cuidarte-web/components/InformesPanel.js`, `cuidarte-web/lib/{api.js,coberturas.mjs}`.
- **Pruebas.** Caso CAM-001 en MongoDB descartable, filtros financieros del frontend, regresiones preexistentes. Se comprueban períodos diferentes, ingresos y egresos, reversión, transferencias, ajuste, pagos históricos, prioridades disjuntas, obligaciones filtradas, borradores y publicación, permisos.
- **Limitaciones.** La existencia de registros históricos sin movimiento se advierte; su conciliación requiere el procedimiento autorizado de Finanzas. Sin reglas nuevas de honorarios. El conteo de coberturas corresponde a estados `impago` y `parcial`, mientras que las cantidades monetarias proceden de movimientos registrados.
- **Estado.** Implementado y verificado mediante pruebas automatizadas y navegación sintética. Aceptación manual del propietario pendiente.

## CAM-002 — Agenda y detalle diario

- **Módulo y prioridad.** Agenda de servicios. Alta.
- **Problema.** Había desplazamiento interno, navegación ambigua y un modal que no distinguía los roles de cliente, paciente y profesional, ni los estados operativo y financiero.
- **Solución.** Navegación de mes/día explícita, calendario de lunes a domingo, hoy y fecha seleccionada, indicadores por tipo con nombre y cantidad accesibles, filtros explícitos y leyendas; vista diaria cronológica con servicios simultáneos. Panel lateral de escritorio y de pantalla completa en móvil, cierre por botón, fondo o Escape, gestión de foco y preservación de scroll. Tarjetas con tipo, inicio/fin, profesional, paciente explícito, cliente/responsable, asignación cliente-profesional cuando existe, estado operativo y cobertura. Accesos por identificador a servicio, edición, cobertura y perfiles relacionados. Los catálogos de etiquetas y colores se comparten con Servicios y Coberturas.
- **Decisiones técnicas.** Los días se calculan como fechas civiles almacenadas y los límites del período se consultan de forma inclusiva con un límite superior exclusivo del día siguiente. El día actual se calcula en `America/Argentina/La_Rioja`. Las coberturas y asignaciones se recuperan por lotes; la API conserva los endpoints históricos para compatibilidad. Se muestran recurrencias persistidas de todos los estados y se advierte si un servicio finalizado o cancelado no tiene fecha de fin; no se deduce una fecha de cierre ni un paciente a partir de perfiles antiguos. `parcial` significa cobro parcial de cobertura. La asignación es el estado actual del vínculo, y se muestra solo si existe.
- **Archivos.** `cuidarte-backend/routes/agenda.js`, `cuidarte-backend/utils/agenda.js`, `cuidarte-web/app/admin/Agenda.js`, `cuidarte-web/lib/{agenda.mjs,estados.js}`, `cuidarte-web/components/{EstadoBadge.js,Modal.js}`, `cuidarte-web/app/admin/coberturas/EstadoCoberturaBadge.js` y páginas contextuales descritas en CAM-001.
- **Pruebas.** Regresión de agenda del frontend y backend, build y ESLint. Para la revisión de interfaz se creó `cuidarte-web/test-support/dashboard-preview.cjs`, exclusivamente sintético y de lectura.
- **Estado.** Implementado y verificado mediante pruebas automatizadas y navegación sintética. Aceptación manual del propietario pendiente.

## Validación técnica y visual

| Comprobación | Resultado |
| --- | --- |
| Backend completo, incluida instancia MongoDB real efímera | 75 pruebas aprobadas, 0 fallos, 0 omitidas |
| Frontend (`npm test`) | 4 pruebas aprobadas, 0 fallos |
| ESLint (`npm run lint`) | Correcto |
| Build de producción local (`npm run build`) | Correcto, incluida la repetición final. Generó las 18 páginas con la URL de API de prueba explicitada |
| `git diff --check` | Sin errores de whitespace. Git informa la normalización habitual CRLF/LF en archivos Windows |
| Calendario con 5 servicios y 6 ocurrencias sintéticas | Días 8, 16 y 22 con 3, 1 y 2 ocurrencias. Se conservaron las cantidades al abrir y cerrar detalles, cambiar Día/Mes, navegar ida y vuelta y limpiar filtros |
| Panel y teclado | Detalles por categoría con 2 y 1 servicios, 3 al seleccionar la fecha completa. Escape cierra, devuelve el foco al indicador y conserva los datos del mes |
| Respuestas lentas y error HTTP | Solicitud de mes adyacente demorada y vuelta al mes original sin pérdida de ocurrencias. Se recibió HTTP 503 simulado en otro mes, apareció el mensaje de error, Reintentar recuperó la consulta y Hoy devolvió las tres fechas originales |
| Finanzas y accesos | Cambio de período comprobado en navegador, caja recibe los límites exactos. Coberturas vencidas muestran 2 de 3 registros sintéticos. Honorarios recibe los filtros `pendientes` y `honorario`. Borradores abre su listado, nuevo servicio abre su formulario y crear informe presenta el editor tras elegir el paciente |

La inspección de navegador midió el ancho del documento y del panel lateral en cada resolución. El ancho desplazable coincidió con el visible y el panel quedó contenido en el viewport, sin desbordamiento horizontal.

| Resolución (px) | Ancho del calendario | Ancho del panel de detalle | Desbordamiento horizontal |
| ---: | ---: | ---: | --- |
| 1920 | 1799 | 576 | No |
| 1440 | 1319 | 576 | No |
| 1280 | 1159 | 576 | No |
| 1024 | 903 | 576 | No |
| 768 | 673 | 576 | No |
| 390 | 328 | 390 | No |
| 360 | 311 | 360 | No |

Se adjuntaron capturas sintéticas de Inicio completo, panel de escritorio y panel móvil. La interfaz de navegación se probó con el servidor de lectura; las operaciones de escritura, reversión, edición de fechas y publicación se verificaron mediante HTTP contra el backend y MongoDB descartable. No se ejecutaron operaciones sobre una base del cliente ni sobre producción.

## Procedimiento de aceptación manual

Usar un entorno de desarrollo aislado con datos sintéticos. También puede iniciarse una vista de solo lectura desde `cuidarte-web` mediante `node test-support/dashboard-preview.cjs` y abrir `http://localhost:31847/admin`. Esta vista entrega cinco servicios de ejemplo, distribuidos en los días 8, 16 y 22 del mes actual. No inicia la API de producción ni MongoDB; las operaciones de escritura no están disponibles en esta vista.

1. Abrir Inicio, comparar los cuatro indicadores y cambiar el período financiero; abrir caja y verificar fecha inicial y final, y los filtros de coberturas y obligaciones. Comprobar también los accesos a servicios pausados y borradores.
2. En el día 8, verificar 2 servicios de Enfermería y 1 de Acompañamiento. Abrir cada indicador y comprobar el listado de 2 y 1 respectivamente; cerrar y comprobar ambos indicadores, así como los días 16 y 22.
3. Abrir la fecha 8 completa (3 servicios), cerrar con Escape, verificar foco y vista mensual. Elegir Día explícitamente: se muestran los 3 servicios ordenados. Volver a Mes, avanzar y retroceder un mes, probar filtros de tipo/estado y limpiarlos. Repetir la apertura y cierre.
4. Validar el calendario y el detalle a 1920, 1440, 1280, 1024, 768, 390 y 360 px. Confirmar que los roles y estados se identifican con texto y que el panel se adapta al ancho.
5. Con API y MongoDB descartable, editar la fecha/hora de un servicio, crear y anular un cobro, modificar una asignación, registrar un pago y publicar un informe. Retornar a Inicio y comprobar los cambios y la conservación de los otros registros. Repetir con roles cliente y profesional para comprobar restricciones.

La aprobación final requiere la aceptación manual del propietario.

## Segunda etapa — CAM-006: separación de entornos

**Prioridad:** crítica. **Problema original:** la `.env` local previa declaraba URI Atlas, sin `APP_ENV` ni `DB_NAME` explícitos; el arranque y varios scripts la cargaban automáticamente. Se inspeccionó solamente la clasificación de la configuración, sin imprimir secretos ni intentar conectarse a esa URI. La rama activa es `feature/mejoras-profesionales-ui` y se conservaron las modificaciones locales.

**Solución:** desarrollo usa exclusivamente `.env.development.local`, replica set local autenticado `cuidarteDev` en `127.0.0.1:27183`, base `cuidarte_dev`, usuario `cuidarte_dev_app` con rol exclusivo `readWrite` sobre esa base, JWT y cookie propios. Antes de crear índices o iniciar el servidor se valida la configuración y se comprueban base efectiva, replica set y roles autenticados. La API local escucha en el puerto 31846. Archivos, correos de simulación y datos persisten en `cuidarte-backend/.local-dev/`. Test conserva su replica set efímero en puerto dinámico y nombre único; el ejecutor limpia variables externas. Producción exige `APP_ENV=production` y configuración explícita del alojamiento. Los scripts administrativos requieren autorización de destino y confirmación adicional para escrituras productivas. No se ha cambiado la configuración real ni se ha establecido una conexión a ella.

**Archivos:** `utils/environment.js`, `utils/sessionCookie.js`, `utils/resetEmail.js`, `middleware/auth.js`, `routes/usuarios.js`, `index.js`, scripts `dev-mongo.js`, `seed-development.js`, `run-tests.js` y scripts administrativos preexistentes; ejemplos `.env.example`, reglas `.gitignore`, frontend `next.config.mjs` y `lib/api.js`; `test/environment.test.js` y ajuste del fixture de MongoDB.

**Pruebas iniciales:** la instancia local inició con autenticación y replica set; ejecutamos dos veces el seed con el mismo resultado: 6 usuarios, 3 clientes, 3 profesionales, 3 pacientes, 7 accesos, 4 asignaciones, 8 servicios, 8 coberturas, 5 movimientos, 3 informes y 2 archivos PDF. Registros ficticios únicamente. Se descarta conexión de desarrollo con URI o rol inesperados. Atlas queda pendiente de intervención del propietario si desea utilizar esa alternativa; la instancia local es funcional y persistente.

**Estado:** implementado, verificación inicial satisfactoria, aceptación manual pendiente.

## CAM-005 — Circuito financiero simplificado

**Prioridad:** alta. **Problema original:** la operación cotidiana incluía una sección de honorarios, formularios específicos y consultas que excedían las necesidades actuales de Cuidarte.

**Solución y decisión:** `FEATURE_HONORARIOS` se evalúa exclusivamente en el backend y su valor predeterminado es `false`. El frontend recibe la configuración efectiva en `/api/usuarios/me`. Con la opción apagada se ocultan las prioridades, filtros, formularios y consultas de honorarios; la API rechaza nuevas obligaciones específicas, nuevos pagos específicos y consultas/exportaciones filtradas por honorarios. Las obligaciones generales siguen disponibles como Cuentas por pagar. Los movimientos históricos de honorarios conservan su impacto en caja y reportes generales; las reversiones autorizadas continúan disponibles. No se eliminó ningún modelo ni registro. Registrar gasto desde Caja crea en una sola transacción una obligación de gasto completamente pagada y un egreso correspondiente, con identificador de operación idempotente y auditoría. La reversión vuelve a ajustar el saldo de esa obligación mediante la lógica existente.

**Archivos:** `utils/features.js`, `routes/{usuarios.js,finanzas.js,resumen.js}`, `services/reportesOperativos.js`, `components/AdminAuthContext.js`, `app/admin/{layout.js,Prioridades.js,finanzas/page.js,coberturas/GestionPagosModal.js}`. Prueba CAM-005 en `test/mongo.integration.test.js`.

**Configuración futura:** para reactivar, establecer `FEATURE_HONORARIOS=true` en el entorno autorizado, reiniciar la API y volver a abrir el panel. No requiere migración. En desarrollo se edita exclusivamente `.env.development.local`; la reactivación productiva requiere autorización del propietario.

**Pruebas:** rechazo de rutas específicas con flag apagada, reactivación efectiva, reversión histórica con flag apagada, comprobación de balances y reporte, dos solicitudes concurrentes de gasto directo con un único egreso, saldo y reversión. El backend ejecutó 79 pruebas satisfactoriamente, sin omisiones, en una base MongoDB descartable separada del entorno de desarrollo.

**Estado:** implementado y verificado automáticamente; aceptación manual pendiente.

## CAM-008 — Sistema de diseño transversal

**Prioridad:** alta. **Problema original:** estilos de botones, tablas, modales y acciones distintos, iconografía heterogénea y jerarquía cromática insuficiente.

**Solución:** tokens CSS centrales, `Button`/variantes reutilizables, `PageHeader`, `SearchInput`, `TableToolbar`, `Metrics`, `AdminDataTable`, `ActionGroup`, `RecordDetails` y los componentes existentes `Modal`, `EstadoBadge`, `AdminTableControls` y `DeletePermanentlyButton`. Acciones principales turquesa, consulta azul, edición azul institucional, confirmación verde, reversibles ámbar, destructivas rojo, documentos violeta y Excel verde; estilos suaves para acciones compactas. Los botones compartidos conservan dimensiones durante la carga, tienen spinner y estado disabled, respuesta activa, hover y foco visible. Iconos Lucide y nombres accesibles. Aplicación a Inicio, Agenda, Finanzas, las cuatro secciones principales, Usuarios, Informes y formularios compartidos sin cambiar la lógica de fotografías ni reglas de validación.

**Archivos:** `app/globals.css`, `components/{Button.js,AdminTable.js,AdminTableControls.js,RecordDetails.js,RecordStatusFilter.js,ActionMenu.js,Modal.js,DeletePermanentlyButton.js,InformesPanel.js,UsuarioForm.js}`, `lib/estados.js`, páginas y formularios administrativos de esta etapa.

**Sistema de diseño (criterio para futuras modificaciones):**

| Token | Color | Uso |
| --- | --- | --- |
| `--cu-brand` | `#17476B` | Encabezados, edición, texto institucional |
| `--cu-navy` | `#13334D` | Fondos de navegación |
| `--cu-primary` | `#087F75` | Creación y acciones principales |
| `--cu-info` | `#2563EB` | Consultas y vistas |
| `--cu-success` | `#15803D` | Confirmaciones, cobros, reactivación y Excel |
| `--cu-warning` | `#B45309` | Pausas, cancelaciones y acciones reversibles |
| `--cu-danger` | `#DC2626` | Eliminación o anulación confirmada |
| `--cu-document` | `#7C3AED` | PDF y documentación |
| `--cu-muted`, `--cu-surface` | `#64748B`, `#F1F5F9` | Texto secundario y superficies |

Los botones se consumen a través de `Button` o `buttonClass` para enlaces, con variantes, texto e icono. Las acciones de registro utilizan `appearance="soft"` y `size="sm"`; los botones de icono requieren `aria-label` y `title`. Las transiciones son de 180 ms y se respeta `prefers-reduced-motion`. Los listados reutilizan el encabezado, barra de filtros, métricas compactas cuando aportan valor, tabla y paginación. En mobile se presentan las mismas columnas como tarjetas accesibles; en escritorio el desplazamiento horizontal, de ser necesario, queda contenido en la tabla. Formularios usan `cu-control`, estados semánticos y `Modal`, con cierre y foco gestionados. No se cambia el significado de estados del negocio. La navegación conserva las rutas y permisos de cada rol.

**Estado:** implementado y verificado técnicamente; aceptación manual pendiente.

## CAM-007 — Tablas administrativas unificadas

**Prioridad:** alta. **Problema original:** las cuatro secciones duplicaban diseños de tarjetas y tablas y el orden alfabético podía perder la prioridad operativa.

**Solución:** Clientes, Profesionales, Servicios y Coberturas comparten el mismo encabezado, métricas compactas, buscador insensible a acentos y mayúsculas, filtros, orden, listado responsive, grupos de acciones, estados y paginación. La prioridad se mantiene al ordenar por cualquier columna admitida; coberturas vencidas, impagas vigentes, parciales vigentes y cobradas quedan en grupos disjuntos. Los perfiles activos aparecen por defecto y los servicios pausados primero. Se conservan filtros contextuales por identificador/estado del dashboard y los formularios de alta y edición. Profesionales conservan fotos y vista de tarjetas opcional. Consultas de perfil y servicio reutilizan un modal de lectura; las operaciones de desactivación, reactivación, pausa y cancelación utilizan los endpoints existentes. Las eliminaciones definitivas conservan el componente, confirmación, gestión de dependencias y autorización de superadministrador. Las acciones de cobertura abren el mismo gestor de cobros, con vencimiento, saldo e historial; no hay alta de cobertura separada de su servicio. Los filtros de exportación coinciden con el buscador de coberturas.

**Archivos:** `app/admin/{clientes,profesionales,servicios,coberturas}/page.js`, `components/AdminTable.js`, `components/AdminTableControls.js`, `lib/adminTable.mjs`, `lib/coberturas.mjs`, `lib/estados.js`, `services/reportesOperativos.js`, `test/agenda.test.mjs`.

**Prueba inicial:** orden ascendente y descendente dentro de los grupos, preservación del arreglo original, traslado de cobertura cobrada al grupo final. 5 pruebas frontend aprobadas; las pruebas preexistentes de agenda, filtros y fechas continúan pasando.

**Estado:** implementado y verificado mediante pruebas automatizadas y navegación; aceptación manual pendiente.

## CAM-004 — Navbar mobile

**Prioridad:** alta. **Problema original:** menú plano, sin identidad jerárquica, foco o estados activos claros.

**Solución:** conservada la apertura y cierre mediante `clip-path` circular; nuevo encabezado con logo, usuario y rol; grupos General, Gestión asistencial, Gestión financiera, Administración y acciones de sesión. Iconos Lucide, opción activa con indicador lateral, fondo turquesa y peso tipográfico. Cierre mediante botón, Escape y navegación, bloqueo/restauración del scroll y retorno de foco. El contenido de fondo queda inerte mientras el menú está abierto. Se conservan las rutas y el acceso exclusivo a auditoría de superadministrador; los cambios sin guardar requieren confirmación para salir o cerrar sesión. La barra de escritorio mantiene su estructura y cambia solamente iconografía, semántica y accesibilidad.

**Archivos:** `components/MobileAdminNav.js`, `app/admin/layout.js`, `app/globals.css`, `components/AdminAuthContext.js`.

**Estado:** implementado y verificado técnicamente; aceptación manual pendiente.

## Verificación final de la segunda etapa (CAM-004 a CAM-008)

Las cinco modificaciones están implementadas. Su aceptación final corresponde a la revisión manual del propietario. La aplicación de desarrollo se puso en funcionamiento con datos completamente ficticios y se verificaron las operaciones a través del navegador y del backend real local.

| Comprobación | Resultado |
| --- | --- |
| Pruebas completas del backend | **79/79 aprobadas**, sin fallos ni omitidas. MongoDB 8.0.40 en replica set descartable, independiente de desarrollo y producción. |
| Pruebas completas del frontend | **5/5 aprobadas**. Incluyen agenda, concurrencia, fechas civiles, filtros financieros y orden de coberturas. |
| ESLint | Correcto, sin errores ni advertencias tras ajustar la restauración de foco. |
| Build de producción local | Correcto, 18 páginas generadas, URL de API local explícita. |
| `git diff --check` | Correcto. Se eliminó una línea en blanco final y se conserva la advertencia habitual CRLF/LF de Git. |
| Revisión de secretos | 218 archivos candidatos del repositorio revisados por patrones sin imprimir coincidencias. Las URI detectadas pertenecen a un ejemplo, código generador y fixture sintético. Sin secretos literales extensos detectados. `.env`, `.env.development.local`, `.local-dev` y `.env.local` están ignorados. |
| Revisión de temporales | Eliminado `cuidarte-web/22.13.0`, archivo vacío no versionado de una ejecución anterior. Los binarios, datos y configuraciones locales quedan fuera de Git. |
| Aislamiento efectivo | La API se ejecutó en `localhost:31846`; sus conexiones TCP establecidas apuntaban exclusivamente a `127.0.0.1:27183`. MongoDB confirmó base `cuidarte_dev`, replica set `cuidarteDev` y rol autenticado único `readWrite` sobre `cuidarte_dev`. No se accedió a la base del cliente. |
| Feature flag | `.env.development.local` contiene `FEATURE_HONORARIOS=false`; `/api/usuarios/me` devuelve `honorarios: false` y el navegador no presenta opciones específicas. |
| Recuperación de contraseña | Login verificado con los cuatro roles (superadministrador, administrador, cliente y profesional). Hay seis cuentas ficticias disponibles. Se simularon recuperaciones sólo en `.local-dev/mail` con vínculo de desarrollo, sin envío externo. |
| Persistencia | Se detuvieron los tres procesos y se inició de nuevo MongoDB con el mismo directorio. La huella de los IDs antes y después coincidió exactamente. Se comprobaron también dos PDFs mediante SHA-256 y una foto. No se reinició Windows durante la prueba. |

### Verificación funcional por CAM

| ID | Resultado | Estado |
| --- | --- | --- |
| CAM-004 | Menú móvil verificado con superadministrador y administrador común, ruta activa, Escape, retorno de foco, scroll bloqueado/restaurado, navegación, cierre de sesión, restricción de auditoría y confirmaciones de cambios sin guardar. En 360 × 640 px se comprobó scroll interno hasta el botón de cierre de sesión. | Implementado y verificado técnicamente |
| CAM-005 | Bandera primaria apagada, rutas específicas bloqueadas, reversión histórica y reactivación verificadas en MongoDB descartable. En desarrollo se cobró una cobertura hasta completarla, cambió al grupo final automáticamente, se anuló el cobro y se recuperó el saldo parcial. Gasto directo y reversión verificados en caja. | Implementado y verificado técnicamente |
| CAM-006 | Base de desarrollo local autenticada, configuración independiente, seed idempotente, correo simulado y persistencia confirmada por reinicio. Atlas opcional pendiente sólo si el propietario solicita esa alternativa. | Implementado y verificado técnicamente |
| CAM-007 | Cuatro tablas responsive con conteos, filtros, orden, acciones y modales. Alta, edición, desactivación, reactivación y eliminación confirmada de un cliente temporal ficticio. Consulta, edición y fotos de profesionales, vista de tarjetas, pausa/reactivación de servicios, cobro/anulación y grupos de coberturas, permisos de administrador común. Las dependencias y fotografías se comprobaron también en el suite backend. | Implementado y verificado técnicamente |
| CAM-008 | Hover real cambia tonalidad con transición de 180 ms. Active medido durante pulsación a escala 0,975. Focus visible de 2 px mediante Tab. Loading muestra spinner, `aria-busy` y botón disabled, manteniendo exactamente 132,7 × 44 px. Disabled verificado con opacidad 0,55, cursor `not-allowed` y acción bloqueada. | Implementado y verificado técnicamente |

**Validación visual:** las cuatro tablas se inspeccionaron a 1920, 1440, 1280, 1024, 768, 390 y 360 px. No hubo desbordamiento horizontal de página. La tabla de coberturas conservó desplazamiento interno a 1024 y 768 px, manteniendo columnas e importes legibles. Se corrigió el corte de etiquetas de estado, la separación inferior en móvil y la jerarquía de encabezados de la sección financiera. Se capturaron las interfaces con datos sintéticos: Inicio (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cuidarte-etapa2-inicio.jpg`), Clientes (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cuidarte-validacion-clientes.jpg`), Profesionales (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cuidarte-validacion-profesionales.jpg`), Servicios (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cuidarte-validacion-servicios.jpg`), Coberturas (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cuidarte-validacion-coberturas.jpg`) y navbar mobile (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cuidarte-validacion-navbar-mobile.jpg`).

**Estado efectivo de los datos tras el reinicio:** 6 usuarios, 3 clientes, 3 profesionales, 3 pacientes, 7 vínculos de acceso, 4 asignaciones, 8 servicios, 8 coberturas, 9 movimientos financieros, 3 informes, 2 PDFs y 1 fotografía conservados. Los 4 movimientos adicionales corresponden a cobro y gasto de prueba y sus respectivas reversiones, con saldo de caja neto restaurado. El cliente temporal usado para comprobar CRUD fue eliminado de la base sintética. No se alteraron historiales del cliente real.

## Procedimiento exacto para arrancar en Windows

Se guardó una copia persistente del ejecutable local de MongoDB que se utilizó para las pruebas, comparada por SHA-256 con el original. Ruta: `%LOCALAPPDATA%\CuidarteDev\bin\mongod.exe`. No requiere usar la carpeta temporal. La base local ya está inicializada y sembrada, por lo que el seed es opcional.

### Git Bash (tres terminales)

**Terminal 1 — MongoDB**

```bash
cd "$HOME/OneDrive/Escritorio/Proyectos/cuidarTe/cuidarte-backend"
export CUIDARTE_DEV_MONGOD="$LOCALAPPDATA/CuidarteDev/bin/mongod.exe"
npm run dev:mongo
```

Esperar el mensaje `MongoDB de desarrollo listo` y dejar la terminal abierta.

**Terminal 2 — Backend**

```bash
cd "$HOME/OneDrive/Escritorio/Proyectos/cuidarTe/cuidarte-backend"
# Opcional, solo para completar los datos ficticios faltantes:
npm run dev:seed
npm run dev
```

Esperar el mensaje de API en el puerto 31846. Mantener la terminal abierta.

**Terminal 3 — Frontend**

```bash
cd "$HOME/OneDrive/Escritorio/Proyectos/cuidarTe/cuidarte-web"
export NEXT_PUBLIC_API_BASE='http://localhost:31846'
npm run dev
```

Abrir **http://localhost:31845/login**. Usuario ficticio `superadmin@example.test`. La contraseña se generó al iniciar el entorno y está guardada sólo en `.env.development.local`. Para copiarla al portapapeles desde la terminal 2, sin imprimirla:

```bash
printf '%s' "$(sed -n 's/^DEV_SEED_PASSWORD=//p' .env.development.local | tr -d '\r')" | clip.exe
```

Ingresar el correo y pegar la contraseña en el campo correspondiente. También están disponibles `admin@example.test`, `cliente1@example.test`, `cliente2@example.test`, `profesional1@example.test` y `profesional2@example.test` con la contraseña inicial del seed. Si se cambia `DEV_SEED_PASSWORD` después de sembrar, las cuentas existentes conservan su contraseña anterior.

### PowerShell (equivalentes)

**Terminal 1**

```powershell
Set-Location (Join-Path $env:USERPROFILE 'OneDrive\Escritorio\Proyectos\cuidarTe\cuidarte-backend')
$env:CUIDARTE_DEV_MONGOD=Join-Path $env:LOCALAPPDATA 'CuidarteDev\bin\mongod.exe'
npm.cmd run dev:mongo
```

**Terminal 2**

```powershell
Set-Location (Join-Path $env:USERPROFILE 'OneDrive\Escritorio\Proyectos\cuidarTe\cuidarte-backend')
# Opcional: npm.cmd run dev:seed
npm.cmd run dev
```

**Terminal 3**

```powershell
Set-Location (Join-Path $env:USERPROFILE 'OneDrive\Escritorio\Proyectos\cuidarTe\cuidarte-web')
$env:NEXT_PUBLIC_API_BASE='http://localhost:31846'
npm.cmd run dev
```

Para copiar la contraseña ficticia desde PowerShell (terminal 2):

```powershell
((Get-Content -LiteralPath '.env.development.local' | Where-Object { $_ -like 'DEV_SEED_PASSWORD=*' }) -replace '^DEV_SEED_PASSWORD=','') | Set-Clipboard
```

### Detener y reiniciar

Presionar `Ctrl+C` primero en Terminal 3, luego en Terminal 2 y por último en Terminal 1. Para reiniciar, repetir los comandos en orden MongoDB, backend y frontend. No es necesario ejecutar de nuevo el seed. `.local-dev/mongo`, `.local-dev/uploads`, `.local-dev/privados` y `.env.development.local` permanecen en disco luego de apagar Windows. Los servicios no se configuran para iniciar automáticamente: volver a ejecutar los mismos comandos al encender la computadora.

Para repetir las pruebas automatizadas en Git Bash, desde backend:

```bash
export CUIDARTE_TEST_MONGOD="$LOCALAPPDATA/CuidarteDev/bin/mongod.exe"
npm test
```

Desde frontend `npm test`, `npm run lint` y `NEXT_PUBLIC_API_BASE=http://localhost:31846 npm run build`. Para la compilación, detener antes el frontend de desarrollo; el test backend crea su replica set descartable propio, aunque el MongoDB de desarrollo esté iniciado.

**Pendiente:** aceptación manual exclusiva del propietario. No se crearon usuarios de Atlas, no se ejecutaron cambios en producción y no se realizó commit, push, merge ni deploy.

## CAM-009 — Réplica operativa y diagnóstico de autenticación

**Estado:** login local recuperado, copia sintética respaldada y procedimiento de réplica implementado. El propietario autorizó la extracción, confirmó una ventana sin modificaciones y el cifrado del disco, configuró un usuario Atlas exclusivamente de lectura y aprobó explícitamente el reemplazo de `cuidarte_dev` con la réplica operativa dejando tres fotografías pendientes. La instalación local se completó. Todas las operaciones sobre producción realizadas por el procedimiento fueron de lectura.

### Diagnóstico comprobado y corrección del login

Al comenzar, los puertos 27183, 31846 y 31845 no tenían servicios activos. Se inició el replica set persistente y los dos servidores. MongoDB devolvió `cuidarte_dev`, `cuidarteDev`, nodo primario y usuario de aplicación con exactamente `readWrite` sobre `cuidarte_dev`. Los seis usuarios ficticios existían, estaban activos y sus hashes coincidían con `DEV_SEED_PASSWORD`. El login devolvió HTTP 200, `/api/usuarios/me` devolvió 200 y rol `superadmin`, preflight CORS 204 y origen permitido `http://localhost:31845` con credenciales habilitadas. La cookie es `cuidarte_dev_token`, HttpOnly, SameSite=Lax, con expiración de siete días. La página `/login` devolvió 200. `FEATURE_HONORARIOS=false` se mantiene.

La falla reproducible correspondía a servicios locales detenidos. No se detectó una falla de hash, JWT o CORS en las condiciones comprobadas. Se agregó detección del ejecutable persistente de MongoDB en AppData, configuración de un directorio de desarrollo independiente y se restauró el entorno íntegro con la misma contraseña ficticia. Los servicios requieren arranque en cada sesión de trabajo (no se instalaron servicios automáticos de Windows). La ubicación nueva reemplaza las instrucciones de arranque de la segunda etapa para este equipo.

### Almacenamiento y aislamiento

Como el repositorio está dentro de OneDrive, la raíz de trabajo para esta etapa es `%LOCALAPPDATA%\CuidarteDev\data`. Se creó con ACL protegida y acceso permitido únicamente al propietario, SYSTEM y Administradores locales. El contenido incluye `mongo`, `uploads`, `privados`, `mail`, `.env.development.local`, credenciales técnicas del replica set y respaldos de la réplica. Durante la preparación inicial, el entorno sintético anterior quedó conservado y se verificó también un respaldo lógico comprimido en `initial-local`. La nueva instancia se inicializó con credenciales MongoDB y JWT diferentes a las de la anterior. Los datos sintéticos, sus IDs, los índices y los registros de pruebas manuales existentes se restauraron y compararon en una base temporal con huella SHA-256 sobre BSON original y metadata de colecciones e índices. Sus archivos externos se copiaron a las carpetas privadas separadas. Posteriormente se instaló la réplica real en esa misma instancia, preservando un respaldo verificado de los datos sintéticos. Los detalles de la instalación y del acceso vigente se encuentran al final de CAM-009.

No se guardan archivos de la réplica en el repositorio. No se debe sincronizar, enviar ni publicar el directorio privado o sus respaldos. Antes de recibir registros personales, el responsable debe comprobar que el volumen local está cifrado y que el acceso al equipo y a los respaldos está restringido. Se verificó la ACL, no el estado de cifrado del disco. Evitar capturas o exportaciones con datos reales fuera de este directorio. Los correos se simulan en `mail`, y en una réplica instalada la simulación permite direcciones reales sin contactar ningún proveedor. Las URLs de fotos históricas en el frontend de desarrollo sólo se resuelven contra los archivos locales; no se consultan servidores de producción desde esas imágenes. El seed se bloquea cuando existe una réplica operativa instalada o un reemplazo pendiente. Las pruebas automatizadas conservan su base independiente efímera con datos ficticios.

### Conteos verificados del respaldo sintético actual (no son datos de producción)

| Colección MongoDB | Cantidad |
| --- | ---: |
| accesopacientes | 7 |
| archivoprivados | 2 |
| asignacions | 4 |
| auditorias | 14 |
| bloqueooperacions | 2 |
| cierrefinancieros | 0 |
| clientes | 3 |
| coberturas | 8 |
| cuentafinancieras | 2 |
| informes | 3 |
| movimientos | 14 |
| obligacionpagos | 3 |
| pacientes | 3 |
| profesionals | 3 |
| servicios | 8 |
| tiposervicios | 3 |
| usuarios | 6 |

El informe de compatibilidad del respaldo sintético no presentó incidencias. El total de coberturas fue $585.000 y el total pagado $235.000. Los movimientos sumaron $296.234,50 de ingresos y $77.734,50 de egresos. Se conservaron las operaciones de prueba existentes, incluso las posteriores al seed original. Los resultados de la extracción autorizada se documentan en la sección de ejecución real.

### Procedimiento privado

La guía de actualización de CAM-009 y sus herramientas quedan en la estación de desarrollo. No se incluyen en la distribución 2.0. Mantener las credenciales y copias en la ubicación cifrada, fuera de Git y de las carpetas sincronizadas.

### Arranque actual (tres terminales)

**Git Bash — terminal 1, MongoDB:**

```bash
cd "$HOME/OneDrive/Escritorio/Proyectos/cuidarTe/cuidarte-backend"
export CUIDARTE_DEV_DATA_ROOT="$LOCALAPPDATA/CuidarteDev/data"
export CUIDARTE_DEV_MONGOD="$LOCALAPPDATA/CuidarteDev/bin/mongod.exe"
npm run dev:mongo
```

Esperar `MongoDB de desarrollo listo`. **Terminal 2, backend:**

```bash
cd "$HOME/OneDrive/Escritorio/Proyectos/cuidarTe/cuidarte-backend"
export CUIDARTE_DEV_DATA_ROOT="$LOCALAPPDATA/CuidarteDev/data"
npm run dev
```

**Terminal 3, frontend:**

```bash
cd "$HOME/OneDrive/Escritorio/Proyectos/cuidarTe/cuidarte-web"
export NEXT_PUBLIC_API_BASE='http://localhost:31846'
npm run dev
```

**PowerShell — terminal 1:**

```powershell
Set-Location (Join-Path $env:USERPROFILE 'OneDrive\Escritorio\Proyectos\cuidarTe\cuidarte-backend')
$env:CUIDARTE_DEV_DATA_ROOT = Join-Path $env:LOCALAPPDATA 'CuidarteDev\data'
$env:CUIDARTE_DEV_MONGOD = Join-Path $env:LOCALAPPDATA 'CuidarteDev\bin\mongod.exe'
npm.cmd run dev:mongo
```

**Terminal 2:**

```powershell
Set-Location (Join-Path $env:USERPROFILE 'OneDrive\Escritorio\Proyectos\cuidarTe\cuidarte-backend')
$env:CUIDARTE_DEV_DATA_ROOT = Join-Path $env:LOCALAPPDATA 'CuidarteDev\data'
npm.cmd run dev
```

**Terminal 3:**

```powershell
Set-Location (Join-Path $env:USERPROFILE 'OneDrive\Escritorio\Proyectos\cuidarTe\cuidarte-web')
$env:NEXT_PUBLIC_API_BASE = 'http://localhost:31846'
npm.cmd run dev
```

Abrir [el acceso local](http://localhost:31845/login) con una cuenta autorizada. Para detener los servicios usar Ctrl+C en orden frontend, backend y MongoDB. Reiniciar en orden inverso. No ejecutar el seed sobre la réplica instalada.

### Resultados de CAM-009

Se verificaron el respaldo previo, la restauración temporal y la conservación de los registros operativos. El procedimiento de copia, el inventario de la ejecución, los detalles de autenticación y las pruebas específicas de restauración se mantienen con la documentación privada. Las tres fotos pendientes y los sobrepagos requieren revisión independiente. Consultar CAM-045 para la conciliación posterior.

## Tercera etapa — registro de ejecución local

Prevalece sobre los procedimientos y reglas de versiones anteriores. La réplica de CAM-009 queda reservada a validación manual. Usar **Arranque actual (tres terminales)** con la raíz privada, nunca el seed sobre esta copia. La aceptación queda a cargo del propietario.

**Decisiones confirmadas**. DEC-001 establece una única caja compartida. DEC-002 exige cierre manual. DEC-003 inicia un período de movimientos en cero preservando saldos financieros. DEC-004 finaliza servicios vencidos. DEC-005 exige confirmación del alta histórica. DEC-006 conserva el historial de rectificaciones y anulaciones. DEC-007 oculta los adjuntos de movimientos.

### Fase 1 — Auditoría y CAM-010 · Verificado mediante pruebas automatizadas

- Revisados ambos registros, estructura, modelos, rutas, middlewares, scripts, componentes y rama feature/mejoras-profesionales-ui. Ya había 61 archivos modificados respecto de Git y archivos nuevos sin seguimiento. Se preservan. Reutilizar bloqueo transaccional, auditoría, tokenVersion, editor, tablas, agenda por período, cobros e infraestructura de documentos.
- Lectura agregada de la configuración y conexión efectiva en la raíz privada. Base cuidarte_dev, réplica cuidarteDev, único rol readWrite limitado a esa base, conexiones de Mongo de la API a 127.0.0.1:27183. Correo simulado y honorarios apagados. Login web 31845 respondió 200, API 31846 preflight 204 con origen local y credenciales. Cookie local HttpOnly independiente. Sin consulta a Atlas. API de desarrollo detenida durante la implementación para impedir que nodemon aplique código intermedio a la réplica.
- Tres administradores activos, ningún superadministrador. El nombre de fantasía no confiere privilegios. No hay pacientes ni servicios con paciente asociado ni razones sociales explícitas detectadas en los campos revisados. No se puede deducir identidad jurídica a partir de nombres. Se detectaron diez servicios activos o pausados con fecha vencida y un servicio cerrado sin fin. No se corrigieron registros durante la auditoría.
- Base inicial 82/82 backend y 5/5 web. En cuidarte-backend/test/mongo.integration.test.js se verifican ahora base y conjunto descartables efectivos, cookies, roles, credenciales incorrectas, cierre e invalidación de sesión de los cuatro roles. 83/83 backend sin omisiones. Sin autenticación de cuentas reales en esta etapa. Revisar en fase 2 la redirección al antiguo panel, el cambio obligatorio y los permisos administrativos. Pendientes fases 2 a 8.

### Fase 2 — Usuarios y autenticación

- **CAM-028 · Verificado mediante pruebas automatizadas.** Los permisos de edición no bloqueaban cambios de correo de cuentas administrativas y el restablecimiento admitía administradores comunes. Ahora se restringen los cambios protegidos y el restablecimiento de terceros a superadmin. Se conserva la eliminación definitiva con impacto previo, el bloqueo del último superadmin y la vinculación transaccional de perfiles. Alta, cambios de acceso y restablecimientos auditados sin secretos. El middleware exige el cambio temporal y se invalidan las sesiones y recuperaciones previas. Archivos backend routes/usuarios.js (POST, PUT, DELETE, asignación, cambiar-password y reset-password), middleware/auth.js, utils/password.js y personas.js. Se usa la misma colección usuarios.
- **CAM-029 · Verificado mediante pruebas automatizadas.** El vínculo anterior no validaba un código. Se reemplaza el envío por un código HMAC de seis cifras, vigencia PASSWORD_RESET_MINUTES de 10 por defecto, cinco intentos, tres envíos cada 15 minutos con espera de 30 segundos y limitación por IP. POST forgot-password, verificar-codigo, reset-password y asistencia bajo /api/usuarios. Autorización aleatoria de uso único durante cinco minutos, en memoria del navegador. La solicitud de ayuda aparece en Usuarios del superadministrador y exige verificación personal, sin cambio automático. En la réplica no hay un receptor habilitado hasta que el propietario autorice un superadmin. Modelos y archivos backend models/Usuario.js (recuperacion y asistenciaSolicitada protegidos), services/recuperacion.js, utils/passwordRecovery*.js, resetEmail.js, index.js y web app/{login,restablecer-password}/page.js. Redirecciones directas según rol.
- En desarrollo se usa el buzón simulado privado. En producción futura configurar PASSWORD_RESET_EMAIL_ENDPOINT HTTPS y PASSWORD_RESET_EMAIL_TOKEN sólo en el gestor de secretos del alojamiento. El receptor autenticado con Bearer debe entregar el código y vencimiento del POST JSON con action password-reset, email, code y expiresAt. Desactivar el registro de cuerpos y coordinar prueba con proveedor antes de habilitarlo. Sin credenciales ni entrega real en esta ejecución.
- **CAM-030 · Implementado.** La columna vacía era consecuencia de roles protegidos sin acción de consulta. Todos pueden ver el detalle dentro del listado administrativo. Se integraron AdminDataTable, filtros activos, métricas, permisos, llave violeta y generación temporal criptográfica sólo en el diálogo local. components/UsuarioForm.js y app/admin/usuarios/page.js reinician datos al crear, usan autocomplete off/new-password y permiten elegir perfil. No había credenciales iniciales fijas en el código. El navegador o gestor puede ignorar los atributos.
- **Resultados.** 85/85 backend sin omisiones, 5/5 web, ESLint limpio. test/passwordRecovery.test.js y test/mongo.integration.test.js incluyen cambios concurrentes de rol/estado, bloqueo de cuenta, cookie invalidada, solicitudes equivalentes, reenvío, código vencido, intentos fallidos, código consumido, dos usos simultáneos del permiso y asistencia. Validación en navegador pendiente de fase 8. Ninguna cuenta real modificada. Continuar por fase 3.

### Fase 3 — Personas y modelo de atención

- **CAM-014 · Verificado mediante pruebas automatizadas.** Los perfiles no distinguían documentos y exigían nacimiento a toda persona. models/Cliente.js y Profesional.js agregan identificador tipado, opción de conservar escritura y tipo de persona para cliente. En routes/clientes.js y profesionales.js, utils/personas.js valida fecha civil argentina, edad calendario, correo de contacto sin unicidad y documento normalizado como cadena. Se mantiene el índice único previo por perfil y se controlan duplicados históricos con puntos. Sin conversión masiva. En web app/admin/{clientes,profesionales}, components/IdentityFields.js y lib/personas.mjs muestran documentos, preservan ceros, distinguen empresas y permiten excepciones de capitalización. No se infiere el tipo de una organización por su nombre.
- **CAM-018 · Implementado.** El modelo Servicio ya admitía paciente opcional, pero el portal sólo recuperaba servicios con paciente y el selector conservaba datos del cliente anterior. routes/servicios.js protege vínculos históricos. routes/portal.js y components/PortalAsistencial.js incluyen prestaciones directas del perfil sin observaciones privadas. ServicioFormModal.js sólo ofrece otra persona si hay un vínculo. PacientesClienteModal.js conserva el circuito especial en la ficha con servicios filtrados por cliente. Los accesos a informes se completan en fase 6. Sin migración de pacientes.
- **Pruebas.** Corregido un error de sintaxis en la detección de DNI duplicado antes de avanzar. Backend 86/86, web 6/6, ESLint sin avisos. test/mongo.integration.test.js y test/personas.test.mjs cubren nombres, correo compartido, fechas inválidas, bisiestos, empresa, duplicados, alta, edición, estado, eliminación y portales directos. Se mantuvieron las pruebas de fotos. Próximo paso fase 4.

### Fase 4 — Servicios y agenda

- **CAM-015 · Verificado mediante pruebas automatizadas.** La generación por días no contemplaba el cierre ni la pausa. utils/agenda.js y routes/{agenda,servicios}.js excluyen desde hoy los no operativos y respetan intervalos de pausa y cierre registrados. Se mantienen consultas históricas. El cierre sin fecha detectado requiere revisión humana, sin deducir el último día de atención.
- **CAM-016 · Verificado mediante pruebas automatizadas.** No había regularización. models/Servicio.js incorpora pausas, cierreOperativo e índice por estado y fin. services/cicloServicios.js, index.js, middleware/auth.js y routes/auditoria.js regularizan activos y pausados vencidos en una transacción con auditoría del sistema al arrancar, por minuto y antes de operar. La fecha civil argentina es inclusiva. No hay ejecución mientras el servidor está apagado. No se tocan pagos ni cancelados. Al iniciar el backend actualizado en la copia se espera regularización de los diez vencidos observados si no cambia el estado.
- **CAM-017 · Verificado mediante pruebas automatizadas.** POST/PUT/DELETE /api/servicios y app/admin/servicios/ServicioFormModal.js validan calendario, días, entrada y salida, vínculos e importe. El alta histórica requiere confirmarHistorico y conserva la cobertura. Horarios nocturnos sin definición explícita no se interpretan como cruce de día. Se impide bajar el importe por debajo de lo pagado y corregir importes históricos durante ediciones ajenas al precio.
- **CAM-019, CAM-020 y CAM-021 · Implementado.** La vista general sin prioridad, ficha plana y campos sin etiquetas se reemplazaron en app/admin/servicios/{page,ServiceDetails,ServicioFormModal}.js, components/AdminTable.js y app/globals.css por filtro activo inicial y contextos explícitos, indicadores interactivos, ficha con próxima prestación, período, personas, pagos y notas internas, acciones de edición, finanzas e informes, orden lunes a domingo, moneda y etiquetas visibles. GET /api/servicios agrega resumen de cobertura por lote sólo para administración. Los destinos contextuales se completan en fases 5 y 6.
- **Resultados.** 87/87 backend, 6/6 web y ESLint limpio. test/servicioCoberturaSync.test.js y test/mongo.integration.test.js verifican reejecución concurrente, fechas, histórico, cancelación preservada, pagos independientes y agenda con IDs y fechas históricas fijas. Revisión visual en fase 8. Próximo paso fase 5.

### Fase 5 — Finanzas y caja

- **CAM-022 · Implementado.** La navegación exponía cuentas, obligaciones, conciliación, ajustes y adjuntos. app/admin/finanzas/{page,Payments,Caja,DocumentActions}.js, app/admin/coberturas/{page,GestionPagosModal}.js y lib/regional.js concentran el circuito en cuatro vistas y redirigen el acceso anterior. Se conservan datos y endpoints históricos. routes/finanzas.js bloquea escrituras avanzadas por defecto y utils/{features,environment}.js fuerza FEATURE_FINANZAS_AVANZADAS=false en desarrollo. Sólo las pruebas de regresión del modo antiguo lo habilitan temporalmente. FEATURE_HONORARIOS=false. Sin ingresos manuales.
- **CAM-023 · Verificado mediante pruebas automatizadas.** El listado anterior mezclaba saldos y operaciones. services/{pagos,cobros}.js, models/Cobertura.js, routes/resumen.js y utils/finanzas.js separan deuda positiva de cobros individuales. GET /api/finanzas/pagos y /pagos/:ext permiten consultar y exportar filtros. POST /api/coberturas/:servicioId/pagos controla importe en centavos, medio, servicio, saldo, reintentos y genera un ingreso asociado en la misma transacción. Anulaciones compensan la operación en la caja abierta. Sin inferir saldos posteriores de operaciones antiguas.
- **CAM-024 y CAM-025 · Verificado mediante pruebas automatizadas.** Faltaba un período operativo compartido y los gastos exigían cuenta. models/Finanzas.js agrega Caja y referencias opcionales en Movimiento. services/caja.js, routes/{usuarios,finanzas}.js y scripts/run-tests.js. Un índice único parcial y el bloqueo financiero serializan apertura en login administrativo, GET /api/finanzas/caja, cobros, egresos POST /gastos y cierre confirmado POST /cajas/:id/cerrar. Si cambió el conteo se solicita revisar. Cierra manualmente y abre la siguiente en la misma transacción. El egreso simple no crea obligación. Cerrar sesión no cierra la caja.
- **CAM-026 · Verificado mediante pruebas automatizadas.** Antes sólo había cierres de períodos financieros. GET /api/finanzas/cajas, /cajas/:id y /cajas/:id/:ext usan resumen congelado, nombres y prestación copiados al registrar el movimiento. services/documentosFinanzas.js y utils/documentos.js producen PDF A4 institucional y Excel. No se reconsultan nombres actuales para el cierre. Vista de impresión del sistema pendiente de aceptación.
- **CAM-027 · Implementado.** scripts/revisar-cobros-historicos.js --dry-run v1 ejecutado exclusivamente sobre la copia privada, sin escribir y sin emitir datos individuales. En 20 coberturas hay 40 pagos de 19 servicios, 7 anulados, 31 vigentes sin movimiento y 2 con movimiento previo. Importe vigente $5.676.300. Hay 4 sobrepagos, 39 medios sin informar aun cruzando movimientos, 2 pagos sin ID, 0 fechas ausentes, 0 servicios ausentes, 0 referencias financieras inválidas y 0 coincidencias por servicio, fecha, importe y medio. Esta comparación no descarta otros duplicados. Se mantienen todos consultables. Las filas sin ID tienen una clave de presentación local. No se inventa un movimiento ni una caja. Regularización bloqueada hasta contar con evidencia y autorización.
- **Resultados.** Backend 89/89, frontend 6/6 y ESLint limpio. test/mongo.integration.test.js incluye primer login simultáneo, permisos, reintento, sobrepago, saldo y deuda de cerrados. Caso obligatorio sintético $500.000 pagado mediante transferencia de $200.000 y efectivo de $300.000 en dos pagos e ingresos. Saldo cero, salida de pendientes, egreso en efectivo de $85.000, neto $415.000 ($215.000 efectivo, $200.000 transferencia), tres movimientos consolidados, siguiente caja en cero. Doble cierre y pago concurrente con cierre, reversión en otra caja, reimpresión binaria idéntica. Se corrigió un nombre de variable que interfería con el guardado de evidencia. PDF sintético renderizado e inspeccionado con Poppler, A4 de una página. Falta validación visual web. Próxima fase 6.

### Fase 6 — Informes

- **CAM-031 · Implementado.** Sólo se llegaba al editor desde un paciente. app/admin/informes/page.js y components/{ReportsList,InformesPanel,PortalAsistencial}.js ofrecen listado con filtros, paginación, indicadores y el mismo editor para ficha, servicio, sección y portal profesional. Las acciones de revisión se reúnen en el detalle. Acceso del navbar en fase 7.
- **CAM-032 · Verificado mediante pruebas automatizadas.** models/{Informe,Servicio}.js y routes/{informes,servicios,portal,resumen}.js admiten cliente directo, conservan pacientes explícitos, separan autor y profesional y guardan identidad al redactar. POST, GET y PUT /api/informes, publicación, archivo privado, anulación con motivo en /:id/archivar y DELETE /:id/borrador. Se preservan versiones y una rectificación en borrador no reemplaza lo publicado. El historial de cambios de profesional comienza con los cambios registrados desde esta versión. No se infieren asignaciones antiguas. El administrador debe verificar el profesional si existe historial. El vínculo de Asignacion entre perfiles no prueba por sí solo la autoría de una prestación.
- **CAM-033 · Verificado mediante pruebas automatizadas.** GET /api/informes/:id/documento, utils/documentos.js, index.js y DocumentActions.js. Logo institucional, A4, versión, confidencialidad, emisión, identidad, período y espacio para firma en el documento generado. Bloques de texto sin HTML. PDF externo preservado byte a byte. No se presenta como firmado. Prevista la impresión desde visor compatible.
- **CAM-034 · Verificado mediante pruebas automatizadas.** El permiso anterior permitía consultar publicaciones de otro profesional del mismo paciente. services/accesoInformes.js, routes/informes.js y utils/eliminacionAdministrativa.js unifican alcance de consulta y escritura. Cliente directo sólo ve sus publicaciones y los vínculos diferenciados requieren autorización expresa. Profesional limitado a su ámbito y a la edición de borradores propios. Los clientes con informes se protegen en la eliminación. Sin política nueva de purga de archivos.
- **Resultados.** 90/90 backend, 6/6 web y ESLint limpio. test/mongo.integration.test.js y test/upload.test.js incluyen borrador directo, alta desde servicio, autor administrativo distinto, acceso ajeno, permiso revocado, versión rectificada, anulación, integridad del PDF externo y reimpresión de versión. Documento sintético de cinco páginas, primera página renderizada e inspeccionada. Aceptación visual del propietario pendiente. Próximo paso fase 7.

### Fase 7 — Inicio y navegación

- **CAM-011 · Implementado.** Los menús divergían entre dispositivos. components/MobileAdminNav.js, app/admin/layout.js y app/globals.css comparten AdminLinks, permisos, orden, identidad, estado seleccionado, cierre de sesión, navegación con cambios pendientes y acceso a Informes. En escritorio la barra se contrae y el contenido acompaña el ancho. En móvil se conserva el panel con gestión de foco.
- **CAM-012 · Implementado.** La distribución anterior repartía la atención entre tarjetas y agenda. app/admin/{page,Prioridades,Agenda}.js y routes/resumen.js priorizan la agenda, coberturas pendientes, acciones contextuales y tareas. Los indicadores de caja se consultan en Finanzas. Se reutilizan los filtros, recursos y formularios de cada sección.
- **CAM-013 · Implementado.** Se simplifican las referencias en Agenda.js y globals.css para identificar prestaciones por tipo. Se conserva el período seleccionado, el detalle y la navegación entre fechas. Sin cambios de esquema ni nuevas rutas de escritura en esta fase.
- Backend 90/90 incluidos MongoDB descartable y verificaciones de recurrencias. Frontend 6/6 con pruebas de navegación, filtros y respuestas fuera de orden. ESLint sin avisos y git diff --check limpio. Servidores de aplicación detenidos para el build. Punto de reanudación tras el límite de contexto en fase 8, compilar y verificar las interfaces con datos sintéticos a siete anchos, resolver regresiones, revisar dependencias y completar la documentación. No se efectuaron operaciones en producción.

### Fase 8 — Diseño transversal y regresiones

**Punto de control del 23/12/2026 · En desarrollo.** Se validó la compilación local con Next 15.5.29 y Chrome en un perfil nuevo con datos sintéticos. El navegador sólo tiene acceso al servidor web temporal y a la API descartable. La primera detección automática de Chrome apuntó a una instalación incorrecta y se fijó la ruta al ejecutable. La automatización ahora responde a la confirmación de descarte, espera la respuesta de cada filtro y comprueba las operaciones por identificador.

- **Interfaz.** En 390 px se detectó un excedente horizontal de 8 px en Usuarios. En 360 px se partían cifras en el cierre y se cortaba el filtro de agenda. Se ajustaron app/globals.css, app/admin/{Agenda,Prioridades}.js y components/UsuarioForm.js. En app/admin/finanzas/Payments.js, app/admin/coberturas/GestionPagosModal.js y services/pagos.js se diferenciaron la ficha y el registro de un pago, el filtro por prestación y la consulta de un solo cobro. services/cobros.js bloquea una reversión ante discordancia de importes o compensación previa. El control impide corregir importes históricos en silencio.
- **Regresión de agenda.** Un caso con seis prestaciones devolvía cinco en el resumen anterior al omitir el tipo ausente. routes/{agenda,servicios}.js y utils/agenda.js comparten la referencia histórica o la indicación de tipo no disponible, la validación del intervalo y el cálculo de recurrencias. Eliminadas consultas repetidas de coberturas en el bucle. Casos nuevos en test/mongo.integration.test.js para comparar IDs de día y período, conteos, rangos inválidos y dos arranques en procesos independientes de la API contra la misma base temporal. index.js limita el proceso de prueba al equipo local.
- **Resultados hasta este punto.** Backend 91/91, web 6/6, ESLint limpio. test-support/browser.cjs con Playwright completó los siete anchos y la validación de login, menú, foco, Escape, estados de botones, alta vacía, modales, cobro y descarga de PDF y Excel en un ensayo de integración de 21/21 previo a sumar el caso de reinicio. npm ls directo correcto y npm audit --omit=dev sin avisos en ambos proyectos. Se amplió la validación a creación de informe y portales.
- **Protección de datos.** La herramienta privada de ensayo y services/cicloServicios.js comparten el criterio de vencimiento para simular y respaldar antes de iniciar la API. .env.example documenta parámetros opcionales sin claves. Simulación v1 con cero escrituras, 10 vencidos, ninguna caja abierta y las mismas cifras de CAM-027. Respaldo de la réplica y sus archivos conservado bajo la raíz privada, carpeta de ensayo local. Se verificó con restauración en una base temporal, manifiesto de BSON e índices. Sin otra extracción. El siguiente paso es revisar el último build y la prueba extendida, documentar el esquema y el arranque, comprobar la regularización exclusivamente local y repetir la revisión de Git. Ningún cambio aceptado manualmente.

#### Regresiones resueltas durante la revisión extendida

- **Agenda y acceso.** En los portales, una fecha civil de inicio guardada a medianoche UTC aparecía un día antes. components/PortalAsistencial.js muestra el día civil y separa prestaciones directas de las de cada paciente autorizado. components/PortalLayout.js y app/{cliente,profesional}/layout.js comparten verificación de sesión, reintento y salida. lib/sessionHome.mjs centraliza la redirección de app/{login,admin,panel}, incluido el acceso heredado a /panel. test/sessionHome.test.mjs cubre los cuatro roles, cambio obligatorio y ausencia de rol. Los privilegios siguen resolviéndose en el servidor.
- **Finanzas.** routes/finanzas.js impide usar la reversión simplificada para intervenir cuentas, obligaciones o transferencias heredadas. Se ejercitaron la devolución de un egreso de caja cerrada en la caja nueva, el reintento idéntico, la segunda operación rechazada, la protección de una obligación antigua y la reimpresión idéntica.
- **Informes.** components/InformesPanel.js muestra al usuario cuándo se está actualizando el contenido. La prueba de navegador espera a que termine la publicación antes de salir del diálogo. utils/documentos.js conserva las últimas líneas junto a la firma, limita la repetición del encabezado y pagina celdas que individualmente exceden el área útil. routes/informes.js y services/documentosFinanzas.js usan el mismo espacio de firma. Se inspeccionó la última página y se agregó test/documentos.test.js con una celda de más de 130 líneas. Poppler avisó que no encontraba las fuentes de sustitución Symbol y ArialUnicode. Los textos revisados en Helvetica se renderizaron correctamente. Caracteres ajenos al repertorio de la fuente se representan con signo de interrogación en los PDF generados. Esto no altera el texto almacenado ni los originales externos.

#### Reproducción de la validación aislada

Los comandos de desarrollo para PowerShell y Git Bash siguen en [Arranque actual](#arranque-actual-tres-terminales). El [informe de migración y respaldo](CUIDARTE-2.0.md#informe-de-migración-local--etapa-3-v1) explica el efecto del primer arranque. Usar el correo de la cuenta administrativa existente y su contraseña al momento de la copia. No hay sincronización posterior. No ejecutar el seed en la réplica.

Para repetir la validación automática desde la raíz del proyecto en PowerShell, con el servidor Next detenido y sin modificar el MongoDB de desarrollo, usar los comandos siguientes. El recorrido de Chrome es opcional para la suite normal y necesita Playwright accesible desde Node. Aquí se utilizó la instalación local disponible en esta máquina. No se agregó una dependencia de ejecución a la aplicación.

```powershell
Set-Location .\cuidarte-web
$env:NEXT_PUBLIC_API_BASE = 'http://localhost:31846'
$env:NEXT_TELEMETRY_DISABLED = '1'
npm.cmd test
npm.cmd run lint
npm.cmd run build
Set-Location ..\cuidarte-backend
$env:CUIDARTE_TEST_MONGOD = Join-Path $env:LOCALAPPDATA 'CuidarteDev\bin\mongod.exe'
npm.cmd test
$env:NODE_PATH = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules'
$env:CUIDARTE_TEST_CHROME = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
$env:CUIDARTE_BROWSER_QA = '1'
node scripts/run-tests.js test/mongo.integration.test.js
Remove-Item Env:CUIDARTE_BROWSER_QA, Env:CUIDARTE_TEST_CHROME, Env:CUIDARTE_TEST_MONGOD, Env:NODE_PATH
Set-Location ..
git diff --check
```

El navegador usa un perfil limpio, Next temporal en localhost:31848 y reenvío interceptado de las consultas hacia el servidor Express de prueba en loopback. El script bloquea el resto de destinos. Para generar capturas del ensayo y los PDF sintéticos se puede definir CUIDARTE_TEST_PDF_DIR en una carpeta local existente fuera del repositorio. El listado de pruebas de integración incluye casos ya contabilizados en la suite de backend.

#### Guía para la aceptación manual del propietario

1. Abrir http://localhost:31845/login y comprobar el ingreso administrativo. Confirmar que el rol mostrado coincide con el real. En un dispositivo compartido cerrar la sesión al terminar.
2. Comparar ambos menús, abrir un día con varias prestaciones, cambiar de mes y regresar. Verificar que al cerrar la ficha se conservan el filtro y las prestaciones. Revisar desde el teléfono el desplazamiento interno y la vuelta al contenido.
3. Buscar fichas por documento con y sin puntos. Comprobar estado, razones sociales y correos de contacto. Consultar una prestación directa y revisar los vínculos históricos sin cambiarlos. Verificar el filtro inicial Activos y abrir el contexto de cobertura e informes.
4. Comparar Pagos pendientes con los indicadores. Buscar un pago individual y revisar fecha, importe, saldo posterior disponible, responsable y medio. Distinguir las operaciones sin caja. Evitar cargar movimientos ficticios sobre la copia destinada a comparación. Para practicar cobro, egreso, anulación y cierre, usar un entorno sintético. El cierre es manual y genera una caja nueva.
5. Revisar el PDF de cierre, Excel y la vista previa asistencial. Comprobar logo, autor, profesional, período, paginación, espacio de firma e impresión física si corresponde. No compartir capturas de la copia privada. Verificar publicación y permisos de destinatarios con los datos de prueba.
6. Revisar los límites de Usuarios con una cuenta administrativa. Usar únicamente cuentas ficticias para restablecimientos, intentos fallidos, asignación de permisos y eliminación. Queda pendiente que el titular identifique y autorice expresamente una cuenta para superadministración si la necesita en la réplica.

#### Matriz de entrega y decisiones

El detalle de causas, archivos, modelos, rutas, dependencias y resultados está en las fases anteriores. Todos los cambios implementados están **pendientes de aceptación manual**. Los criterios comprobados se limitan a los escenarios indicados. No se solicitó ni realizó publicación.

| Cambios | Estado técnico | Evidencia o límite |
|---|---|---|
| CAM-010, CAM-011 | Verificado mediante pruebas automatizadas | Login, invalidación, rol, barra compartida, opción de auditoría y navegación móvil. |
| CAM-012, CAM-013 | Verificado mediante pruebas automatizadas | Inicio sin totales de caja, calendario mensual y diario, filtros y dos IDs simultáneos conservados. Revisión visual de leyenda y accesos. |
| CAM-014, CAM-018 | Verificado mediante pruebas automatizadas | Documentos, contactos, fechas y compatibilidad entre atención directa y autorizaciones diferenciadas. |
| CAM-015, CAM-016, CAM-017 | Verificado mediante pruebas automatizadas | Rango inclusivo, datos históricos, confirmación, pausas, cancelación y dos reinicios aislados. |
| CAM-019, CAM-020, CAM-021 | Verificado mediante pruebas automatizadas | Activos inicial, ficha, acción contextual, formulario, tabla y límites de ancho. La comodidad de uso queda a criterio del propietario. |
| CAM-022, CAM-023 | Verificado mediante pruebas automatizadas | Cuatro vistas, cobro completo y fraccionado, filtros y consulta individual. |
| CAM-024, CAM-025, CAM-026 | Verificado mediante pruebas automatizadas | Transacciones, caso $500.000, concurrencia, reversión, cierre, PDF y Excel. La salida por impresora física queda pendiente. |
| CAM-027 | Implementado | Relevamiento, consulta y clasificación verificados. Regularización de origen pendiente de datos y autorización. |
| CAM-028, CAM-029 | Verificado mediante pruebas automatizadas | Roles, último superadmin, asistencia, código, límites y permiso de un uso. Entrega real de correo pendiente de proveedor. |
| CAM-030 | Verificado mediante pruebas automatizadas | Acciones, campos vacíos al volver a crear y atributos de autocompletado en Chrome con perfil nuevo. |
| CAM-031, CAM-032, CAM-033, CAM-034 | Verificado mediante pruebas automatizadas | Editor compartido, accesos contextuales, versiones y publicación, acceso permitido y rechazado, conservación de originales y paginado. |

DEC-001, DEC-002 y DEC-003 se verificaron en las aperturas concurrentes, el cierre manual y los totales de la caja siguiente. DEC-004 y DEC-005 se verificaron con expiración idempotente y rechazo previo al alta histórica sin confirmar. DEC-006 mantiene versiones y anulación con motivo. DEC-007 se verificó con la interfaz simplificada y el rechazo de la carga de comprobantes financieros. La conservación clínica y las fórmulas de honorarios siguen sin redefinirse.

**Componentes reutilizados.** AdminLinks, AdminAuthContext, PageHeader, Button, Metrics, TableToolbar, AdminDataTable, AdminTableControls, Modal, EstadoBadge, IdentityFields, GestionPagosModal, InformesPanel, ReportsList, DocumentActions y la infraestructura de documentos y permisos del backend. Inicio, ficha y servicio abren el mismo circuito de cobros o informes.

**Límites de la comprobación.** La matriz de Chrome emuló anchos de 1920, 1440, 1280, 1024, 768, 390 y 360 px. Incluye la cabecera y las dos navegaciones, Inicio y agenda, Clientes, Profesionales, Servicios, Usuarios, Informes, pendientes, registrados, caja actual, historial, modales, formularios y portales. Se comprobaron dimensiones de contenedores y navegación, selección, hover, pulsación, foco visible, Escape, carga y controles deshabilitados. Se inspeccionaron capturas representativas en escritorio y móvil. No se probó cada combinación de texto y zoom, dispositivos físicos, otros motores ni gestores de contraseñas con datos guardados.

#### Cierre técnico de la fase 8 · 23/12/2026 · Pendiente de aceptación manual

| Verificación final | Resultado |
|---|---|
| Backend completo, incluido MongoDB real y temporal | 92 aprobadas, 0 fallidas, 0 omitidas |
| Frontend unitario | 7 aprobadas, 0 fallidas, 0 omitidas |
| Integración repetida con navegador, reinicios y cuatro roles sintéticos | 22 aprobadas, 0 fallidas, 0 omitidas. Incluye casos del backend, no sumar ambas cantidades |
| ESLint y compilación local de producción | Sin errores ni advertencias de ESLint. Compilación exitosa con Next 15.5.29 y 19 páginas generadas |
| Dependencias | npm ls --depth=0 correcto en ambos proyectos. npm audit --omit=dev informó 0 vulnerabilidades en cada árbol de ejecución. El primer intento falló por DNS del entorno restringido y se repitió contra el registro npm |
| Git y revisión local | git diff --check y git diff --cached --check sin errores. Ningún cambio preparado. Rama feature/mejoras-profesionales-ui con 68 archivos modificados y 94 nuevos sin seguimiento al contar individualmente, incluidos cambios previos a esta etapa |
| Temporales y secretos | 242 rutas versionadas o nuevas no ignoradas, 187 archivos de texto seleccionados por extensión. Sin temporales o respaldos detectados. Las coincidencias de URI y secretos de la búsqueda fueron formatos de documentación, ejemplo de entorno y pruebas. Sin secretos reales detectados por estos patrones. Las capturas permanecen fuera del proyecto |

**Pruebas operativas de solo lectura tras el arranque de desarrollo.** Antes de iniciar se comparó el manifiesto completo con el respaldo. La API creó la colección cajas vacía con cuatro índices y aplicó DEC-004 en cuidarte_dev. Los diez servicios vencidos se finalizaron, con diez entidades auditadas y cero pendientes de finalización en la segunda simulación. Quedaron cuatro activos, diez finalizados y doce cancelados. Las únicas colecciones anteriores con cambios de documentos fueron servicios, auditorias y bloqueooperacions. No se eliminó ninguna colección. Se conservaron sin cambios los documentos de usuarios, roles y contraseñas, coberturas y movimientos. No se inició sesión con cuentas de personas reales.

La consulta de pagos sobre la copia dio 40 operaciones individuales con claves de pantalla distintas, 31 vigentes pendientes de regularización, 7 anuladas y 2 con movimiento previo. Total vigente $5.676.300 sin diferencias respecto del respaldo. Tres coberturas con deuda positiva, cuatro sobrepagos sin alterar. Ningún cierre histórico creado y ninguna caja abierta por la verificación. El próximo ingreso administrativo autorizado abrirá la primera si aún no hay una abierta. Las pruebas de cobros, reinicios, autorizaciones y publicación se ejecutaron exclusivamente con datos sintéticos.

**Servicios disponibles al finalizar.** MongoDB en 127.0.0.1:27183, API en localhost:31846 y web en [localhost:31845/login](http://localhost:31845/login). Se comprobaron escuchas limitadas a loopback, tres conexiones Mongo de la API sólo al puerto local, formulario 200, sesión anónima 401, preflight 204 para el origen permitido con credenciales y origen desconocido sin autorización CORS. Correo simulado, FEATURE_HONORARIOS=false y FEATURE_FINANZAS_AVANZADAS=false. Al reiniciar Windows se conservan los datos. Volver a iniciar los procesos según los comandos de las tres terminales. Nunca repetir el seed sobre la réplica.

**Evidencia local sintética.** Se guardaron 45 capturas individuales y una hoja de revisión fuera de OneDrive. Paneles de escritorio (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/revision-etapa3.jpg`), menú móvil (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/stage3-menu-360.jpg`), detalle de cobro (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/stage3-registrados-form-360.jpg`), cierre de caja (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cierre-sintetico.pdf`) e informe multipágina (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/informe-sintetico.pdf`).

**Punto de continuación.** Navegación con el propietario, validación manual de CAM-011 a CAM-034 y correcciones que surjan de la revisión. Pendientes externos o sujetos a autorización son la definición de la cuenta de superadministración, la evidencia para regularizar cobros históricos, los cuatro sobrepagos, el servicio histórico cerrado sin fecha final, tres fotografías externas no disponibles, el proveedor real de correo, los volúmenes persistentes del alojamiento y la impresión física. Sin cambios en producción ni en servicios remotos, sin nueva extracción y sin commit, push, merge, pull request ni deploy.

## Cuarta etapa — CAM-035 a CAM-044

### Fase 1 — Auditoría inicial · Verificado mediante pruebas automatizadas

- Revisados los dos registros de seguimiento, ADMINISTRACION.md, archivos existentes, rutas, esquemas, ensayos y configuración. Rama feature/mejoras-profesionales-ui en f6e45aa, igual a main y origin/main disponibles localmente. Al inicio había 68 modificados y 94 nuevos sin seguimiento. Se conservan. Node 24.22.0, npm 11.19.1, Next 15.5.29, React 19.1, Framer Motion 12.27.1, Express 5.1, Mongoose 9.13.4 y jsonwebtoken 9.0.2.
- Control de conexión sólo lectura con loadEnvironment y connectChecked. cuidarte_dev, 127.0.0.1:27183, cuidarteDev, correo simulado y honorarios apagados. Se detuvieron ambos servidores de aplicación para aislar los cambios intermedios. Pruebas de autorización, entorno y réplica 14/14, git diff --check limpio. No hubo consulta a Atlas.
- Servicios usaba bloqueo administrativo y Finanzas otro bloqueo. Cobertura calculaba la diferencia de contratado y pagado. Se requiere coordinación en las ediciones y el cierre de deuda. Reutilizar transact, requireRole, Auditoria, Modal, Button, AdminDataTable, eventos de actualización y exportadores.
- Relevados app/page.js, componentes públicos, imágenes, metadata y endpoint de equipo. Hay diez prestaciones institucionales y canales de contacto, un enlace genérico a LinkedIn y muestras de testimonios sin constancia de autorización. No se publicarán esas muestras. De diez perfiles activos dos tienen referencia fotográfica y ninguno de esos dos originales está en el volumen local. El contrato previo de publicación sólo revisaba activo. Pendiente definir autorización explícita para evitar publicar personas nuevas por defecto. Próxima fase CAM-035 a CAM-037.

### Fase 2 — CAM-035 a CAM-037 · Verificado mediante pruebas automatizadas

- CAM-035. En Finanzas, Pagos pendientes permite anular el saldo completo con motivo, revisión del importe y confirmación explícita. Se creó POST /api/coberturas/:id/anular-saldo para admin y superadmin. Se reutilizan controles, filtros, alertas, paginación, invalidación del dashboard y exportadores. GET /api/finanzas/pagos y sus archivos PDF y XLSX aceptan vista=anulaciones. Se separan cobros y anulaciones.
- CAM-036. DELETE /api/servicios/:id requiere motivo, confirmación, UUID, saldoEsperado en centavos y, sólo si hay deuda, una decisión expresa de mantener o anular. Se puede repetir el motivo de cancelación en la anulación. Se impide saltar el diálogo por POST o PUT. Las escrituras toman en orden los bloqueos administrativo y financiero, dentro de una transacción con auditoría. Un reintento idéntico se reconoce por operación y huella. Un saldo desactualizado produce 409.
- CAM-037. Cobertura guarda una instantánea opcional de la anulación en centavos, sin alterar los pagos, el importe original ni Caja. Ausencia equivale a cero. Los estados anulado y cerrado_anulacion distinguen anulación total y con pagos. Auditoria conserva importes, estados, actor, entidad y motivo con índice único parcial por operación y acción. Se bloquean reapertura financiera, cambios de precio, reversión y borrado incompatibles. No se asumió un proceso para recuperar deuda ya anulada. Servicios, detalle diario, ficha del cliente, agenda, prioridades e informes muestran el estado aplicable. El portal no ofrece datos de cuenta corriente y no recibió motivos administrativos.
- Backend modificado en models/{Auditoria,Cobertura}, routes/{agenda,coberturas,finanzas,resumen,servicios}, services/{anulaciones,cobros,documentosFinanzas,pagos,reportesOperativos}, utils/{agenda,eliminacionAdministrativa,operaciones,auditoriaLocal,saldo}, test/{authorization,mongo.integration}. Frontend en components/BalanceModal, lib/estados y app/admin/{Agenda,clientes/PacientesClienteModal,coberturas/GestionPagosModal,finanzas/Payments,finanzas/page,servicios/page,servicios/ServiceDetails,servicios/ServicioFormModal}.
- MongoDB descartable con datos sintéticos. Se cubrieron los 28 casos de la consigna, incluidos dos cobros por $200.000 y $300.000, servicio duplicado anulado por $500.000, conservación de pagos parciales, carrera contra cobro o precio, compensación transaccional ante fallo de auditoría, acceso denegado, dashboard, históricos y reimpresión idéntica. El render de cierre-cam035.pdf muestra sólo los dos ingresos, ningún egreso y neto de $500.000. El PDF de anulaciones incluye motivo, autor y estado por separado. Poppler avisó de dos fuentes de sustitución y los textos se ven completos.
- Primer ensayo detectó la ruta nueva ausente del inventario de permisos y un cálculo innecesario en el listado de coberturas antiguas. Corregidos y repetidos con éxito. Backend 94/94, web 7/7, ESLint y git diff --check limpios. Pendiente la prueba integral de interfaz en la regresión y la revisión humana. Sin migraciones ni cambios de deudas existentes.

### Fase 3 — Portada · Verificada mediante pruebas automatizadas y revisión visual local

- CAM-039. La cuadrícula se convirtió en un carrusel manual con las diez prestaciones y fotografías del repositorio. Servicios y HomeCarousel usan ajuste horizontal nativo, flechas, arrastre, tacto, teclado y progreso. La consulta por correo prepara asunto y texto según la prestación sin enviar automáticamente. En kinesiología se eligió la segunda foto institucional que muestra una sesión.
- CAM-040. La antigua condición activo no acreditaba consentimiento. models/Profesional y routes/profesionales limitan GET /api/profesionales/publicos a perfiles activos con publicarPerfil verdadero. La proyección sólo incluye nombre, especialidad y ruta de foto pública o indicación de ruta inválida. ProfesionalesGrid distingue carga, ausencia, reintento, foto ausente e inaccesible. Normalización visual con lib/personas.mjs. No se marcó ningún registro, se muestra información institucional hasta confirmar permisos. Faltan tres archivos históricos, dos correspondientes a perfiles activos.
- CAM-041. app/page.js y WhyCuidarte explican el proceso real de consulta, organización y seguimiento en tres pasos, con enlace al canal de contacto. CAM-042. TestimonialsSection usa lib/landing.mjs. Sin autorización se omiten por completo el acceso y la sección. Verificados 0, 1 y 4 elementos en un montaje temporal en memoria del navegador, fuera de la página entregada. CAM-043. Cinco preguntas en la misma fuente con desplegables nativos y soporte para teclado. Redacción y permisos pendientes de revisión del titular.
- CAM-044. Se alternan el azul institucional y el blanco, con azul profundo para equipo y pie, verde oscuro y menta para interacción. app/landing.css, app/page.js, PublicNavigation, ContactSection, AnimatedFooter, next.config.mjs. Foto prioritaria, trazo de corazón, recorte curvo, entradas escalonadas, desplazamiento sutil de foto, foco y reducción de movimiento. Se conservan el logo, WhatsApp, correo, Instagram, Facebook y créditos originales. Se omitió LinkedIn genérico. Sin números de teléfono, zonas, reseñas ni tarifas inventadas. Cabecera noindex en áreas privadas.
- Evidencia en test/landing.test.mjs, test/mongo.integration.test.js y test-support/{browser,landing}.cjs. Chrome local a 1920, 1440, 1280, 1024, 768, 390 y 360 px. Sin desbordamiento de página. Se probaron anclas, menú, Escape, foco visible, gesto táctil, arrastre, teclas, controles extremos, una sola petición durante el recorrido, perfil largo, imágenes, 503 y recuperación, testimonios, FAQ, contacto sin abrir conversaciones y acceso a login. Se revisaron capturas completas y recortes de escritorio, tablet y móvil. Se ajustaron el recorte de tablet y la proximidad del texto al arco. Se corrigieron dos fallos del ensayo aislado de testimonios (módulos y entorno de compilación). Repetición focal con 25/25 pruebas incluidas las integraciones compartidas. LCP local 448 ms y CLS 0 en una muestra de laboratorio, sin extrapolar a producción. Backend 95/95, web 10/10 incluidas combinaciones de contraste, ESLint limpio. Build de 19 páginas, ruta / de 6,43 kB y primera carga JS de 118 kB. Sin nuevas dependencias. Pendientes prueba física, tecnología asistiva, métricas reales y aceptación del propietario.
- Capturas privadas de validación en la carpeta de visualizaciones fuera del repositorio, prefijo cam044. Próximo paso, regresión integral de la cuarta etapa.

### Fase 4 — Regresión integral · Verificada mediante pruebas automatizadas

- Ejecutados npm.cmd test en ambos proyectos, npm.cmd run lint, npm.cmd run build con API local, y el ensayo optativo de Chrome documentado en la tercera etapa. Resultado final de esta fase 96/96 backend, 10/10 frontend, 25/25 con navegador (incluye integraciones repetidas). Cero fallos, cancelaciones u omisiones. ESLint limpio, 19 páginas compiladas. Chrome comprobó además ambos caminos de cancelación, motivo compartido, confirmación desactivada, anulación individual, historial y enlace a la cobertura. Revisados recortes del formulario y las tarjetas en 360 px. La muestra local del último build dio LCP de 584 ms y CLS de 0,00074. No sustituye medición en dispositivos físicos.
- Se corrigió una sesión sintética invalidada por logout entre los ensayos de navegador y de autorización. El permiso siguió exigiendo una sesión válida. Se reemplazó el redondeo previo en utils/recalcularCobertura por centavos exactos compartidos con utils/saldo. Se rechaza precisión histórica incompatible en lugar de alterarla. Se amplió test/recalcularCobertura y el fallback de nombre en services/pagos. Se ajustaron colores de importes en Payments.
- npm ls y npm audit completos. Inicialmente había 3 alertas altas de herramientas del backend y 11 de herramientas web, incluidas dos críticas. npm audit --omit=dev reportó cero en ambos. Ensayo en copias de los manifiestos, correcciones sólo en los dos package-lock.json y reinstalación sin scripts ni force. Dependencias de nodemon corregidas por parche. Para no forzar versiones incompatibles de tar y minimatch se actualizaron Tailwind y su plugin de 4.1.11 a 4.3.5 y parser y plugin TypeScript ESLint dentro de 8.x, con sus transitivas. Ningún cambio de versión principal directa. Auditoría completa final en cero en ambos árboles. Pruebas y build repetidos después del cambio.
- git diff --check y versión --cached limpios. Escaneo por rutas y patrones en archivos rastreados y nuevos. Las coincidencias de secretos corresponden a plantillas, URI construidas en ejecución y pruebas. Las coincidencias de datos de personas en los cambios son fixtures, vista sintética y seed. No se añadieron volcados, correos, configuraciones privadas ni fotos de usuarios. Persisten cinco JPG ya rastreados bajo cuidarte-backend/uploads en main, sin cambios. Se requiere revisión del titular y separación del directorio público persistente antes de publicar. Siguiente fase CAM-038.

### Fase 5 — CAM-038 · Preparación verificada localmente, pendiente de infraestructura

- Se creó CUIDARTE-2.0-PREPRODUCCION.md y se amplió CUIDARTE-2.0.md. Incluyen matriz CAM-001 a 044, dependencias, versiones y contratos, respaldos, configuración, ensayo de migración, permisos, disparadores de publicación, retorno, revisión posterior y práctica sintética.
- scripts/preflight-local.js --dry-run compara las restricciones de los modelos sin autoIndex ni autoCreate. Sólo acepta la instancia privada 127.0.0.1:27183/cuidarte_dev con un único miembro cuidarteDev. El primer relevamiento mostró dos falsos positivos. Se corrigió utils/auditoriaLocal.js para reconocer al actor de sistema de las finalizaciones y la condición opcional de paciente en el informe directo. Se corrigió el doble de prueba del nombre de colección para comprobar conflictos reales.
- Se verificaron 32 índices declarados, 16 únicos. Antes del arranque sólo faltaba auditorias.operacion+accion, sin conflictos ni duplicados. Sin vencidos a finalizar. Tres fotos no disponibles, cuatro sobrepagos y 31 pagos vigentes sin movimiento en 17 coberturas. Sin alteración de datos ni roles. No se requiere una conversión masiva. El arranque de la API incorpora el índice aditivo.
- Última ejecución ampliada de test/mongo.integration.test.js con índices incompatibles, grupos duplicados, parciales y segunda simulación idéntica. Backend 97/97 y ejecución de integración con Chrome 26/26, 0 fallidas y 0 omitidas. Web 10/10, ESLint y build válidos. Git cuenta 75 archivos rastreados modificados y 105 sin seguimiento, incluidos los trabajos anteriores. Sin cambios preparados, eliminaciones, conflictos ni movimientos de rama.
- Apto para integración bajo condiciones. Despliegue bloqueado hasta aprobación y comprobaciones del informe. Pendiente dejar disponibles los servicios locales y comprobar el estado final.

### Fase 6 — Entrega local · Pendiente de validación manual

- Servicios iniciados con la raíz privada de Windows. Sólo escuchan en loopback. MongoDB 127.0.0.1:27183, backend localhost:31846 y frontend [localhost:31845](http://localhost:31845/). Siguieron apagados honorarios y Finanzas avanzadas. Correo en simulación. El proceso de la API tenía tres conexiones a MongoDB local y cero conexiones externas al verificar.
- Tras iniciar el backend se verificó la creación aditiva del índice de auditoría. Nueva simulación con los 32 índices declarados presentes, sin conflictos ni claves duplicadas. Se comparó la huella global del BSON de todas las colecciones antes y después del arranque. Documentos idénticos. No hubo login con credenciales reales, seed sobre la réplica, cambios de deuda ni apertura de caja de prueba en la copia.
- Inicio y [login](http://localhost:31845/login) respondieron 200 y devolvieron el contenido esperado. Login con noindex y nofollow. API pública 200 con cero perfiles autorizados. Sesión anónima 401, preflight local 204 autorizado con credenciales y otro origen sin cabecera de autorización. No se accedió a Atlas, Render ni Vercel del cliente, ni se publicó o integró código.
- Resultado definitivo 97/97 backend, 10/10 frontend, 26/26 integración con navegador (repite casos), sin fallos ni omisiones. Build de producción local y ESLint correctos, auditoría npm sin alertas. Verificación de cambios preparados y del árbol sin errores de espacios. Se revisaron 253 rutas versionadas o candidatas, incluyendo los cinco JPG preexistentes citados en la fase 4.
- Captura completa de escritorio (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cam044-1440-completa.jpg`) · Captura móvil (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cam044-390-completa.jpg`) · Menú móvil (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cam044-menu.jpg`) · Perfiles sintéticos (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cam044-equipo-1440.jpg`) · Anulación (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/stage3-anulacion-360.jpg`) · Cierre de ejemplo (`%USERPROFILE%/.codex/visualizations/2026/12/14/01a2726c-843b-70f0-a636-372faa24da31/cierre-cam035.pdf`).
- **Retomar desde la navegación con el titular.** Usar la sección 8 del [informe de preproducción](CUIDARTE-2.0-PREPRODUCCION.md) para revisar portada y Finanzas. Los comandos de reinicio se mantienen en CAM-009. No practicar movimientos con la réplica privada. Esperar aprobación de las fichas, textos y fotografías. Permanecen las condiciones de la sección 9 antes de publicar. Ningún CAM marcado como aceptado y ninguna operación de commit, push, PR, merge ni despliegue.

## Correcciones finales y preparación de integración

### CAM-045 · Historial financiero

- En la réplica local verificada `cuidarte_dev` había 44 pagos. Se excluyeron 7 anulados y 4 en cajas cerradas. Ninguno estaba en la abierta. Se agruparon 31 sin movimiento de 17 coberturas y 2 con movimiento sin caja. Los 33 son anteriores a la primera apertura. Sin coincidencias verificables con cierres. Quedan 0 por vincular. Se preservaron 4 sobrepagos para revisión, 2 pagos sin ID y 32 sin medio informado.
- `models/Auditoria.js`, `services/{historicos,pagos,documentosFinanzas}.js`, `routes/{finanzas,resumen}.js`, `scripts/regularizar-historicos.js` y `app/admin/finanzas/{Caja,HistoricalPayments,Payments}.js`. Finanzas → Historial de cajas muestra el registro separado, detalle y exportaciones. La auditoría guarda el vínculo y el criterio. La referencia física ausente sigue figurando en los diagnósticos de origen.
- `test/mongo.integration.test.js` y `test-support/historicos.cjs` con CUIDARTE_HISTORICOS_QA=1, 2/2 en MongoDB descartable. Lote obsoleto rechazado, concurrencia, vínculo por operación inequívoca, ambigüedad y datos faltantes, roles, saldos, PDF, Excel y cierre idéntico. Simulación local, 33 altas, repetición 0, simulación final 0. Huella conjunta del BSON idéntica antes y después excluyendo sólo auditoría y bloqueo transaccional. Consulta de historial local verificada. Pendiente producción con su propio plan y autorización.

### CAM-046 · Profesionales

- `ProfesionalesGrid.js`, `ProfessionalRail.js` y `app/landing.css`. Retratos grandes o iniciales institucionales, bucle con una sola tarjeta por persona, velocidad y sentido según desplazamiento, pausa al pasar el cursor o enfocar, controles, teclado y arrastre. Movimiento reducido sin reproducción automática. Un perfil queda centrado, dos se muestran juntos cuando caben. Sin dependencias nuevas.
- `test-support/{professionals,landing}.cjs`. Chrome local en 1440 y 390 px con API interceptada, perfiles de prueba e isologo como recurso de control. Corregida una espera del ensayo ante foto rota. Pasaron vuelta completa, inversión, interacción táctil y con mouse, foco, teclado, movimiento reducido y caso único. Inspección visual de ambas vistas. No hay perfiles habilitados en la réplica, por lo que se mantiene la presentación institucional hasta contar con autorización individual.

### CAM-047 · Integración preparada, publicación pendiente

- `git fetch origin` realizado en `feature/mejoras-profesionales-ui`. HEAD y ambas referencias remotas en f6e45aa, divergencia 0/0, sin conflictos. Índice preparado por lista explícita con 186 rutas, 75 modificadas y 111 nuevas. 90 de backend, 92 de web, tres documentos y .gitignore. Sin eliminaciones ni archivos restantes por preparar. El inventario se reproduce con `git diff --cached --name-only origin/main`.
- Se protegieron entornos, copias y archivos de acceso en .gitignore. Las rutas de usuario en la documentación usan variables. Se revisaron los patrones de credenciales en el índice. Las coincidencias Mongo son plantillas, construcción dinámica o pruebas. Sólo se prepararon cuatro PNG institucionales como binarios. Los cinco JPG ya versionados en uploads no cambiaron y quedan pendientes de clasificación.
- CAM-045 también identifica el movimiento vinculado al consultar un cierre, sin cambiar su comprobante. Verificación final de esa consulta incluida en las 2/2 pruebas focalizadas. Chrome 1440 y 390 px correcto sobre el build final. ESLint sin hallazgos en cinco componentes con la configuración web y once archivos de API y pruebas con las reglas recomendadas y los globales de Node y navegador según corresponda. Build de producción local de 19 páginas y ambos `git diff --check` correctos. No se repitieron las baterías completas.
- Portada local 200, API pública 200 y cero perfiles publicados. API en loopback con tres conexiones Mongo locales y ninguna externa al comprobar. Correo simulado y ambas funciones financieras opcionales desactivadas. [Preproducción, sección 10](CUIDARTE-2.0-PREPRODUCCION.md#10-integración-final--cam-045-a-cam-047) contiene el orden futuro, comandos y retorno. Pendientes la aprobación, controles externos y ensayo actualizado de la sección 9. Sin commit, push, PR, merge, despliegue ni acceso a la base productiva.

### CAM-048 · Publicación individual en portada

- En Administración → Profesionales → Editar, activar o desactivar **Mostrar en la página principal** y guardar. Recargar la portada para ver el cambio. El listado identifica los perfiles publicados y la ficha indica la visibilidad. Las altas siguen ocultas por defecto. Un perfil inactivo queda oculto, permite retirar la autorización y, si se conserva, vuelve a mostrarse al reactivarlo.
- `routes/profesionales.js`, `app/admin/profesionales/{ProfesionalModal,page}.js`. Admin y superadmin pueden modificar la opción. Se registra la publicación o el retiro en la misma transacción. El cambio aislado de visibilidad conserva los campos históricos y la pantalla rechaza publicar desde una versión desactualizada. Se reutiliza `publicarPerfil` sin migraciones, cambios masivos ni autorizaciones asumidas.
- `test/mongo.integration.test.js` y `test-support/browser.cjs` con CUIDARTE_PUBLICACION_QA=1 y CUIDARTE_BROWSER_QA=1. MongoDB descartable y Chrome local con datos sintéticos, 3/3. Comprobados permisos, datos públicos mínimos, auditoría, inactividad, publicación a 1440 px, retiro a 360 px y portada tras guardar. ESLint de los cinco archivos y build de 19 páginas correctos. Cero perfiles reales publicados en esta intervención. Pendiente decidir por persona en cada entorno.

### CAM-049 · Limpieza para integrar la 2.0

- Actualizados los tres archivos .gitignore. Se dejaron fuera los entornos privados, directorios de copia, credenciales, volcados, herramientas de copia, notas locales, artefactos de prueba y archivos temporales. La configuración del editor y el lock vacío de la raíz quedaron en el disco local y se quitaron del índice. Los cinco JPG preexistentes en uploads siguen sin cambios y requieren clasificación.
- El backend conserva `utils/auditoriaLocal.js` para el diagnóstico de solo lectura en `scripts/preflight-local.js`. Se separó el arranque de MongoDB descartable en `test-support/mongo-temporal.cjs`. Se ajustaron las pruebas, el manifiesto del backend y la documentación para que la distribución funcione sin los scripts privados. El procedimiento de copia y los pendientes de la versión siguiente están fuera de Git.
- Se comprobó el backend extraído del índice sin uploads ni herramientas locales, con las dependencias instaladas y MongoDB temporal. Pasaron 3/3 comprobaciones de arranque, publicación y diagnóstico, incluida la comparación de documentos antes y después de la lectura. Las pruebas privadas de copia pasaron 4/4 por separado. ESLint limpio en seis archivos. Ninguna operación sobre datos de cliente ni cambios de roles.
- Tras actualizar referencias, ambas ramas remotas coinciden con HEAD en f6e45aa. Lote de 188 rutas, 110 altas, 76 modificaciones y dos bajas de seguimiento. Pendiente aprobación y condiciones de la sección 9 de preproducción antes de publicar.

### CAM-050 · Arranque local desde Git Bash

- La terminal sin CUIDARTE_DEV_DATA_ROOT elegía la configuración anterior y MongoDB rechazaba la autenticación. Se añadió en `utils/environment.js` una referencia opcional por instalación, `dev-root.local.json`, ignorada por Git. Solo indica la subcarpeta de LocalAppData. Tiene prioridad la variable explícita, incluidas las bases de práctica. La referencia no interviene en producción ni en pruebas.
- `scripts/dev-mongo.js` verifica el replica set y las credenciales locales si el puerto ya está ocupado, sin inicializar otra instancia. Desde la carpeta del backend en esta estación, ejecutar `npm run dev:mongo` si Mongo está detenido y `npm run dev` en otra terminal. En el frontend, ejecutar `npm run dev` solo si todavía no está activo.
- Git Bash sin export manual, instancia existente verificada y API local 200. `test/environment.test.js` 4/4, ESLint sin hallazgos en los tres archivos. No se transfirieron contraseñas ni se modificó la configuración productiva.
