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
Pendientes:
```prisma
model Order     { id, number, customerId, status, subtotal, shipping, total, quoteId?, createdAt
                  items OrderItem[]  payments Payment[]  history OrderStatusLog[] }
model OrderItem { productId, materialId, gauge, quantity, unitPrice, customization }
model Payment   { orderId, provider, providerRef, amount, status, rawPayload, createdAt }
```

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
4. Checkout con Wompi (modo pruebas), webhook firmado en `/api/pagos/wompi` y registro en `Payment`.
5. Pedidos: estados de fabricación (`CONFIRMADO`, `EN_PRODUCCION`, `LISTO`, `DESPACHADO`, `ENTREGADO`), historial, notificaciones por correo y WhatsApp, y conversión de una cotización aprobada a pedido desde el panel.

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
`Cart` (uno por cliente, `customerId` único) y `CartItem` (`productId`, `materialId`, `gauge`, `quantity`; único por `(cartId, productId, materialId, gauge)`). Se borran en cascada con el cliente. Los cambios son aditivos y compatibles con SQLite y PostgreSQL. `CartItem` no guarda precios: se recalculan siempre en el servidor con `pickUnitPrice`, de modo que un cambio de precios en el panel se refleja de inmediato. La etapa 4 creará `Order` y `OrderItem` a partir del carrito (no está construido).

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
- `/carrito`: cambio de cantidad (recalcula la escala), quitar, avisos por línea, resumen, botón de pago deshabilitado con «Pago en línea próximamente» y «Solicitar cotización con este carrito», que crea un `QuoteRequest` vinculado al cliente con las líneas del carrito y lo vacía.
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
