# Fase 2: tienda mayorista

La Fase 1 dejó listas las piezas que la tienda reutiliza: productos con mínimos estructurados, compatibilidad de materiales y cotizaciones con líneas. La Fase 2 agrega clientes con cuenta, precios por volumen, carrito, pago en línea y pedidos.

## Decisiones del dueño
- **Pasarela: Wompi.** Se trabaja en modo pruebas hasta que exista el comercio. La confirmación llega por webhook firmado y el estado del pago nunca se confía al navegador.
- **Clientes aprobados manualmente.** Cualquiera puede solicitar registro, pero un cliente solo ve precios y compra cuando el equipo lo aprueba (`PENDIENTE`, `APROBADO`, `RECHAZADO`, `SUSPENDIDO`).
- **Precios cargados desde el panel.** Los precios por volumen se cargan en `/admin/productos/[id]`, por producto, material y calibre. Lo que no tiene precio se muestra como «Precio a cotizar» y sigue funcionando con cotización.
- **IVA 19 % incluido.** Los precios ya traen el IVA. No se suma aparte en el carrito ni en el pedido.
- **Envío fijo configurable.** El valor vive en `Setting` con la clave `shippingFlatCop` y se edita en `/admin/ajustes` (solo administrador). `0` significa por definir.
- **Guías y troqueles 100 % internos.** El cliente nunca ve códigos, estados ni costos de guías. No existe `CustomerDie` ni un cobro de guía visible. Si `OrderItem` conserva un campo `dieCharge`, es solo de uso interno y no se expone en el sitio, los correos ni las respuestas públicas. Lo personalizado se pide por cotización con la opción "medidas especiales o diseño nuevo", y el equipo resuelve la guía por dentro. La prueba `scripts/tests/no-guias.mjs` vigila que el sitio público no filtre nada de esto.
- **Datos de contacto reales pendientes.** Teléfono, correo, dirección y WhatsApp se definen por variables de entorno cuando el dueño los entregue. No se inventan.

## Entidades
Hechas en la etapa 1:
```prisma
model Customer { id, email, passwordHash, companyName, nit, contactName, phone, status, statusNote,
                 approvedAt, termsAcceptedAt, datos de facturación   addresses Address[]  quotes QuoteRequest[] }
model Address  { id, customerId, label, contactName, phone, department, city, line1, isDefault }
model Setting  { key, value }       // shippingFlatCop
model HomeImage { slot, assetId, alt }   // fotos del encabezado del inicio
```
Hecho en la etapa 2:
```prisma
model PriceTier {
  id String @id @default(cuid())
  productId String; materialId String
  gauge String @default("")   // "" = todos los calibres
  fromQty Int                 // cantidad desde la cual aplica la escala
  unitPrice Int               // COP entero por unidad, IVA 19 % incluido
  createdAt DateTime @default(now()); updatedAt DateTime @updatedAt
  product Product @relation(onDelete: Cascade); material Material @relation(onDelete: Cascade)
  @@unique([productId, materialId, gauge, fromQty])
  @@index([productId])
}
```
Hecho en la etapa 3: `Cart` y `CartItem` (ver «Etapa 3: carrito»).

Hecho en la etapa 4 (ver «Etapa 4: checkout y pagos»): `Order`, `OrderItem` y `Payment`.

Hecho en la etapa 5 (ver «Etapa 5: pedidos»): `OrderStatusLog` (historial) y el vínculo `Order.quoteId` para convertir una cotización aprobada en pedido. `OrderItem.customization` no existe; lo personalizado sigue yendo por cotización y llega al pedido como `OrderItem.notes`.

## Cómo encaja con lo existente
| Necesidad | Dato ya disponible |
|---|---|
| Validar cantidades mínimas | `Product.minOrderQty`, `packSize` y `ProductMaterial.minQtyOverride`. La regla está en `src/modules/quotes.ts` y puede moverse a un servicio común. |
| Precio por volumen | `PriceTier` guarda cada escala con su valor. `Product.qtyTiers` sigue siendo informativo (texto de la ficha). |
| Convertir cotización en pedido | `QuoteRequest.customerId` ya se llena cuando el cliente cotiza con sesión. Cada `QuoteItem` pasa a un `OrderItem` cuando la cotización está `APROBADA`. |
| Selección de material en el carrito | Solo se ofrecen los materiales de `ProductMaterial` del producto. |

## Etapas
1. **Hecha.** Registro, ingreso y cuenta de clientes (`/cuenta`), aprobación en `/admin/clientes`, ajustes de envío en `/admin/ajustes`, guías ocultas al público, imágenes del inicio en `/admin/inicio` y cambio de contraseña del panel.
2. **Hecha.** Precios por volumen (`PriceTier`) editables en el panel y visibles solo para clientes aprobados. Detalle en la sección siguiente.
3. **Hecha.** Carrito persistente (`Cart` y `CartItem`) con validación de mínimos y de múltiplos, solo para clientes aprobados. Detalle en la sección «Etapa 3: carrito». El pago en línea no se construyó.
4. **Hecha.** Checkout con Wompi (modo pruebas), webhook firmado en `/api/pagos/wompi` y registro en `Payment`. Detalle en la sección «Etapa 4: checkout y pagos».
5. **Hecha.** Pedidos: estados de fabricación, historial, cancelación, avisos por correo, conversión de cotización aprobada en pedido, pago en línea y fuera de línea, reconciliación con Wompi expiración manual y automática. Detalle en la sección «Etapa 5: pedidos». El WhatsApp automático queda pendiente.

## Etapa 2: precios por volumen

