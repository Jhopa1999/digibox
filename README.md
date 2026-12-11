# DIGIBOX · Catálogo, cotizaciones y cuentas de clientes

Sitio web y panel administrativo para DIGIBOX, fabricante mayorista de empaques troquelados.

## Requisitos
- Node.js 20 o superior

## Puesta en marcha
```bash
npm install
cp .env.example .env        # y completar AUTH_SECRET
npm run db:reset            # crea la base y carga datos de demostración
npm run build && npm start  # http://localhost:3000
```
En desarrollo: `npm run dev`.

## Accesos de demostración
Solo para desarrollo local (`npm run db:seed` / `db:reset`). En producción el administrador se crea con `ADMIN_EMAIL` y `ADMIN_PASSWORD`; estas claves de demostración nunca deben usarse allí.

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@digibox.co | Digibox2026! |
| Comercial | ventas@digibox.co | Ventas2026! |

Clientes de demostración: `compras@aprobado.example` (aprobado) y `compras@pendiente.example` (en revisión), clave `Cliente2026!!`.

Cambiar estas contraseñas antes de publicar. Cada usuario del panel puede cambiar la suya en `/admin/cuenta`. El rol Comercial puede gestionar todo el contenido y las cotizaciones, pero no eliminar productos, categorías, materiales ni guías.

## Rutas principales
| Ruta | Para qué sirve |
|---|---|
| `/cuenta` | Clientes: registro, ingreso, perfil, direcciones, facturación y seguridad. Un cliente nuevo queda en revisión hasta que el equipo lo aprueba. |
| `/checkout` | Clientes aprobados: elegir dirección y pagar con Wompi (requiere envío fijo mayor que 0 en ajustes). |
| `/cuenta/pedidos` | Clientes: historial de pedidos, estado de fabricación y de pago. |
| `/cuenta/pedidos/[número]` | Clientes: línea de tiempo del pedido, mensajes del equipo y botón «Pagar con Wompi» si está pendiente. |
| `/admin/pedidos` | Pedidos y pagos, con filtro por estado (administrador y comercial). El administrador puede cancelar pedidos sin pago con más de N días. |
| `/admin/pedidos/[id]` | Cambiar estado de fabricación, notas y mensajes, cancelar, marcar pago fuera de línea y consultar el estado en Wompi. |
| `/api/pagos/wompi` | Webhook de eventos de Wompi (público, protegido por firma). |
| `/admin/clientes` | Aprobar, rechazar o suspender clientes (administrador y comercial). |
| `/admin/ajustes` | Valor de envío fijo (solo administrador). |
| `/admin/inicio` | Las tres fotos del encabezado del inicio. Si falta una, se usa un producto destacado. |
| `/admin/cuenta` | Cambiar la contraseña del usuario interno (enlace "Cambiar contraseña" en el panel). |

Las guías y troqueles son solo internas: el sitio público y la cuenta del cliente no las muestran.

## Pruebas
Con el servidor en marcha y la base con datos de demostración:
```bash
NODE_PATH=<ruta con playwright>/node_modules node scripts/tests/panel.mjs      # imágenes del inicio y cambio de contraseña
NODE_PATH=<ruta con playwright>/node_modules node scripts/tests/clientes.mjs   # registro, aprobación y cuenta
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/ux-flash-uso.mjs   # avisos flash y compra por uso
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/ux-global.mjs        # sin desborde 320-1440, encabezados, casos e inicio vacío
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/panel-editores.mjs   # editores estructurados y subida múltiple
node scripts/tests/no-guias.mjs                                                # el sitio público no revela guías
NODE_PATH=<ruta con playwright>/node_modules node scripts/tests/precios.mjs    # precios solo para aprobados, caché y edición en el panel
npx tsx scripts/tests/precios-calculo.ts                                       # lógica pura de precios (sin servidor)
npx tsx scripts/tests/pedidos-estados.ts                                       # máquina de estados de pedidos (sin servidor)
npx tsx scripts/tests/wompi-firma.ts                                           # firmas de Wompi con vectores públicos (sin servidor)
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/pagos.mjs           # checkout y webhook (eventos simulados)
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/wompi-sandbox.mjs   # transacciones reales en el sandbox de Wompi
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/pedidos.mjs          # estados, historial, cancelación y avisos
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/pedidos-cotizacion.mjs   # cotización a pedido, pago en línea y fuera de línea
NODE_PATH=<ruta con playwright>/node_modules node --env-file=.env scripts/tests/pedidos-reconciliacion.mjs  # reconciliación con Wompi y expiración
```
Las pruebas de pedidos usan una API de Wompi simulada (`WOMPI_TEST_API_BASE`, ver `docs/FASE-2.md`).
Para las pruebas de pagos, el servidor se inicia con las mismas variables: `node --env-file=.env node_modules/.bin/next start`.
Las pruebas que modifican datos (`panel`, `precios`) los restauran al terminar; reinicia con `npm run db:reset` antes de una corrida completa.

## Marca
El kit de marca DIGIBOX v1 está en `brand/` (fuente única: `brand/digibox-brand-v1/`). Los activos web se copian a `public/` y `src/styles/` con:
```bash
npm run brand:sync
```
Inter se sirve localmente (`src/app/fonts/`). Detalle de tokens, componentes, uso del logotipo, QA y pendientes en [docs/MARCA.md](docs/MARCA.md).

