# Arquitectura y decisiones técnicas

## Stack
| Capa | Elección | Motivo |
|---|---|---|
| Aplicación | Next.js 15 (App Router) + React 19 + TypeScript 5 | Render en servidor para SEO, un solo proyecto para sitio, panel y acciones de servidor. |
| Estilos | Tailwind CSS 4 | Tokens del kit de marca en `src/styles/digibox.tokens.css` (copia de `brand/`), clases de componentes en `src/app/globals.css`. Ver [MARCA.md](MARCA.md). |
| Tipografía | Inter variable local (`next/font/local`) | Archivo WOFF2 en `src/app/fonts/` con licencia OFL 1.1; sin solicitudes a servicios externos de fuentes. |
| Datos | Prisma 6. SQLite en desarrollo, PostgreSQL en producción | Mismo esquema; solo cambia `provider` y `DATABASE_URL`. |
| Autenticación | Sesión JWT firmada (jose) en cookie httpOnly, contraseñas con bcrypt | Sin dependencias externas; roles `ADMIN` y `COMERCIAL` para el equipo y cuentas de clientes aparte. |
| Imágenes | sharp | Cada foto se convierte a WebP en 480, 960 y 1600 px y se guarda una miniatura para el placeholder. |
| Validación | Zod | En las solicitudes públicas (cotización y contacto). |

> TypeScript queda fijado en la versión 5: Next.js 15 no es compatible con TypeScript 7.