### Modelo y decisión de no usar `PriceList`
Se usa una sola tabla, `PriceTier` (ver arriba), con unicidad por `(productId, materialId, gauge, fromQty)`. No se crea `PriceList` porque hoy no existen condiciones por cliente, por segmento ni por vigencia: una lista de precios sin nada que la distinga de la general sería una tabla y una pantalla de más (YAGNI). Si algún día hay precios por cliente, se agrega una tabla nueva sin tocar `PriceTier`, que es aditiva y compatible con SQLite y PostgreSQL.

Los precios son COP enteros por unidad con el IVA del 19 % incluido. No se suma IVA aparte. El tope por valor es 100.000.000.

### Regla de precio por escala y calibre
`pickUnitPrice(tiers, qty, gauge?)` en `src/lib/pricing.ts` (módulo puro, sin alias `@/`, probado con `tsx`):
- Si hay escalas específicas del calibre pedido, usa solo esas. Si no, usa las de `gauge = ""` (todos los calibres).
- Dentro del grupo elegido devuelve el `unitPrice` de la escala con mayor `fromQty` menor o igual a la cantidad.
- Devuelve `null` si no hay escalas aplicables o si la cantidad queda por debajo de la primera escala. Los mínimos de compra los valida el carrito, no esta función.
- `lowestUnitPrice(tiers)` da el valor para «Desde» en las tarjetas.

### Quién edita precios
`ADMIN` y `COMERCIAL`, igual que el resto del catálogo. La acción `savePrices` (`src/modules/admin/catalog.ts`) exige sesión interna, valida que el material sea compatible con el producto y que el calibre esté en el producto o en el material, y reemplaza solo los ámbitos (material y calibre) presentes en el formulario dentro de una transacción (todo o nada). Cada campo lleva líneas `cantidad: precio`. Se rechazan decimales, cero, negativos, texto y cantidades repetidas, con un mensaje que nombra material y calibre, y el formulario conserva lo escrito. El punto vale solo como separador de miles (`1.500`); `1.5` es decimal y se rechaza. Un campo vacío borra las escalas de ese ámbito y el producto vuelve a «Precio a cotizar».

### Cómo se garantiza que solo los aprobados ven precios
- `getPricesForViewer()` en `src/modules/pricing.ts` es la única puerta de lectura hacia el sitio público. Llama a `getApprovedCustomer()` y, si el visitante no es un cliente `APROBADO`, devuelve `null` sin consultar `PriceTier`. `getCustomer()` ya trata como sin sesión a los `SUSPENDIDO`.
- `getViewerPriceState()` solo sirve para elegir mensajes (visitante, pendiente, rechazado) y nunca trae datos de precio.
- Inicio, catálogo y ficha declaran `export const dynamic = "force-dynamic"`, así que no hay página estática ni caché compartida; la respuesta sale con `Cache-Control: private, no-cache, no-store`.
- Los precios viajan a los componentes solo como props que arma el servidor para aprobados (`price` de `ProductCard` y `PriceTable`). Ni el HTML, ni el payload RSC (`self.__next_f` y las peticiones con cabecera `RSC: 1`), ni los metadatos, el JSON-LD o el sitemap incluyen precios.
- Las pruebas `scripts/tests/precios.mjs` y `precios-calculo.ts` vigilan todo lo anterior. La primera se probó rompiendo a propósito la puerta (devolver precios a un visitante) y falla.

### Cómo la etapa 3 reutiliza `pickUnitPrice`
El carrito llamará a `pickUnitPrice(tiers, qty, gauge)` con las escalas de `(productId, materialId)` leídas en el servidor, y repetirá el cálculo al crear el pedido para guardar `unitPrice` en `OrderItem`. Nunca se confía en un precio enviado por el navegador. Si devuelve `null`, la línea queda «a cotizar» y no se puede pagar.

### Datos demo
`npm run db:reset` carga escalas para la mayoría de productos y un caso con calibre específico (caja plegadiza con cartulina SBS, calibre `350 g`). Quedan sin precio a propósito el estuche plástico (OT-002), el sobre para tarjetas con papel couché y la bolsa con asa con kraft. `prisma/bootstrap.ts` no crea precios.

## Etapa 3: carrito

### Modelo
`Cart` (uno por cliente, `customerId` único) y `CartItem` (`productId`, `materialId`, `gauge`, `quantity`; único por `(cartId, productId, materialId, gauge)`). Se borran en cascada con el cliente. Los cambios son aditivos y compatibles con SQLite y PostgreSQL. `CartItem` no guarda precios: se recalculan siempre en el servidor con `pickUnitPrice`, de modo que un cambio de precios en el panel se refleja de inmediato. La etapa 4 crea `Order` y `OrderItem` a partir del carrito.

### Quién puede usarlo
Solo clientes `APROBADO`. Todas las acciones (`addToCart`, `updateCartQty`, `removeFromCart`, `convertCartToQuote`) y las lecturas (`getCartForViewer`, `getCartCount`) en `src/modules/cart.ts` empiezan por `getApprovedCustomer()`. Visitantes, pendientes, rechazados y suspendidos no reciben precios, ni el botón de agregar, ni el indicador de la cabecera, y `/carrito` solo les muestra un aviso. Un cliente suspendido con artículos pierde el acceso al instante y recupera el carrito si lo reactivan. Ningún precio viaja en HTML ni en RSC para ellos (lo vigila `scripts/tests/carrito.mjs`).

### Reglas de cada línea (`src/lib/order-rules.ts`, común con la cotización)
- Producto activo y material vinculado al producto y con `Material.available`.
- Calibre válido (del producto o del material); obligatorio si existen calibres.
- Cantidad mínima: `minQtyOverride` del material o `minOrderQty` del producto. Múltiplo de `packSize`.
- Debe existir precio para la combinación y la cantidad. Si no, la acción responde que se cotice.
- Agregar una combinación que ya está en el carrito suma la cantidad a esa línea.
- Cualquier precio enviado por el navegador se ignora. Hasta 30 líneas por carrito.
- Cada lectura reevalúa las líneas. Una línea con aviso (producto desactivado, material no disponible, sin precio, bajo mínimo) no cuenta en los totales y bloquea la solicitud de cotización.
- `ProductMaterial.restriction` es texto libre y no se valida automáticamente.

