# DIGIBOX · Catálogo y cotizaciones (Fase 1)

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
| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@digibox.co | Digibox2026! |
| Comercial | ventas@digibox.co | Ventas2026! |

Cambiar estas contraseñas antes de publicar. El rol Comercial puede gestionar todo el contenido y las cotizaciones, pero no eliminar productos, categorías, materiales ni guías.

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
src/app/(public)   sitio público: inicio, catálogo, ficha, materiales, proceso, contacto, cotizar
src/app/admin      panel: login, resumen, cotizaciones, productos, categorías, materiales, guías
src/modules        lógica de dominio (catálogo, cotizaciones, acciones del panel)
src/lib            base de datos, autenticación, imágenes, formato, utilidades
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
   | `AI_ENABLED` | `true` activa funciones de IA (apagado por defecto, sin interfaz para clientes) |
   | `STORAGE_DIR` | `/data` |
   | `ADMIN_EMAIL` | Correo del administrador inicial |
   | `ADMIN_PASSWORD` | Contraseña del administrador (mínimo 10 caracteres) |

4. **Build command:** `npm run build`. **Start command:** `npm start`.

Al iniciar, `npm start` sincroniza el esquema, crea el administrador y las categorías base si la base está vacía, y levanta el sitio. Cuando `DATABASE_URL` empieza con `postgres`, el esquema usa PostgreSQL automáticamente.

### Datos de demostración (opcional)

Desde la terminal del servicio (`railway run npm run db:seed`, o la shell de Railway) ejecuta `npm run db:seed`. Se niega a correr si ya hay productos; para forzarlo usa `SEED_FORCE=1`. No uses `npm run db:reset` en producción: borra todos los datos.
