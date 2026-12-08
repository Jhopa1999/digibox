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

## Datos simulados
Nombre, teléfono, WhatsApp, correo y dirección están en `src/lib/site.ts` y `.env`. Las fotos de demostración son ilustraciones generadas por `prisma/placeholders.ts`. Se reemplazan por fotos reales desde el panel.

## Estructura
```
prisma/            esquema de datos, datos de demostración
src/app/(public)   sitio público: inicio, catálogo, ficha, materiales, proceso, contacto, cotizar
src/app/admin      panel: login, resumen, cotizaciones, productos, categorías, materiales, guías
src/modules        lógica de dominio (catálogo, cotizaciones, acciones del panel)
src/lib            base de datos, autenticación, imágenes, formato, utilidades
src/components     componentes del sitio y del panel
storage/           archivos subidos (imágenes optimizadas y adjuntos de cotizaciones)
docs/              decisiones técnicas y plan de la Fase 2
```

Más detalle en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) y [docs/FASE-2.md](docs/FASE-2.md).