### Conversión a cotización
`convertCartToQuote` crea una `QuoteRequest` vinculada al cliente con las líneas del carrito (no hay pago). En una sola transacción vacía esas líneas (si otro envío ya las vació, se revierte y avisa), calcula el consecutivo y crea la cotización; si el número choca con otra cotización simultánea (`P2002`) reintenta. `addToCart` suma con `increment` para no perder clics simultáneos.

### Rendimiento
La cabecera pública muestra el conteo del carrito, así que `PublicLayout` lee la cookie de sesión y todas las páginas públicas se renderizan por petición (ya ocurría en catálogo y ficha por los precios). Es una decisión aceptada por el tamaño del sitio. Si hiciera falta caché estática, el conteo se movería a un componente cliente.

### Totales
Subtotal de las líneas válidas, con IVA del 19 % incluido (no se suma IVA aparte; la pantalla dice «IVA incluido»). Envío desde `Setting.shippingFlatCop` (ajustes del panel): con 0 se muestra «Envío: por definir» y no se suma, nunca como gratis; con un valor mayor que 0 se suma al total. Lógica pura en `src/lib/cart-totals.ts`.

### Pantallas
- Ficha del producto (aprobados): selector de material, calibre y cantidad con mínimo y múltiplo visibles, precio unitario y total de vista previa, y «Agregar al carrito». Sin precio para la combinación se ofrece «Cotizar».
- `/carrito`: cambio de cantidad (recalcula la escala), quitar, avisos por línea, resumen, enlace «Pagar» a `/checkout` (deshabilitado con el motivo cuando hay avisos o el envío está por definir; desde la etapa 4) y «Solicitar cotización con este carrito», que crea un `QuoteRequest` vinculado al cliente con las líneas del carrito y lo vacía.
- Cabecera: «Carrito (n)» solo para aprobados.
- «Desde» de las tarjetas ignora los materiales no disponibles; si ninguno disponible tiene precio, muestra «Precio a cotizar».

### Decisiones pendientes del dueño
- **Primera escala:** hoy una cantidad entre el mínimo de fabricación y la primera escala de precios no tiene precio y va a cotización. Falta decidir si la primera escala debe coincidir siempre con el mínimo, o si se cobra la primera escala hasta ella.
- **Envío:** valor fijo único (`shippingFlatCop`). Falta definir tarifas por ciudad, peso o volumen si se necesitan.
- **Restricciones de material:** `ProductMaterial.restriction` es texto libre; si se quieren reglas automáticas hay que estructurarlo.
- **Carrito y cotización:** ¿se permite pagar un carrito con medidas especiales? Hoy esas piezas solo se cotizan.
- **Vigencia de precios:** el carrito siempre muestra el precio actual; falta decidir si se avisa cuando cambió desde que se agregó (no se guarda el precio original).
- **Cantidad máxima por línea y por carrito** (hoy 30 líneas, tope técnico de 100 millones de unidades).

### Pruebas
`scripts/tests/carrito.mjs` (playwright), `scripts/tests/carrito-reglas.ts` (tsx, reglas y totales puros), `no-guias.mjs` incluye `/carrito` y `axe-cuenta.mjs` revisa `/carrito` y la ficha con el selector.

## Etapa 4: checkout y pagos

### Modelo
Cambios aditivos, compatibles con SQLite y PostgreSQL (`prisma db push` no pide `--accept-data-loss`).
- `Order`: `number` único (`PED-AAAA-NNNN`), `customerId` (relación `Restrict`: no se puede borrar un cliente con pedidos), `status` de fabricación (hoy `PENDIENTE_PAGO` y `CONFIRMADO`; la etapa 5 agrega el resto), `paymentStatus` (`PENDIENTE` o `PAGADO`), `subtotal`, `shipping`, `total` (COP enteros, IVA incluido), `paidAt`, `contentHash` (anti doble clic) y copia congelada de los datos de facturación y de la dirección de entrega (no depende de `Address`).
- `OrderItem`: líneas congeladas (`materialId` informativo, `productName`, `productCode`, `materialName`, `gauge`, `quantity`, `unitPrice`, `lineTotal`). `productId` es solo informativo, sin clave foránea: el pedido no depende del catálogo. Ninguna guía ni troquel se guarda ni se muestra.
- `Payment`: `provider` (`WOMPI`), `reference` única, `amountInCents` (`BigInt`), `currency`, `status` (`PENDING`, `APPROVED`, `DECLINED`, `VOIDED`, `ERROR`), `providerTransactionId`, `rawPayload` (último evento, máximo 20.000 caracteres) y `lastEventChecksum`. Un pedido puede tener varios pagos (reintentos).

