# Apartados por tag

**Flujo.** En Plan se crean tarjetas por alias y tags con un destino opcional. Cada concepto del mes puede tener un tag y un nombre de categoría propio. La vista por cobro conserva el monto por concepto, suma por tag y muestra una casilla Guardado para cada grupo y fecha.

**Datos.** Ampliar las líneas del mes con tag y categoría visible. Usar llaves por titular y políticas de acceso de Supabase para los catálogos y los checks. Al copiar un mes, copiar la clasificación de sus conceptos y dejar los checks pendientes. Los catálogos de tags y tarjetas se reutilizan en todos los meses. Cambiar la tarjeta asignada a un tag cambia su destino visible y deja pendiente un check anterior cuyo destino ya no coincide.

**Dashboard.** Mostrar barras con lo planeado y lo gastado por categoría, tomando los gastos personales del mes. Incluir el porcentaje del ingreso que representa cada categoría planeada cuando el ingreso es positivo.

- [x] Probar reparto exacto, agrupación, ajustes de destino y categorías en `src/lib/plan-envelopes.test.ts`.
- [x] Crear la migración y probar copia, privacidad y checks independientes en PostgreSQL aislado con `supabase/tests/004_plan_envelopes.test.sql`.
- [x] Integrar catálogos, selector de tag, checks y barras en Plan. Verificar subtotales y la gráfica en navegador en modo demostración.
- [ ] Verificar la edición autenticada con Supabase antes de publicar.
