# Plan de implementación del presupuesto mensual

> Al iniciar la implementación, usar `superpowers:executing-plans` o `superpowers:subagent-driven-development` según el modo de trabajo acordado. Las casillas sirven para verificar cada entrega.

**Objetivo.** Convertir Plan en un presupuesto personal que muestre cuánto apartar en cada cobro, cuánto queda por asignar y cómo va el gasto real contra el presupuesto.

**Arquitectura.** Guardar un presupuesto por persona y mes en Supabase y leer los gastos reales desde Movimientos. El servidor agrupa los gastos por mes y rubro. La vista y las gráficas usan los mismos totales y las mismas reglas de cálculo.

**Tecnología.** Next.js App Router, TypeScript, Zod, Supabase/PostgreSQL con RLS, Vitest, pgTAP y Playwright.

**Especificación.** [Flujo, reglas y alcance](#flujo-reglas-y-alcance).

## Flujo, reglas y alcance

### El flujo en Plan

1. Entrar en **Plan → Configurar mes**. Elegir el mes, capturar el ingreso neto mensual estimado y elegir **Mensual**, **Quincenal** o **Semanal**. Para semanal, elegir el día habitual de pago.
2. Agregar **Gastos fijos** como teléfono, internet, mantenimiento, gimnasio y streaming. Cada concepto tiene nombre, categoría, monto mensual y un día de vencimiento opcional.
3. Agregar **Presupuestos variables** como gasolina, súper y gastos personales. Cada rubro tiene nombre, categoría y tope mensual. Una categoría puede tener varios rubros.
4. Consultar **Resumen** con ingreso planeado, total fijo, total variable, total a apartar, monto por asignar o déficit, y un desglose por fecha de cobro. Mostrar también el gasto real del mes.
5. Consultar **Gasto vs. presupuesto**. Ver barras por rubro con el monto planeado, lo gastado, lo que queda o el exceso. Mostrar el porcentaje como texto y usar estados «En rango», «Cerca del límite» desde 80 %, «Al límite» al llegar al 100 % y «Excedido» al superarlo. Permitir abrir los movimientos de ese rubro y mes.
6. Consultar **Historial**. Elegir un mes y comparar el presupuesto y el gasto real de los seis meses hasta el mes seleccionado. Dar el mismo dato en texto o tabla accesible. Marcar los meses sin presupuesto como «Sin plan» y mostrar su gasto real.

En pantallas pequeñas el resumen aparece primero. Los formularios de edición usan los diálogos existentes. La guía 50/30/20 pasa a ser una referencia opcional. Al comenzar otro mes se puede partir de cero o copiar explícitamente un mes anterior. La copia incluye ingreso, frecuencia y montos planeados, y abre la configuración del nuevo mes para revisión.

### Ejemplo con tus cifras

| Rubro | Tipo | Planeado al mes | Apartar por quincena |
| --- | --- | ---: | ---: |
| Teléfono | Fijo | $700 | $350 |
| Gasolina | Variable | $3,600 | $1,800 |
| Súper | Variable | $4,000 | $2,000 |
| Gastos personales | Variable | $4,000 | $2,000 |
| **Total** | | **$12,300** | **$6,150** |

Con un ingreso mensual ilustrativo de $20,000 MXN, quedan $7,700 por asignar. Con frecuencia semanal, el mismo presupuesto requiere $3,075 por cobro en un mes de cuatro pagos o $2,460 en uno de cinco. Si registras $3,000 de gasolina, Plan muestra 83 % utilizado y $600 disponibles en ese rubro.

### Reglas de cálculo y decisiones propuestas

- **Planeado y real.** El ingreso configurado es una referencia y los apartados son montos sugeridos. El gasto real sale de los movimientos guardados. Registrar un cobro de teléfono aumenta lo gastado y conserva los $700 del plan. Editar o eliminar un movimiento vuelve a calcular el avance. Cada movimiento entra una sola vez en el total.
- **Reserva.** Total mensual a apartar = gastos fijos + topes variables. Por asignar = ingreso mensual estimado − total a apartar. Si el resultado es negativo, mostrar el déficit. Mostrar fijos y variables por separado porque un tope variable representa un máximo planeado. El exceso de gasto se muestra como alerta visual y se puede seguir registrando.
- **Fechas.** Mensual muestra un apartado sin fecha. Quincenal reparte entre dos cobros, con fechas de referencia el 15 y el último día del mes. Semanal enumera las fechas del día de pago seleccionado en el mes. Si al vencer un gasto fijo los apartados programados hasta ese día no cubren el monto, mostrar cuánto conviene apartar por adelantado. Para un día 29, 30 o 31 que falte, usar el último día del mes.
- **Centavos y moneda.** MXN en el MVP. Dividir los centavos de cada rubro en partes enteras y distribuir los centavos sobrantes en los primeros cobros. El total por cobro es la suma de sus rubros y el total de los cobros siempre cuadra con el mensual.
- **Mes y alcance.** Usar el mes calendario de `America/Mexico_City` para fechas de gastos y apartados. Contar únicamente gastos personales MXN del titular, por fecha del movimiento. Gastos compartidos, liquidaciones e ingresos registrados quedan fuera del gasto real del Plan.
- **Clasificación.** Al crear o editar un gasto personal, el rubro del plan es opcional. Un gasto sin rubro sigue en el total y se asigna al límite anterior de su categoría si existe para ese mes. Los demás aparecen en «Sin rubro», con acceso a editarlo. Un gasto vinculado a un rubro que carece de monto en ese mes aparece como «Sin presupuesto». Se conservan los gastos y presupuestos de rubros archivados. Su selección se oculta para gastos nuevos y se conserva en movimientos existentes.
- **Histórico.** Conservar montos y etiquetas por mes. Editar un mes afecta ese mes. Copiar configura el mes destino en una operación y conserva los movimientos que ya existan allí. Los montos asignados se reinician con el nuevo plan mensual, sin arrastrar excedentes o sobrantes. Cuando falta configurar el ingreso, mostrar «Configura tu ingreso» en lugar del resultado de disponibilidad. Un ingreso confirmado de $0 sí permite calcular el déficit.
- **Suscripción, propuesta.** El presupuesto manual, los rubros, el cálculo de apartados y las gráficas quedan en Gratis/Básico, que ya incluye editar límites. La automatización de movimientos recurrentes conserva el acceso actual de Plus/Familia. Los gastos que esa automatización ya registró aparecen en el gasto real y se pueden clasificar. La vinculación automática de una regla recurrente con un rubro queda como extensión separada.
- **Alcance del MVP.** Configuración manual, registro de gastos desde Movimientos y consulta personal. Importación de Excel, transferencias, fondos apartados en el banco, recordatorios nuevos, crecimiento a otras monedas y planes compartidos quedan fuera de este lanzamiento.

## Punto de partida en MyBudget

- `src/app/plan/page.tsx` muestra la guía 50/30/20 y los límites del mes actual. `src/app/plan/actions.ts` ya permite guardar límites básicos y controla la automatización según la suscripción.
- `monthly_budgets` guarda un límite por usuario, mes y categoría fija. Para tener Teléfono e Internet bajo una misma categoría hacen falta rubros reutilizables y montos mensuales por rubro.
- `src/lib/read-transactions.ts` consulta los últimos 200 movimientos personales. El historial y los totales del nuevo Plan requieren una consulta agregada por mes con límites de fecha.
- El registro rápido pasa por `src/features/dashboard/dashboard.tsx` y `src/app/api/transactions/route.ts`. La edición pasa por `src/app/transactions`. Los movimientos guardados sin conexión usan `src/lib/offline/queue.ts`.

## Modelo de datos y contratos

| Registro | Datos y responsabilidad |
| --- | --- |
| `budget_months` | Clave `(user_id, month)`, donde `month` es el primer día del mes. Guarda ingreso esperado en centavos, frecuencia `monthly / semimonthly / weekly` y día ISO de cobro para semanal. Ingreso cero válido. |
| `budget_items` | ID, titular, nombre, categoría personal existente y fecha de archivo. Identidad estable al reusar un rubro en otro mes. Restricción única en `(user_id, id)` para validar referencias por titular. |
| `budget_month_lines` | Clave `(user_id, month, budget_item_id)`. Guarda monto positivo en centavos, tipo `fixed / variable`, vencimiento opcional solo para fijo, nombre y categoría del mes. Referencias compuestas a `budget_months` y `budget_items`. |
| `transactions.budget_item_id` | Campo opcional. La FK compuesta `(owner_id, budget_item_id)` confirma el titular. Un check exige gasto personal si hay rubro. El archivo lógico del rubro conserva el vínculo. |
| `monthly_budgets` | Conservar límites previos y mostrarlos como topes variables «Límite anterior» del mes, editables y eliminables desde Plan. Un gasto ya vinculado a un rubro nuevo cuenta solo en ese rubro. Un gasto sin vínculo se asigna al límite anterior de su categoría, si existe en ese mes. Si se elimina el límite, pasa a «Sin rubro». Cuando coexistan un límite anterior y un rubro nuevo de la misma categoría, señalar que ambos montos forman parte de lo planeado y ofrecer editar o quitar el límite anterior. |

Activar RLS por titular en las tres nuevas tablas, restringir operaciones explícitamente al rol autenticado y validar en servidor las fechas, los importes seguros y el alcance. Reusar las categorías actuales de Movimientos y sus reglas de ingreso/gasto. Al elegir un rubro activo en un gasto nuevo, rellenar su categoría actual. Al editar un gasto sin cambiar el rubro, conservar la categoría del movimiento salvo que el usuario la cambie explícitamente. Confirmar eliminaciones de líneas y mantener el gasto histórico.

**Consulta de gasto real.** `get_personal_plan_actuals(p_end_month date, p_month_count integer) → jsonb` devuelve meses y grupos de gasto con `month, category, budgetItemId, spentCents`. Autenticar con `auth.uid()`, mantener RLS con `security invoker` y validar un intervalo de 1 a 6 meses. El rango de `occurred_at` usa límites semiabiertos desde el primer día inicial hasta el primer día posterior al mes final, convertidos de hora local a UTC. Agrupar después de filtrar para aprovechar el índice de movimientos personales. Devolver todos los grupos como un resultado, aunque haya más de 200 gastos. Los filtros de detalle de Movimientos deben usar los mismos límites de mes y de titular.

**Copia de mes.** `copy_personal_budget_month(p_source_month date, p_target_month date) → void` copia configuración, líneas de rubros activos y límites anteriores del origen. Requiere que el origen tenga configuración mensual y que el destino posterior esté vacío de configuración y límites. Una transacción protege la copia completa y la clave única evita sobrescribir ante un doble clic concurrente. Copiar las etiquetas de los rubros activos desde su definición actual. Mostrar cuáles quedaron fuera por estar archivados. Un mes con límites anteriores puede configurar su ingreso y frecuencia directamente.

## Entregas y verificaciones

Casos prioritarios de revisión. Los apartados con centavos que sobran deben cuadrar. El vencimiento temprano debe mostrar el faltante. La consulta histórica debe cubrir más de 200 registros. La copia debe resistir un reintento sin sobrescribir el destino. La sincronización offline debe aceptar gastos anteriores al nuevo esquema y conservar el rubro propio archivado.

### 1. Calendario y cálculos

**Crear:** `src/lib/monthly-plan.ts` y `src/lib/monthly-plan.test.ts`.

- [ ] Escribir pruebas de $12,300 mensuales y $6,150 por quincena. Probar viernes de noviembre y octubre de 2026, con cuatro y cinco cobros respectivamente. Dividir $700.01 en $350.01 y $350.00. Probar un vencimiento el 20 con $350 por adelantar y la cobertura del día 31 en febrero. Cubrir ingreso cero, exceso indicado y atribución única cuando conviven un límite anterior y un rubro nuevo.
- [ ] Ejecutar `npm test -- src/lib/monthly-plan.test.ts` y comprobar el fallo mientras las funciones no estén implementadas.
- [ ] Definir `PaySchedule` como unión de las tres frecuencias con `weekday` entero de 1 a 7 para semanal. Implementar `getReserveSchedule(month, schedule, lines)`, que devuelve las fechas y los montos por rubro de cada apartado, junto con el faltante por vencimiento de los gastos fijos. Para mensual, devolver un apartado con fecha vacía y sin indicador de faltante.
- [ ] Implementar `summarizeMonthlyPlan(expectedIncomeCents, plannedLines, actualGroups, legacyLimits)`, con totales fijos y variables, monto por asignar, avance por rubro y gasto sin presupuesto. Representar el porcentaje como ausente cuando el rubro carezca de monto y calcular el estado con la proporción sin redondear.
- [ ] Volver a ejecutar `npm test -- src/lib/monthly-plan.test.ts` y comprobar que pasa.

### 2. Persistencia privada y continuidad con datos existentes

**Crear:** una migración aditiva en `supabase/migrations/` y `supabase/tests/003_monthly_plan.test.sql`. **Actualizar:** `src/types/database.ts`.

- [ ] Crear las tablas, FK, checks y políticas descritas arriba. Agregar el vínculo opcional en movimientos. Mantener los límites anteriores en su tabla y conservar el ID de rubro en gastos ya vinculados.
- [ ] Implementar las funciones de consulta de gasto y copia de mes. Autorizar la ejecución a usuarios autenticados y limitar ambos contratos al usuario de sesión.
- [ ] Probar con dos usuarios que las lecturas y escrituras propias pasan, las ajenas se deniegan y un rubro ajeno o un movimiento de grupo no puede vincularse. Confirmar que el total incluye 201 movimientos y excluye grupos, ingresos, otras monedas y transacciones fuera del mes. Probar el cambio de día entre UTC y Ciudad de México. Verificar que dos intentos de copia dejan un solo plan destino con sus líneas, sin cambiar el mes origen ni los movimientos.
- [ ] Ejecutar `npm run db:start` y `npm run db:test` en una instancia local. Probar también la actualización de un esquema con límites y movimientos existentes.

### 3. Configurar y repetir un mes

**Modificar:** `src/app/plan/page.tsx`, `src/app/plan/actions.ts`, `src/app/plan/plus-plan-tools.tsx`. **Crear:** `src/app/plan/monthly-plan-content.tsx` y `src/lib/read-monthly-plan.ts`.

- [ ] Implementar `readMonthlyPlan(month)` con configuración, rubros, líneas, límites anteriores y agregados. Validar `?month=AAAA-MM` y tomar el mes actual local como alternativa. En modo demo, preparar un mes de ejemplo sin escrituras en Supabase.
- [ ] Implementar acciones autenticadas para guardar la configuración, guardar o quitar una línea, archivar rubro y copiar mes. Hacer atómica la creación de rubro y su primera línea. Mantener el mes en la URL al guardar. Los formularios muestran errores de campo y confirmación antes de quitar una línea.
- [ ] Integrar selección de mes, ingreso, frecuencia, dos bloques de rubros, total mensual, apartados por fecha y estado vacío. Reutilizar diálogos, confirmaciones y navegación móvil. Mover la automatización actual y la guía 50/30/20 a secciones secundarias.
- [ ] Verificar creación, edición, eliminación y copia desde el navegador en Supabase de prueba. El escenario incluye un usuario Básico con un límite anterior, un rubro archivado que sigue visible en el histórico y un mes con gastos registrados que aún carece de presupuesto.

### 4. Etiquetar gastos y mostrar avance

**Modificar:** `src/app/page.tsx`, `src/features/dashboard/dashboard.tsx`, `src/features/transactions/schemas.ts`, `src/app/api/transactions/route.ts`, `src/app/transactions/{page.tsx,actions.ts}`, `src/lib/{transactions.ts,offline/queue.ts}` y los componentes de Plan.

- [ ] Dar a los gastos personales un selector opcional de rubro al crear y editar. El cambio de gasto a ingreso limpia el rubro. Aceptar los movimientos ya guardados y los envíos offline antiguos sin ese campo. Cuando un envío offline incluya un rubro propio archivado durante la desconexión, conservarlo al sincronizar. Incorporar el ID opcional al contrato de Movimientos y validar pertenencia en la base.
- [ ] Incorporar barras por rubro más el comparativo de seis meses. El primer panel ordena los rubros excedidos y próximos al límite antes de los demás. Mostrar «Sin rubro», «Sin presupuesto» y un enlace a los movimientos filtrados por mes y rubro, incluido el filtro equivalente para un límite anterior. Hacer el filtrado y la paginación en servidor, antes de limitar los movimientos de detalle. Distinguir falta de plan de gasto cero.
- [ ] Probar gasto nuevo desde Inicio, reclasificación y eliminación desde Movimientos, navegación al detalle y sincronización de un gasto previamente en cola. Verificar que el plan no muestra en el gasto real un registro todavía pendiente de sincronizar.

### 5. CI y salida a beta

**Modificar:** `e2e/dashboard.spec.ts`. **Crear:** `e2e/monthly-plan.spec.ts` para la vista demo y los recorridos disponibles sin credenciales.

- [ ] Alinear las expectativas de navegación y 50/30/20 con la nueva interfaz. Agregar una prueba que compruebe la consistencia de cantidades, el cambio de mes y el estado sin presupuesto en escritorio y vistas móviles. Validar el flujo autenticado completo con usuarios de prueba de Básico y Plus en una instancia de prueba.
- [ ] Ejecutar `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` y `npm run db:test`. Para la suite demo, usar el entorno sin credenciales de Supabase de CI.
- [ ] Aplicar primero la migración aditiva en el entorno de prueba y validar la vista con datos previos. Para publicar, aplicar la migración en Supabase antes de activar el código que depende del esquema nuevo. Verificar en Vercel el perfil Básico, los saldos, una fecha de cierre de mes y la automatización de una cuenta Plus/Familia. Si hay que revertir la aplicación, conservar las tablas nuevas y los planes registrados.

## Criterio de aceptación

Una persona captura sus $20,000 mensuales y los cuatro rubros del ejemplo, ve $12,300 planeados, $6,150 por quincena y $7,700 por asignar. Al guardar $3,000 de gasolina ve $600 disponibles en el rubro. Puede consultar el mes anterior y copiar su plan al siguiente con independencia de los movimientos que ya estén registrados en el mes destino. Los cargos de un grupo siguen fuera del cálculo y una segunda cuenta solo ve sus propios datos.
