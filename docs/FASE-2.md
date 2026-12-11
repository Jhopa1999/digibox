# Fase 2: tienda mayorista

La Fase 1 dejó listas las piezas que la tienda reutiliza: productos con mínimos estructurados, compatibilidad de materiales y cotizaciones con líneas. La Fase 2 agrega clientes con cuenta, precios por volumen, carrito, pago en línea y pedidos.

## Decisiones del dueño
- **Pasarela: Wompi.** Se trabaja en modo pruebas hasta que exista el comercio. La confirmación llega por webhook firmado y el estado del pago nunca se confía al navegador.
- **Clientes aprobados manualmente.** Cualquiera puede solicitar registro, pero un cliente solo ve precios y compra cuando el equipo lo aprueba (`PENDIENTE`, `APROBADO`, `RECHAZADO`, `SUSPENDIDO`).
- **Precios cargados después.** Los precios por volumen se cargan desde el panel, por producto y material, cuando el dueño los defina. Hasta entonces el sitio sigue funcionando con cotización.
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
Pendientes:
```prisma
model PriceTier { productId, materialId?, gauge?, fromQty, unitPrice }   // precios por volumen, IVA incluido
model Order     { id, number, customerId, status, subtotal, shipping, total, quoteId?, createdAt
                  items OrderItem[]  payments Payment[]  history OrderStatusLog[] }
model OrderItem { productId, materialId, gauge, quantity, unitPrice, customization }
model Payment   { orderId, provider, providerRef, amount, status, rawPayload, createdAt }
```

## Cómo encaja con lo existente
| Necesidad | Dato ya disponible |
|---|---|
| Validar cantidades mínimas | `Product.minOrderQty`, `packSize` y `ProductMaterial.minQtyOverride`. La regla está en `src/modules/quotes.ts` y puede moverse a un servicio común. |
| Precio por volumen | `Product.qtyTiers` define las escalas; `PriceTier` agrega el valor. |
| Convertir cotización en pedido | `QuoteRequest.customerId` ya se llena cuando el cliente cotiza con sesión. Cada `QuoteItem` pasa a un `OrderItem` cuando la cotización está `APROBADA`. |
| Selección de material en el carrito | Solo se ofrecen los materiales de `ProductMaterial` del producto. |

## Etapas
1. **Hecha.** Registro, ingreso y cuenta de clientes (`/cuenta`), aprobación en `/admin/clientes`, ajustes de envío en `/admin/ajustes`, guías ocultas al público, imágenes del inicio en `/admin/inicio` y cambio de contraseña del panel.
2. Listas de precios por volumen en el panel, visibles solo para clientes aprobados.
3. Carrito con validación de mínimos y de múltiplos.
4. Checkout con Wompi (modo pruebas), webhook firmado en `/api/pagos/wompi` y registro en `Payment`.
5. Pedidos: estados de fabricación (`CONFIRMADO`, `EN_PRODUCCION`, `LISTO`, `DESPACHADO`, `ENTREGADO`), historial, notificaciones por correo y WhatsApp, y conversión de una cotización aprobada a pedido desde el panel.