### Flujo
1. `/carrito` enlaza a `/checkout` (solo clientes aprobados; visitantes, pendientes y suspendidos no ven precios ni el botón).
2. En `/checkout` el cliente elige o crea una dirección de entrega y revisa la facturación (si faltan datos obligatorios, el pago se bloquea con un enlace a `/cuenta/facturacion`).
3. `startPayment` (`src/modules/checkout.ts`) recalcula todo en el servidor, crea en una sola transacción el `Order`, sus `OrderItem` y un `Payment` `PENDING`, y devuelve los parámetros del Web Checkout: `public-key`, `currency`, `amount-in-cents`, `reference`, `signature:integrity` y `redirect-url` (`<SITE_URL>/pago/resultado`). El navegador los envía por formulario GET a `https://checkout.wompi.co/p/`.
4. Wompi cobra y avisa al servidor con un evento `transaction.updated` a `POST /api/pagos/wompi`. Ese evento es la única fuente de verdad.
5. Si el evento es `APPROVED`: el pedido pasa a `PAGADO` y `CONFIRMADO`, se registra `paidAt`, se quitan del carrito solo las líneas pagadas y se avisa al equipo (`notifySales`) una sola vez. `DECLINED`, `VOIDED` y `ERROR` dejan el pedido sin pagar, con el carrito intacto, y el cliente puede reintentar.
6. El cliente vuelve a `/pago/resultado`, que solo informa. Ve el pedido en `/cuenta/pedidos`; el equipo, en `/admin/pedidos` (administrador y comercial).

### Decisión: envío 0 bloquea el pago en línea
Con `shippingFlatCop = 0` el envío está «por definir». Cobrar sin saber el envío sería cobrar de menos, así que el botón de pago queda deshabilitado, `startPayment` responde «El envío aún no está definido, solicita una cotización» y se ofrece convertir el carrito en cotización. Para habilitar pagos hay que fijar un valor mayor que 0 en `/admin/ajustes`.

### Idempotencia y seguridad del webhook
- Se lee el cuerpo crudo, se verifica el checksum (SHA256 de los valores de `signature.properties` tomados de `data`, más `timestamp`, más `WOMPI_EVENTS_SECRET`) con comparación en tiempo constante. Como `signature.properties` lo declara el emisor, se exige que incluya como mínimo `transaction.id`, `transaction.status` y `transaction.amount_in_cents`; si no, 401. Firma inválida: 401 y no se toca la base. JSON inválido: 400. Cuerpo mayor a 200 KB: 413.
- Referencia desconocida: 200 sin cambios. Monto o moneda distintos del `Payment`: 200, se guarda el evento y no se marca pagado. Si el evento era `APPROVED` el cliente ya pagó, así que se avisa al equipo (`notifySales`, «Pago aprobado que no coincide en PED-…») una vez por evento.
- **Confirmación con la API de Wompi:** antes de marcar pagado un `APPROVED`, el servidor consulta `GET {base}/transactions/{id}` con la llave privada y exige estado `APPROVED` y la misma referencia, monto y moneda del `Payment`. Así `reference` y `currency`, que Wompi no firma por defecto, dejan de depender solo del cuerpo del evento. Si Wompi no responde, responde error o aún no reporta `APPROVED`, el webhook contesta 500 y Wompi reintenta. Si la transacción no existe o no coincide, se trata como desajuste (200 y aviso al equipo). Solo se consulta para `APPROVED`.
- **Orden de eventos:** un estado final no aprobado (`DECLINED`, `VOIDED`, `ERROR`) no se pisa con un evento posterior, por ejemplo un `PENDING` tardío (se ignora). `APPROVED` sí se aplica desde cualquier estado no aprobado, porque implica dinero cobrado, y nunca se degrada.
- Un `Payment` `APPROVED` no se reprocesa ni se degrada; el mismo evento repetido no duplica efectos. La actualización es atómica (`updateMany` con condición de estado dentro de una transacción), así que dos eventos simultáneos aplican los efectos una sola vez. Un segundo pago aprobado sobre un pedido ya pagado avisa «Pago duplicado» al equipo para gestionar la devolución.
- Un error interno responde 500 para que Wompi reintente.

### Decisiones de la revisión
- **Centavos:** `Payment.amountInCents` pasó de `Int` a `BigInt` (32 bits desborda en PostgreSQL desde COP 21.474.836). Las tablas de pedidos son nuevas y no existen en `master`, así que no hay datos que migrar. El código convierte con `Number(...)` al comparar con el evento (JSON) y al mostrar.
- **Carrito:** al aprobarse el pago solo se borran las líneas que coinciden con las del pedido (producto, material, calibre y cantidad). Para eso `OrderItem` guarda `materialId` (columna aditiva con valor por defecto, informativa y sin clave foránea). Lo agregado o cambiado después de iniciar el pago se conserva.
- **Pedidos duplicados con PostgreSQL:** una restricción única parcial no es portable en Prisma. En su lugar, `startPayment` empieza la transacción con una escritura sin cambio de valor sobre la fila del `Customer`, que toma un bloqueo de fila hasta el commit; dos envíos simultáneos del mismo cliente se serializan y el segundo encuentra el pedido del primero. SQLite ya serializa las escrituras. No se pudo probar con PostgreSQL en este entorno, solo con SQLite.
- **`/pago/resultado`:** el estado de una consulta a Wompi solo se muestra si la referencia de esa transacción es la del pago encontrado.
- **No se hizo:** comparar `timestamp` de eventos (se usa la regla de transiciones, más simple y suficiente).

### Reglas de recálculo
El navegador solo manda el `addressId`. Líneas, precios (`pickUnitPrice` con los precios vigentes), envío y total salen del servidor, con las mismas reglas de línea del carrito (`src/lib/order-rules.ts`). Si alguna línea tiene aviso, no se crea pedido. Si el cliente repite el envío con el mismo contenido (mismo `contentHash` de líneas, dirección y total), se reutiliza el pedido y su pago pendiente; si el pago anterior falló, se crea un `Payment` nuevo con referencia nueva en el mismo pedido. Una vez creado, el pedido no cambia de monto.

### El retorno solo informa
`/pago/resultado` nunca marca pagado ni vacía el carrito. Lee el estado de la base y, si sigue pendiente, consulta la transacción en Wompi (con la llave privada, en el servidor) solo para mostrar «Procesando», «Aprobado» o «Rechazado». Solo muestra pagos del cliente con sesión.