## Modelo de datos
```
Category 1─N Product N─M Material   (ProductMaterial: mínimo propio y restricción por material)
                 │
                 N─M Die (guía/troquel) (ProductDie)
Product / Material / Die 1─N *Image ─N─1 MediaAsset   (galerías independientes; imagen principal y orden)
QuoteRequest 1─N QuoteItem ─► Product, Material, Die
             1─N QuoteAttachment, QuoteNote, QuoteStatusLog
User (ADMIN | COMERCIAL)
Customer 1─N Address, 1─N QuoteRequest   (clientes del sitio, separados de User)
Product, Material 1─N PriceTier   (escalas de precio por producto, material y calibre)
Customer 1─N Order 1─N OrderItem, 1─N Payment, 1─N OrderStatusLog   (pedidos con líneas congeladas, pagos e historial)
QuoteRequest 1─0..1 Order   (conversión de cotización aprobada, Order.quoteId único)
Setting (clave/valor, p. ej. shippingFlatCop)
HomeImage (slot 0..2) ─N─1 MediaAsset   (fotos del encabezado del inicio)
Testimonial                              (casos y testimonios, administrables; la sección del inicio se oculta sin activos)
Category.useCase                         (usos separados por coma; alimenta "Compra por uso" y ?uso=<slug>)
```
Decisiones clave:
- **Guías independientes.** `Die` tiene código único, costo de fabricación (COP, entero), estado `EXISTENTE | POR_FABRICAR | INACTIVA`, fecha y observaciones. Su costo nunca se mezcla con el de las unidades.
- **Compatibilidad en la relación.** `ProductMaterial` guarda qué materiales sirven para cada producto y permite un mínimo distinto por material (`minQtyOverride`).
- **Cantidades mínimas estructuradas.** `minOrderQty`, `unit`, `packSize` (múltiplo) y `qtyTiers` (escalas). La cotización ya valida el mínimo en el servidor, y la Fase 2 usará los mismos campos.
- **Cotización con líneas.** Cada `QuoteItem` guarda producto, material, cantidad, medidas, si requiere guía nueva y la guía asignada. También guarda una copia del nombre del producto, para conservar el histórico aunque el producto cambie.
- **Historial de estados** en `QuoteStatusLog` para trazabilidad.
- **Clientes.** `Customer` guarda razón social, NIT, estado de aprobación y datos de facturación; `Address` las direcciones de entrega; `Setting` los valores editables como el envío fijo (`shippingFlatCop`); `HomeImage` las tres fotos del inicio, con respaldo en productos destacados si falta alguna.
- **Dos sesiones separadas.** El equipo usa la cookie `digibox_session` y los clientes `digibox_customer` (JWT con audiencia `customer`, mismo `AUTH_SECRET`). `getSession()` del panel rechaza cualquier token con audiencia, así que una sesión de cliente nunca abre `/admin`. Al cambiar la contraseña de un usuario interno se guarda `User.passwordChangedAt` y se invalidan las demás sesiones emitidas antes. Los clientes funcionan igual: el JWT lleva `iat`, `Customer.passwordChangedAt` revoca sesiones anteriores y `getCustomer()` devuelve null para clientes SUSPENDIDOS (RECHAZADO conserva solo lectura vía `requireWritableCustomer`). En producción `AUTH_SECRET` es obligatorio (`src/lib/secret.ts`). El registro tiene límite por IP y el ingreso por correo+IP, en memoria (no compartido entre instancias).
- **Precios por volumen.** `PriceTier` (producto, material, calibre, `fromQty`, `unitPrice` COP entero con IVA incluido). Solo se leen con `getPricesForViewer()`, que devuelve `null` si el visitante no es un cliente aprobado, y las páginas públicas son `force-dynamic`. Ver [FASE-2.md](FASE-2.md).
- **Pedidos y pagos (Wompi).** `Order` congela líneas, facturación y dirección de entrega al pagar; `Payment` guarda cada intento con su referencia única. El estado del pago solo cambia por el evento firmado en `POST /api/pagos/wompi` (`src/lib/payment-events.ts`, idempotente y atómico); `/pago/resultado` solo informa. La firma de integridad del Web Checkout y la verificación de eventos están en `src/lib/wompi.ts` (puro, sin base de datos). Variables: `WOMPI_ENV`, `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_EVENTS_SECRET`, `WOMPI_INTEGRITY_SECRET` (sin valores en el repositorio). URL de eventos a registrar en Wompi: `<SITE_URL>/api/pagos/wompi` (producción: `https://digibox-production.up.railway.app/api/pagos/wompi`), una por ambiente. Con envío 0 no se paga en línea. Detalle en [FASE-2.md](FASE-2.md).
- **Estados de pedido e historial.** `Order.status` es el estado de fabricación y `paymentStatus` va aparte. Las transiciones viven en `src/lib/order-status.ts` (puro, sin alias `@/`), se validan en el servidor y se aplican con `updateMany` condicionado al estado anterior junto con su `OrderStatusLog`. Las acciones del panel están en `src/modules/admin/orders.ts` (cambio de estado, notas, cancelación, pago fuera de línea, reconciliación, expiración manual) y la conversión de cotización en `src/modules/admin/quotes.ts`. Los avisos al cliente salen de `src/lib/order-mail.ts` con `try/catch` y nunca rompen la operación; sin `RESEND_API_KEY` solo se registran. `reconcilePendingPayment` (`src/lib/payment-events.ts`) consulta Wompi por referencia y reutiliza `applyTransactionEvent`. Rutas: `/admin/pedidos`, `/admin/pedidos/[id]`, `/cuenta/pedidos/[number]`. Cancelar un pedido pagado solo marca `refundRequired`: el reembolso es manual en Wompi. Detalle en [FASE-2.md](FASE-2.md).
- **Avisos flash.** Los errores y confirmaciones del panel viajan en una cookie httpOnly de un solo uso (`src/lib/flash.ts`, se borra con `DELETE /api/flash` desde `FlashAlert`), no en `?error=`. La URL queda limpia.
- **Cambios aditivos recientes (UX).** `Category.useCase` y `Testimonial` se agregaron solo con `ADD COLUMN ... DEFAULT` y `CREATE TABLE`, sin `UNIQUE` ni `NOT NULL` sin valor por defecto. Verificado con `prisma migrate diff` (postgresql) desde el esquema de 89b4c87; el SQL está en [AUDITORIA-UX.md](AUDITORIA-UX.md).
- **Guías internas.** `Die` y sus costos solo existen en el panel; el sitio público y la cuenta del cliente no los muestran.
- Listas como colores, calibres, etiquetas y especificaciones se guardan como JSON en texto, compatible con SQLite. En PostgreSQL pueden migrarse a `jsonb` si se necesitan consultas sobre ellas.