## Datos de contacto y banderas
Teléfono, correo, dirección, horario y WhatsApp son opcionales y se definen con `SITE_EMAIL`, `SITE_PHONE`, `SITE_ADDRESS`, `SITE_HOURS` y `WHATSAPP_NUMBER` (ver `.env.example`). Sin valor, no se muestran. `AI_ENABLED` (por defecto `false`) controla la bandera de IA. Las fotos de demostración son ilustraciones generadas por `prisma/placeholders.ts`. Se reemplazan por fotos reales desde el panel.

## Estructura
```
prisma/            esquema de datos, datos de demostración
src/app/(public)   sitio público: inicio, catálogo, ficha, materiales, proceso, contacto, cotizar, cuenta
src/app/admin      panel: login, resumen, cotizaciones, clientes, productos, categorías, materiales, guías, inicio, ajustes
src/modules        lógica de dominio (catálogo, cotizaciones, carrito, checkout, acciones del panel: pedidos y cotizaciones)
src/lib            base de datos, autenticación, imágenes, formato, utilidades, estados de pedido (order-status), avisos de pedido (order-mail), eventos de pago
src/components     componentes del sitio y del panel
storage/           archivos subidos (imágenes optimizadas y adjuntos de cotizaciones)
brand/             kit de marca DIGIBOX v1 (fuente de logos, tokens y activos web)
docs/              decisiones técnicas, marca y plan de la Fase 2
```

Más detalle en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) y [docs/FASE-2.md](docs/FASE-2.md).

## Despliegue en Railway

1. Crea un proyecto en Railway desde el repositorio de GitHub y agrega el plugin **PostgreSQL**.
2. Agrega un **volumen** al servicio web montado en `/data` (guarda imágenes y PDF de cotizaciones).
3. Variables de entorno del servicio:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | La de Railway Postgres (`${{Postgres.DATABASE_URL}}`) |
   | `AUTH_SECRET` | Texto aleatorio de 32 caracteres o más |
   | `SITE_URL` | URL pública, p. ej. `https://www.digibox.co` |
   | `WHATSAPP_NUMBER` | Opcional. Formato internacional sin `+`. Sin valor, se ocultan los botones de WhatsApp |
   | `SITE_EMAIL` | Opcional. Correo público (no recibe avisos) |
   | `QUOTE_NOTIFY_EMAIL` | Opcional. Destinatario interno de avisos de cotización (requiere `RESEND_API_KEY`). Sin valor, solo se registran en consola |
   | `SITE_PHONE` | Opcional. Teléfono público |
   | `SITE_ADDRESS` | Opcional. Dirección pública |
   | `SITE_HOURS` | Opcional. Horario comercial |
   | `RESEND_API_KEY` | Opcional. Envía correos de avisos (cotizaciones y estado de clientes). Sin valor, solo se registran en consola |
   | `MAIL_FROM` | Opcional. Remitente de esos correos |
   | `AI_ENABLED` | `true` activa funciones de IA (apagado por defecto, sin interfaz para clientes) |
   | `WOMPI_ENV` | `sandbox` (pruebas) o `production` |
   | `WOMPI_PUBLIC_KEY` | Llave pública de Wompi (comercios.wompi.co, Desarrolladores) |
   | `WOMPI_PRIVATE_KEY` | Llave privada de Wompi. Solo servidor |
   | `WOMPI_EVENTS_SECRET` | Secreto de eventos de Wompi. Valida la firma del webhook |
   | `WOMPI_INTEGRITY_SECRET` | Secreto de integridad de Wompi. Firma el monto del pago |
   | `STORAGE_DIR` | `/data` |
   | `ADMIN_EMAIL` | Correo del administrador inicial |
   | `ADMIN_PASSWORD` | Contraseña del administrador (mínimo 10 caracteres) |

4. **Pagos con Wompi.** En comercios.wompi.co, Desarrolladores, campo «URL de Eventos», registra `<SITE_URL>/api/pagos/wompi`. En producción: `https://digibox-production.up.railway.app/api/pagos/wompi`. Sandbox y producción tienen cada uno su propia URL de eventos, su secreto y sus llaves. Para pasar de sandbox a producción: cambia `WOMPI_ENV` a `production`, carga las cuatro llaves de producción, registra la URL de eventos en el ambiente de producción y haz un pago real de monto bajo para verificar. Con el envío fijo en 0 el pago en línea queda bloqueado (se fija en `/admin/ajustes`).

5. **Build command:** `npm run build`. **Start command:** `npm start`.

Al iniciar, `npm start` sincroniza el esquema, crea el administrador y las categorías base si la base está vacía, y levanta el sitio. Cuando `DATABASE_URL` empieza con `postgres`, el esquema usa PostgreSQL automáticamente.

### Datos de demostración (opcional)

Desde la terminal del servicio (`railway run npm run db:seed`, o la shell de Railway) ejecuta `npm run db:seed`. Se niega a correr si ya hay productos; para forzarlo usa `SEED_FORCE=1`. Con `NODE_ENV=production` el seed no crea los clientes demo (contraseña pública); para crearlos define `SEED_DEMO_CUSTOMERS=1`. No uses `npm run db:reset` en producción: borra todos los datos.