### Variables de entorno
| Variable | Uso |
|---|---|
| `WOMPI_ENV` | `sandbox` (pruebas) o `production`. Elige `https://sandbox.wompi.co/v1` o `https://production.wompi.co/v1`. |
| `WOMPI_PUBLIC_KEY` | Llave pública del comercio. Va en el formulario del Web Checkout. |
| `WOMPI_PRIVATE_KEY` | Llave privada. Solo servidor, para consultar transacciones. |
| `WOMPI_EVENTS_SECRET` | Secreto de eventos. Valida la firma de los avisos. |
| `WOMPI_INTEGRITY_SECRET` | Secreto de integridad. Firma el monto del Web Checkout. |

Los valores salen de comercios.wompi.co, sección Desarrolladores, y nunca se guardan en el repositorio. Si falta alguna, el pago en línea se desactiva con un mensaje y se registra el error sin valores.

`WOMPI_TEST_API_BASE` (opcional, **solo pruebas**) reemplaza la URL base de la API de Wompi en las consultas de transacciones, para inyectar respuestas simuladas. Se ignora siempre con `WOMPI_ENV=production`. No definirla en despliegues. `REQUIRE_WOMPI=1` (variable de las pruebas) activa el modo estricto.

### Pendiente: primer evento real de Wompi
El checksum de eventos sigue la descripción del algoritmo de Wompi, pero nunca se ha verificado con un evento entregado por Wompi: el vector de la documentación (`3476DDA5…8BD0`) no coincide con el SHA256 de su propia cadena (verificado), y las pruebas locales firman con el mismo algoritmo que se prueba. **Tras registrar la URL de eventos, hay que comprobar la primera entrega real** (un pago de prueba en sandbox con el sitio público): el evento debe responder 200 con `outcome: applied`. Un 401 en los registros del servidor («evento con firma inválida») indicaría que el algoritmo difiere. Mientras no se confirme, la etapa no se da por cerrada.

### URL de eventos en Wompi
En comercios.wompi.co, Desarrolladores, «URL de Eventos», registrar `<SITE_URL>/api/pagos/wompi`. En producción: `https://digibox-production.up.railway.app/api/pagos/wompi`. Sandbox y producción tienen cada uno su propia URL de eventos y su propio secreto: hay que registrarla en los dos ambientes (en sandbox solo sirve si el sitio es público; en local no llegan eventos).

### Pruebas
- `scripts/tests/wompi-firma.ts` (tsx): firma de integridad y checksum de eventos con los vectores públicos de la documentación. El ejemplo de eventos de la documentación publica `3476DDA5…8BD0`, pero SHA256 de su propia cadena da `5A18EC5E…EFBE`; la prueba usa este último, calculado de forma independiente.
- `scripts/tests/pagos.mjs` (playwright): acceso, envío 0, parámetros firmados, doble envío, montos manipulados, webhook (firma, monto, referencia, idempotencia, `APPROVED`, `DECLINED` y reintento), retorno falsificado, pedidos en cuenta y panel. Los eventos se simulan firmándolos con `WOMPI_EVENTS_SECRET`, y la confirmación `GET /transactions/{id}` se inyecta con una API de Wompi simulada que levanta el propio script (el servidor bajo prueba arranca con `WOMPI_TEST_API_BASE`). Cubre además: `APPROVED` con monto distinto avisa al equipo, caída de la API y estado distinto responden 500, seis entregas en paralelo aplican una sola vez, pago duplicado avisa, `PENDING` tardío no degrada `DECLINED` ni `APPROVED`, totales mayores a 2^31 centavos y carrito que conserva líneas agregadas después de iniciar el pago.
- `scripts/tests/wompi-sandbox.mjs`: prueba contra `https://sandbox.wompi.co`. **Real:** consulta del comercio, tokenización, transacciones con tarjeta `4242 4242 4242 4242` (`APPROVED`) y `4111 1111 1111 1111` (`DECLINED`) con la firma de integridad generada por la app, consulta por referencia y rechazo de una firma alterada. **Simulado:** la entrega del evento (Wompi solo envía a una URL pública registrada), que el script reenvía al webhook local con la transacción real consultada y firmada con `WOMPI_EVENTS_SECRET`, y el salto al Web Checkout, que se intercepta. El servidor debe correr sin `WOMPI_TEST_API_BASE`, de modo que la confirmación del webhook también va al sandbox real. Sin variables Wompi imprime `SKIP` y sale con 0; con `REQUIRE_WOMPI=1` (modo estricto, para CI) sale con código 2 y un mensaje claro. Lo mismo vale para `pagos.mjs`.
- `no-guias.mjs` incluye `/checkout`, `/pago/resultado` y `/cuenta/pedidos`; `axe-cuenta.mjs` revisa `/checkout`, `/cuenta/pedidos` (lista y detalle), `/pago/resultado` y `/admin/pedidos`.
Las pruebas con Wompi necesitan `node --env-file=.env` tanto para el servidor como para el script. `pagos.mjs` necesita un segundo servidor con `WOMPI_TEST_API_BASE=http://127.0.0.1:4599/v1` (y `BASE`/`SERVER_LOG` apuntando a él); `wompi-sandbox.mjs`, uno sin esa variable.
- `wompi-firma.ts` también prueba la exigencia de propiedades mínimas firmadas y que `WOMPI_TEST_API_BASE` se ignore en producción.

