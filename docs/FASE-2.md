# Preparación para la Fase 2: tienda mayorista

La Fase 1 deja listas las piezas que la tienda reutiliza: productos con mínimos estructurados, compatibilidad de materiales, guías con costo y estado, y cotizaciones con líneas.

## Nuevas entidades (sin reestructurar las actuales)
```prisma
model Customer { id, companyName, nit, email, passwordHash, phone, priceListId?, terms, createdAt
                 addresses Address[]  billing BillingProfile?  orders Order[]  quotes QuoteRequest[] }
model Address  { id, customerId, label, city, department, line1, phone, isDefault }
model PriceList / PriceTier { productId, materialId?, gauge?, fromQty, unitPrice }   // precios por volumen
model Order    { id, number, customerId, status, subtotal, dieTotal, shipping, tax, total, quoteId?, createdAt
                 items OrderItem[]  payments Payment[]  history OrderStatusLog[] }
model OrderItem{ productId, materialId, gauge, quantity, unitPrice, dieId?, dieCharge, customization }
model Payment  { orderId, provider, providerRef, amount, status, rawPayload, createdAt }
model CustomerDie { customerId, dieId }   // guías pagadas por el cliente y reutilizables
```

## Cómo encaja con lo existente
| Necesidad de la Fase 2 | Dato ya disponible |
|---|---|
| Validar cantidades mínimas | `Product.minOrderQty`, `packSize` y `ProductMaterial.minQtyOverride`. La regla ya está en `src/modules/quotes.ts` y puede moverse a un servicio común. |
| Precio por volumen | `Product.qtyTiers` define las escalas visibles; `PriceTier` agrega el valor. |
| Costo de guía | `Die.cost` y `Die.status`. Si la guía es `EXISTENTE` o ya está en `CustomerDie`, `dieCharge = 0`; si no, se cobra una vez. |
| Convertir cotización en pedido | `QuoteRequest.customerId` ya existe. Con `QuoteItem` se crea un `OrderItem` 1 a 1 cuando la cotización está `APROBADA`. |
| Selección de material en el carrito | Solo se ofrecen los materiales de `ProductMaterial` del producto. |

## Pagos (Colombia)
Pasarelas candidatas: Wompi, PayU o Mercado Pago, con PSE, tarjetas y Nequi. La confirmación debe llegar por webhook firmado a `/api/pagos/<proveedor>`, quedar en `Payment` y cambiar el `Order.status`. El estado nunca debe confiarse al navegador.

## Orden sugerido
1. Registro e inicio de sesión de clientes, separado de `User`, que es solo para el equipo interno.
2. Listas de precios en el panel.
3. Carrito con validación de mínimos y del costo de guía.
4. Checkout y pasarela, con webhooks.
5. Pedidos: estados de fabricación (`CONFIRMADO → EN_PRODUCCION → LISTO → DESPACHADO → ENTREGADO`), historial y notificaciones por correo y WhatsApp.
6. Conversión de cotización aprobada a pedido desde el panel.