## Imágenes y archivos
- `src/lib/media.ts` concentra el almacenamiento (`putFile`, `getFile`, `removeFile`). Hoy escribe en `storage/`. Para producción en la nube basta con reimplementar esas tres funciones sobre S3 o Cloudflare R2.
- Las imágenes públicas se sirven en `/uploads/<clave>-<ancho>.webp` con caché inmutable de un año. El componente `Photo` arma `srcset`/`sizes`.
- Un `MediaAsset` que ya nadie usa se borra junto con sus archivos (`gcAsset`).
- Los adjuntos de cotizaciones están en `storage/quotes`, son privados y se sirven solo a usuarios autenticados en `/admin/archivos/...`. Se aceptan imágenes, PDF, AI, EPS, DXF y ZIP, hasta 5 archivos de 10 MB cada uno.

## Seguridad
- Todas las rutas y acciones del panel llaman a `requireUser()`; eliminar exige el rol `ADMIN`.
- Límite de 5 intentos fallidos de inicio de sesión por correo en 15 minutos, y de 5 contraseñas actuales erróneas al cambiar la contraseña. Está en memoria: si hay varias instancias, moverlo a Redis.
- Formularios públicos con campo trampa (honeypot) contra bots y validación Zod en el servidor.
- `/cuenta` y `/admin` están excluidos en `robots.txt` y marcado `noindex`.

## SEO
- URLs amigables: `/catalogo`, `/producto/<slug>`, `/materiales`, `/como-trabajamos`, `/contacto`, `/cotizar`.
- Título y descripción por página, con campos SEO editables en productos y categorías. Open Graph con la foto principal.
- JSON-LD `Organization` y `Product`, `sitemap.xml` dinámico y `robots.txt`.
- HTML semántico, `lang="es-CO"`, fuentes con `display: swap`, imágenes con carga diferida y prioridad en las de arriba.

## Cambios de esquema y advertencias de Prisma
`scripts/start.mjs` ejecuta `prisma db push` sin `--accept-data-loss`. Si un cambio de esquema hace que Prisma advierta posible pérdida de datos, el arranque falla y el sitio cae. Las pruebas locales con SQLite no muestran estas advertencias, así que hay que revisar el SQL de PostgreSQL antes de unir a `main`:

```
npx prisma migrate diff --from-schema-datamodel <esquema anterior, con provider postgresql> --to-schema-datamodel <esquema nuevo, con provider postgresql> --script
```

- Prisma advierte con cualquier `CREATE UNIQUE INDEX` sobre una tabla existente, aunque la columna sea nueva y quede en NULL. Evita `@unique` nuevo en tablas con datos.
- Evita también columnas `NOT NULL` sin `@default`, quitar columnas o tablas y reducir tipos. Las columnas nuevas deben ser opcionales o tener `@default`; los índices normales (`@@index`) no advierten.
- Una cotización genera un solo pedido sin índice único: `createOrderFromQuote` marca `QuoteRequest.convertedAt` con una actualización condicional (`where convertedAt is null`) dentro de la transacción que crea el pedido. El envío que llega segundo recibe `count = 0` y devuelve el pedido existente.
- Si algún día hace falta un cambio que Prisma marque y se sepa seguro, aplícalo antes con SQL manual en la base de producción y no agregues `--accept-data-loss` de forma general.

## Visor 3D: datos del producto
- `Product.boxLength`, `boxWidth`, `boxHeight` (`Float?`) guardan las medidas **en milímetros**. Se eligió mm por ser la unidad de la industria de empaques y evitar decimales de cm; el texto libre `dimensions` sigue en cm y no se modifica.
- `Product.box3dType` (`String @default("")`): `""` sin visor, `tuck` plegadiza, `lid-base` tapa y base, `mailer` envío, `briefcase` maletín con asa.
- Límites: 10 a 1500 mm, validados en `src/lib/box3d.ts`. Con un tipo elegido las tres medidas son obligatorias.
- El panel puede sugerir medidas leídas de `dimensions` (botón «Sugerir desde Medidas»); nunca las guarda sin que la persona las aplique y guarde.
- Los campos no incluyen precios ni datos de guías. Cambio de esquema solo aditivo (4 `ADD COLUMN`).

## Despliegue sugerido
- Servidor Node (VPS, Railway, Render) con PostgreSQL gestionado y almacenamiento S3/R2.
- En Vercel u otro servicio sin disco persistente es obligatorio usar S3/R2 para `storage/`.
- Respaldos: base de datos y bucket de archivos.