### Decisiones pendientes del dueño
- **IVA desglosado en factura:** los precios traen IVA 19 % incluido y el pedido guarda un solo total; falta definir cómo se desglosa en la factura.
- **Facturación electrónica:** no está integrada; hoy el pedido solo guarda los datos de facturación.
- **Expiración de pedidos pendientes:** resuelta en la etapa 5 (manual y automática, ver «Etapa 5: pedidos»).
- **Reintentos:** hoy se permiten sin límite sobre el mismo pedido. Falta decidir si se limitan.
- **Reembolsos y anulaciones:** no hay flujo; un pago duplicado solo avisa al equipo y la devolución se hace en el panel de Wompi.
- **Correo al cliente:** resuelto en la etapa 5 (ver «Avisos por correo»).
- **Métodos de pago:** el Web Checkout ofrece los habilitados en la cuenta de Wompi; falta decidir cuáles se activan.
- **Llaves de producción:** hay que solicitarlas a Wompi, cargarlas en Railway, poner `WOMPI_ENV=production` y registrar la URL de eventos de producción.

## Etapa 5: pedidos

### Modelo
Cambios aditivos, compatibles con SQLite y PostgreSQL (`prisma db push` sobre una base con pedidos no pide `--accept-data-loss`).
- `Order` agrega: `paymentMethod` (`WOMPI` o `TRANSFERENCIA`, vacío mientras no se paga), `source` (`TIENDA` por defecto o `COTIZACION`), `quoteId` (único, opcional, relación con `QuoteRequest` con `SetNull`: una cotización, un pedido), `carrier`, `trackingNumber`, `shippedAt`, `deliveredAt`, `cancelledAt`, `cancelReason` y `refundRequired`.
- `OrderItem` agrega `notes` (en pedidos de cotización lleva la medida especial, `QuoteItem.customSize`).
- `OrderStatusLog`: `kind` (`ESTADO`, `NOTA` o `MENSAJE`), `fromStatus`, `toStatus`, `note`, `customerVisible`, `userId`, `userName` (copia del nombre) y `createdAt`. Sin autor significa que lo hizo el sistema (webhook, reconciliación). Se borra en cascada con el pedido.

### Máquina de estados
Lógica pura en `src/lib/order-status.ts` (probada con `tsx`). `Order.status` es el estado de fabricación y `Order.paymentStatus` sigue separado.

| Desde | Hacia | Quién lo hace |
|---|---|---|
| `PENDIENTE_PAGO` | `CONFIRMADO` | Solo un pago: webhook, reconciliación o pago fuera de línea. Nunca el selector manual. |
| `CONFIRMADO` | `EN_PRODUCCION` | Panel (administrador o comercial) |
| `EN_PRODUCCION` | `LISTO` | Panel |
| `LISTO` | `DESPACHADO` | Panel, con transportadora y guía de transporte opcionales (máximo 80 caracteres) |
| `DESPACHADO` | `ENTREGADO` | Panel |
| `PENDIENTE_PAGO`, `CONFIRMADO`, `EN_PRODUCCION`, `LISTO` | `CANCELADO` | Panel, con motivo obligatorio |

- Solo se avanza un paso a la vez y exige pedido pagado. **No hay retrocesos**: una corrección se deja como nota. `DESPACHADO` y `ENTREGADO` no se cancelan, y `CANCELADO` y `ENTREGADO` son finales.
- Las transiciones se validan en el servidor contra el estado leído de la base. El cambio se aplica con `updateMany` condicionado al estado anterior dentro de una transacción junto con su registro del historial; si otro usuario cambió el pedido antes, responde «el pedido cambió, recarga». Un POST forzado desde el navegador con una transición inválida se rechaza.
- `DESPACHADO` fija `shippedAt` (y guarda transportadora y guía de transporte); `ENTREGADO` fija `deliveredAt`.

### Cancelación y reembolso manual
- `cancelOrder` exige motivo. Si el pedido está pagado, marca `refundRequired` y la pantalla muestra «Requiere reembolso manual en Wompi». **El sistema no llama a Wompi para reembolsar**: la devolución se hace a mano en el panel de Wompi.
- Si llega un evento `APPROVED` para un pedido ya `CANCELADO`, se guarda el pago, `paymentStatus` queda `PAGADO`, el estado sigue `CANCELADO`, se marca `refundRequired`, se deja una nota interna y se avisa al equipo («Pago aprobado sobre pedido cancelado»).

### Quién puede qué
- **Solo ADMIN:** registrar un pago fuera de línea (`markPaidOffline`), cancelar un pedido con pago aprobado (exige reembolso manual) y la expiración manual. Las acciones validan el rol en el servidor con `requireUser(["ADMIN"])` o, en `cancelOrder`, comprobando `paymentStatus`; el panel oculta los botones a COMERCIAL (en un pedido pagado le muestra un aviso).
- **ADMIN y COMERCIAL:** cancelar pedidos sin pagar (`cancelOrder` con `onlyUnpaid` para COMERCIAL, de modo que si el pago se aprueba entretanto no cancela), cambiar el estado de fabricación, notas y consulta de pagos a Wompi.

### Historial y notas
En `/admin/pedidos/[id]` están las tarjetas «Estado de fabricación», «Notas y mensajes» (casilla «Visible para el cliente») e «Historial» (fecha, estado, autor y tipo; las notas internas van marcadas «Interna»). El cliente solo ve en `/cuenta/pedidos/[number]` las entradas `customerVisible`, una línea de tiempo (`CONFIRMADO` a `ENTREGADO`, con `aria-current` y texto además de color, y `CANCELADO` como estado propio), transportadora y guía de transporte cuando existen, y totales con «IVA incluido». Las consultas filtran por el `customerId` de la sesión: un pedido ajeno responde 404. Un cliente pendiente puede ver sus pedidos propios, uno suspendido no. Notas internas, `userId` y datos de guías o troqueles no se seleccionan ni viajan en HTML o RSC.

### Avisos por correo
`src/lib/order-mail.ts` arma una plantilla de texto común (saludo, estado, mensaje visible opcional, enlace a `/cuenta/pedidos/NUM`, firma DIGIBOX). Envía correo al cliente (`billingEmail`, con respaldo en el correo del cliente) en: pago aprobado, `EN_PRODUCCION`, `DESPACHADO` (con transportadora y guía si hay), `ENTREGADO`, `CANCELADO` (con motivo) y pedido listo para pago (conversión de cotización). **`LISTO` solo envía correo si el equipo escribe un mensaje visible**; si no, solo cambia la línea de tiempo. Al equipo (`notifySales`) se avisa en cancelaciones, pago fuera de línea y pagos anómalos.
- Sin `RESEND_API_KEY` no se envía nada: `notifyCustomer` registra en consola `[notificación a cliente] ab***@dominio · asunto` (correo enmascarado, sin cuerpo).
- Todo envío va protegido con `try/catch`, con tiempo máximo de 8 segundos. Un fallo se registra y **nunca** rompe el cambio de estado ni el webhook (que no responde 500 por un correo).

### Conversión de una cotización aprobada
`linkQuoteCustomer` y `createOrderFromQuote` en `src/modules/admin/quotes.ts`; la tarjeta «Convertir en pedido» está en `/admin/cotizaciones/[id]` y solo aparece con la cotización `APROBADA`.
- **Reglas:** la cotización debe estar `APROBADA` y vinculada a un cliente `APROBADO`; la dirección de entrega debe ser del cliente; cada línea necesita producto y material resolubles. El equipo fija el precio unitario (entero COP, 1 a 100.000.000, IVA incluido) de cada línea y el envío (entero de 0 a 100.000.000). El servidor calcula subtotal, líneas y total; cualquier monto del navegador se ignora. Con precios inválidos el formulario conserva lo escrito.
- **Envío 0:** en pedidos de cotización significa «Sin costo» (el equipo lo decide de forma explícita). La regla de la etapa 4, donde envío 0 bloquea el pago del carrito, no cambia.
- **Una sola vez:** `quoteId` es único. Una segunda conversión, incluso en paralelo (se captura `P2002`), devuelve el pedido existente sin duplicar. La cotización queda `APROBADA` y muestra el enlace al pedido.
- **Sin cliente vinculado:** no se puede convertir. La tarjeta ofrece vincular un cliente `APROBADO` existente (solo si `customerId` es nulo). Desde el panel no se crean clientes.
- **Qué no se copia:** `dieId` y `needsNewDie` nunca pasan al pedido y no se consulta `Die`. Las medidas especiales sí van a `OrderItem.notes`. El cliente no ve «guía» ni «troquel» en estos pedidos.
- Se crea en `PENDIENTE_PAGO`, con `source = COTIZACION`, historial inicial y aviso «tu pedido está listo para pago».

### Pago en línea y fuera de línea de un pedido existente
- **En línea:** `payOrder(number)` en `src/modules/checkout.ts`. Solo para pedidos propios con estado `PENDIENTE_PAGO` y pago `PENDIENTE`. El monto sale de `Order.total` en la base (nunca del navegador) y firma la integridad; reutiliza el `Payment` `PENDING` o crea uno con referencia nueva. El botón «Pagar con Wompi» está en `/cuenta/pedidos/[number]` y el webhook de la etapa 4 hace el resto.
- **Fuera de línea (transferencia):** `markPaidOffline` en `src/modules/admin/orders.ts`. Solo con `PENDIENTE_PAGO` y pago `PENDIENTE`. El equipo escribe una referencia o comprobante obligatorio (máximo 80 caracteres) y una nota. En una transacción crea un `Payment` con `provider = MANUAL`, `APPROVED`, referencia `MANUAL-<número>-<aleatorio>`, **el comprobante en `Payment.providerTransactionId`**, y deja el pedido `PAGADO`, `CONFIRMADO`, `paymentMethod = TRANSFERENCIA`, con historial con autor y la nota como nota interna. Un pago Wompi aprobado después cae en «Pago duplicado». El panel y la cuenta muestran el método («Wompi» o «Transferencia»).

### Reconciliación con Wompi
En el detalle del pedido, cada pago `PENDING` tiene el botón «Consultar estado en Wompi» (`reconcilePayment`, administrador o comercial). `reconcilePendingPayment` (`src/lib/payment-events.ts`) consulta `GET {base}/transactions?reference=REF` con la llave privada (8 segundos de tope), toma la transacción más reciente con referencia exacta y la pasa por `applyTransactionEvent` (la misma lógica del webhook, con checksum sintético `recon:<id>:<estado>`). Así hereda la confirmación de referencia, monto y moneda y la idempotencia: pulsar dos veces, en paralelo o recibir luego el webhook aplica el efecto una sola vez. Si Wompi no responde o aún no tiene transacción («Wompi aún no tiene transacción para este pago»), muestra el error y no cambia nada. Un pago que sigue pendiente tampoco cambia.

### Expiración manual de pedidos sin pago
En `/admin/pedidos`, solo para administrador: «Cancelar pedidos sin pago con más de N días» (N de 1 a 90, por defecto 7, con confirmación). Para cada pedido `PENDIENTE_PAGO` más viejo que N días reconcilia primero sus pagos pendientes. Se omite el pedido si algún pago queda `APPROVED` (se aplica el pago) o sigue `PENDING` en Wompi, o si el pago es inválido. Si Wompi no responde, cuenta como error y no cancela; que Wompi no tenga transacción no impide cancelar. Cancela con el motivo «Expirado por falta de pago» (sin `refundRequired`), con historial, autor y aviso al cliente. Procesa como máximo 200 pedidos por ejecución y muestra «Resultado: N cancelados, N omitidos, N con error». Es el botón manual; el mismo cálculo (`expireOrders`, `src/lib/order-expiry.ts`) lo usa la expiración automática.

### Expiración automática de pedidos sin pago
- **Cómo se dispara:** de forma oportunista. Al cargar `/admin/pedidos` (ADMIN o COMERCIAL) la página programa `maybeAutoExpire()` con `after()` de Next, es decir, después de responder, sin demorar la pantalla. No hay cron externo, ni `setInterval`, ni endpoint interno que proteger. Se eligió porque un solo contenedor de Railway no necesita nada más y no abre una superficie nueva. **Limitación:** si nadie abre el panel de pedidos, no corre. Un pedido vencido sigue sin pago en el sistema, pero el cliente no pierde nada, y se cancela la próxima vez que alguien del equipo entre.
- **Límite de frecuencia:** como máximo una vez por hora. La última ejecución se guarda en `Setting` (clave `orderExpiryLastRun`, milisegundos). El turno se reclama con un compare-and-set (`updateMany` con el valor anterior), así que dos peticiones o instancias simultáneas no ejecutan dos veces. La marca se guarda al reclamar: si la ejecución falla, espera a la siguiente hora. Funciona igual en SQLite y Postgres, sin cambios de esquema.
- **Plazo:** variable `ORDER_EXPIRY_DAYS` (entero de 1 a 90); por defecto 7 días. Un valor inválido vuelve a 7.
- **Lote:** 20 pedidos por ejecución, de los más viejos a los más nuevos. El resto sigue en la siguiente hora (el botón manual procesa hasta 200). Los pedidos omitidos (pago `PENDING` en Wompi) cuentan dentro del lote y se reintentan cada hora.
- **Qué hace por pedido:** lo mismo que el botón manual (reconcilia con Wompi, omite si hay pago aprobado o en proceso o si Wompi no responde, cancela con «Expirado por falta de pago» sin reembolso). El autor en el historial es «Sistema» (`userId` nulo). Nunca lanza: un error se registra en el log.
- La lógica de cancelación está en `src/lib/order-cancel.ts` y no en el archivo de acciones (`"use server"`), porque todo lo que exporta un archivo `"use server"` queda expuesto como endpoint y esta ruta no valida sesión.

### Pago fuera de línea y carrito
`markPaidOffline` vacía del carrito del cliente las líneas pagadas del pedido (mismo producto, material, calibre y cantidad) dentro de la misma transacción, con `clearPaidCartLines` (`src/lib/cart-clear.ts`), la misma función que usa el webhook al aprobar un pago. Lo que el cliente agregó después se conserva.

### Pruebas
- `scripts/tests/pedidos-estados.ts` (tsx, puro): todas las transiciones válidas e inválidas, cancelaciones y `nextStatuses`.
- `scripts/tests/pedidos.mjs` (playwright): avance de estados con historial, autor y fechas; transición inválida forzada; nota interna oculta y mensaje visible; aislamiento entre clientes; cancelación con y sin pago; evento `APPROVED` sobre pedido cancelado; avisos y fallo simulado de correo.
- `scripts/tests/pedidos-cotizacion.mjs` (playwright): reglas de conversión, precios inválidos, una sola conversión (también en paralelo), que el cliente no vea guías, `payOrder`, webhook y pago fuera de línea.
- `scripts/tests/pedidos-reconciliacion.mjs` (playwright, API de Wompi simulada en el puerto 4599): reconciliación idempotente, `DECLINED`, pendiente, Wompi caído, expiración y permisos.
- `scripts/tests/pedidos-roles-expiracion.mjs` (playwright): COMERCIAL no ve ni puede registrar un pago fuera de línea ni cancelar un pedido pagado (se repite en el servidor la petición capturada del administrador), sí cancela uno sin pagar; el pago fuera de línea vacía solo las líneas pagadas del carrito; la expiración automática respeta los 7 días, el lote de 20 y una ejecución por hora.
- `no-guias.mjs` y `axe-cuenta.mjs` cubren el detalle del pedido, el pedido de cotización y la tarjeta de conversión.
- Cómo correrlas: servidor en `:3000` (Wompi real) y `:3001` con `WOMPI_TEST_API_BASE=http://127.0.0.1:4599/v1`; `pagos`, `pedidos-cotizacion`, `pedidos-reconciliacion`, `pedidos` y `pedidos-roles-expiracion` usan `BASE=http://localhost:3001` y `SERVER_LOG` del segundo servidor; `pedidos.mjs` levanta además uno propio en `:3002` con una `RESEND_API_KEY` falsa. La secuencia completa está en el script de QA `all.sh` (fuera del repositorio) que arranca con `npm run db:reset`.

### Decisiones pendientes del dueño
- **Expiración automática:** resuelta (oportunista, cada hora, 7 días por defecto, `ORDER_EXPIRY_DAYS`). Si se quiere que corra sin que nadie abra el panel, habría que agregar un cron externo.
- **Reembolsos automáticos:** hoy se marcan como «Requiere reembolso manual» y se devuelven en el panel de Wompi.
- **Facturación electrónica e IVA desglosado:** siguen sin integrarse.
- **WhatsApp automático:** solo se avisa por correo; el WhatsApp no se envía desde el sistema.
- **Datos de contacto reales:** teléfono, correo, dirección y WhatsApp siguen pendientes del dueño.
- **Retrocesos de estado:** hoy no se permiten (se corrige con una nota). Falta decidir si el administrador puede devolver un pedido.
- **Cancelar pedidos despachados:** `DESPACHADO` y `ENTREGADO` no se cancelan. Falta definir el proceso de devoluciones.
- **Envío 0 en cotizaciones:** se muestra «Sin costo». Falta confirmar que ese es el criterio comercial.
- **Aviso al cliente en `LISTO`:** hoy solo con mensaje visible; falta decidir si siempre se envía correo.
