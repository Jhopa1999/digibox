# Auditoría UX/UI de DIGIBOX

Revisión crítica del sitio público y del panel, en escritorio (1440 px) y móvil (390 px, con pruebas de 320 a 1440). Capturas: [antes](ux-capturas/antes) y [después](ux-capturas/despues) (`escritorio/` y `movil/`, más `inicio-vacio.png`). Se generan con `scripts/capturas.mjs <carpeta> [--vacio] [--viewport=escritorio|movil]`; después de `--vacio` hay que correr `npm run db:reset`.

Severidad: crítica (impide comprar o administrar), alta (causa abandono o errores), media (fricción), baja (pulido). Estado: **aplicada** o **pendiente**.

## Alcance y límites

- Datos de contacto: solo el celular/WhatsApp **310 813 4881** es real. El correo `ventas@digibox.co`, la dirección y el horario de `src/lib/site.ts` son **inventados** (decisión del usuario) y están como valores por defecto. El dueño debe reemplazarlos con `SITE_EMAIL`, `SITE_ADDRESS`, `SITE_HOURS`.
- No hay testimonios, casos, clientes ni métricas reales. Las secciones nuevas están vacías y ocultas hasta que el dueño cargue contenido real.
- Las pruebas corren sobre SQLite. PostgreSQL solo se validó con `prisma migrate diff` (ver más abajo), no con pruebas funcionales.

## Hallazgos del sitio público

| ID | Pantalla | Severidad | Impacto | Estado | Solución |
|---|---|---|---|---|---|
| P-01 | Inicio, móvil y escritorio | Alta | Sin productos ni fotos (producción recién creada) el hero mostraba recuadros vacíos y "0 referencias". | Aplicada | Ilustraciones de marca en lugar de recuadros, conteo 0 oculto, categorías ocultas si no hay. Prueba `ux-global.mjs`. |
| P-02 | Inicio, móvil | Media | Categorías y destacados en una columna, página muy larga. | Aplicada | Dos columnas en móvil. |
| P-03 | Inicio | Media | CTA final sin jerarquía. | Aplicada | Cotizar primario, WhatsApp secundario (solo si hay número). |
| P-04 | Inicio | Media | Faltan casos, testimonios y "compra por uso" (idea del competidor cajasyempaquesdecolombia.com). | Aplicada | Modelo `Testimonial` y `Category.useCase`, administrables, ocultos si están vacíos. **Nada sembrado ni inventado.** |
| P-05 | Todas, móvil | Alta | Botón flotante de WhatsApp y barra fija de la ficha se solapaban y quedaban fuera de landmark (axe: `region`). | Aplicada | Una sola barra de acción (`QuickBar`) dentro de `<aside>`, con safe-area. |
| P-06 | Catálogo, móvil | Alta | Filtros ocupaban la pantalla antes de ver productos. | Aplicada | Panel desplegable, chips de filtros activos con quitar, "Quitar todos", conteo y estado vacío con acciones. |
| P-07 | Catálogo | Media | Encabezado h3 tras h1 (axe `heading-order`). | Aplicada | `ProductCard` acepta `as="h2"`; el catálogo lo usa. Inicio y fichas siguen con h3 bajo un h2. Prueba en `ux-global.mjs` y axe sobre las páginas públicas. |
| P-08 | Catálogo | Baja | Un slug de categoría inactiva podía saltarse el filtro `active`. | Aplicada | `searchProducts` combina el filtro con `category.active`. |
| P-09 | Ficha de producto | Media | Tabla de precios larga con varios calibres, tarjetas de material con imagen vacía, relacionados sin foto. | Aplicada | Tablas plegables (la primera abierta), ilustración de marca, relacionados en 2 columnas. |
| P-10 | Ficha de producto | Baja | Etiqueta "Visibilidad" poco clara para el cliente. | Pendiente | Revisar el texto con el dueño. |
| P-11 | Materiales | Media | Tarjetas sin foto dejaban huecos. | Aplicada | Ilustración de marca. |
| P-12 | Cómo trabajamos | Baja | Textos revisados por lectura, sin cambios. Sigue siendo página estática. | Pendiente | Revisar contenido con el dueño. |
| P-13 | Contacto | Media | Con variables vacías no mostraba nada útil. | Aplicada | Siempre ofrece el formulario; las líneas vacías no se muestran. |
| P-14 | Cotizar | Media | Formulario largo en móvil. Revisado solo por lectura. | Pendiente | Dividir en pasos si las métricas de abandono lo justifican. |
| P-15 | Registro e ingreso | Baja | Sin hallazgos nuevos; axe y 320 px sin problemas. | Aplicada | Sin cambios. |
| P-16 | Cuenta | Baja | Sin hallazgos nuevos. | Aplicada | Sin cambios. |
| P-17 | Carrito, checkout, resultado de pago, pedidos | Media | Estados vacíos pobres (carrito, checkout, pedidos). | Aplicada | Estados vacíos con acción. El flujo de pago no se tocó. |
| P-18 | Pie de página, móvil | Media | Enlaces de "Explorar" repetían el menú y alargaban la página. | Aplicada (parcial) | "Explorar" se oculta en móvil y se reducen márgenes. Contacto y marca se mantienen. |
| P-19 | Pie de página, escritorio | Baja | El enlace "Acceso interno" es visible a todo público. | Pendiente | Decisión del dueño. |
| P-20 | Catálogo y ficha | Media | No hay muestrario de marcas con tipo de caja y medida (otra idea del competidor). | Pendiente | Requiere datos reales de clientes y autorización para mostrar marcas. No se inventó nada. |
| P-21 | Inicio y catálogo | Baja | Siguen `force-dynamic`: más lentas que una página estática. | Pendiente a propósito | Los precios dependen de la sesión (`getPricesForViewer`). `revalidate` compartiría HTML entre visitante y cliente aprobado. Alternativa futura: página estática y precios cargados por separado en el cliente. |

## Hallazgos del panel

| ID | Pantalla | Severidad | Impacto | Estado | Solución |
|---|---|---|---|---|---|
| A-01 | Productos, materiales | Alta | Especificaciones, colores, calibres y escalas se escribían como texto libre con formato `a: b` (y listas separadas por comas). Un error de formato rompía el dato. | Aplicada | `TagField`, `PairsEditor` y `TiersTable` serializan al mismo formato, sin migrar datos. El servidor valida igual. |
| A-02 | Precios | Alta | Escalas de cantidad en texto libre. | Aplicada | Tabla cantidad/precio con formato COP, duplicados y tramos incompletos bloqueados en cliente y servidor. |
| A-03 | Imágenes | Alta | Subida de una en una, sin arrastrar y soltar ni vista previa. | Aplicada | `ImageDropzone` (arrastrar, selección múltiple, vista previa, quitar antes de subir). |
| A-04 | Imágenes | Media | No se pueden reordenar arrastrando. | Pendiente | Hoy hay botones subir/bajar de 44 px. Arrastrar requiere una librería o manejo de teclado accesible propio. |
| A-05 | Imágenes | Baja | La barra de progreso es indeterminada, no por archivo. | Pendiente | Subir con `XMLHttpRequest` o `fetch` por archivo. |
| A-06 | Categorías e inicio | Media | No usan `ImageManager`; solo una imagen por slot. | Pendiente | Reutilizar el componente. |
| A-07 | Panel, varias | Alta | Producto, material, guía y categoría se borraban sin confirmar. | Aplicada | `ConfirmButton` en todos los borrados. |
| A-08 | Formularios | Media | Se podía salir con cambios sin guardar y no había confirmación de guardado. | Aplicada | Aviso `beforeunload`, confirmación con check, barra de guardado fija. |
| A-09 | Resumen | Media | No indicaba qué atender. | Aplicada | "Pendiente por hacer" (cotizaciones nuevas, clientes por aprobar, pedidos por atender) o "Todo al día". |
| A-10 | Panel | Media | Errores en `?error=` en la URL (se quedaban al recargar y al compartir el enlace). | Aplicada | Cookie flash de un solo uso, URL limpia (`src/lib/flash.ts`). |
| A-11 | Casos | Media | No había dónde cargar testimonios. | Aplicada | `/admin/casos` (activar, ocultar, ordenar). |
| A-12 | Categorías | Media | No había usos por categoría. | Aplicada | Campo `useCase` editable. |
| A-13 | Panel, móvil | Media | Menú como barra horizontal con scroll, sin cajón. | Pendiente | Cajón con botón de menú. El desplazamiento horizontal funciona, pero esconde opciones. |
| A-14 | Panel, móvil | Alta | Desborde horizontal a 320 px en `/admin/categorias` por el campo de archivo. | Aplicada | `grid-cols-1` en formularios y `w-full max-w-full` en los campos de archivo. Lo encontró la prueba nueva `ux-global.mjs`. |
| A-15 | Editores | Media | Requieren JavaScript. Sin JS no se pueden editar listas. | Pendiente | Aceptable para un panel interno. Queda documentado. |
| A-16 | Guías y cotizaciones/[id] | Baja | Son las únicas con `<table>`. | Pendiente | Convertir a tarjetas en móvil si estorba. |
| A-17 | Clientes, pedidos, ajustes, cuenta, inicio | Baja | Sin hallazgos nuevos más allá de A-06 y A-10. | Aplicada | Sin cambios. |

## Accesibilidad

- axe (WCAG 2 A/AA, 2.1 A/AA, buenas prácticas) sobre inicio, catálogo, materiales, cómo trabajamos, contacto, cotizar, registro, ingreso, cuenta, carrito, checkout, pedidos, pago, y panel (clientes, productos, ficha, nuevo producto, material): sin violaciones. `scripts/tests/axe-cuenta.mjs` ahora incluye las páginas públicas.
- Objetivos táctiles mínimos de 44 px en botones, enlaces del pie y acciones del panel.
- Pendiente: prueba manual con lector de pantalla (no se hizo) y revisión de contraste de los textos sobre fotos reales.

## Rendimiento

- Imágenes en WebP con `srcset` y marcador borroso (`Photo`). Pesos de las capturas reducidos a paleta PNG (3 MB por conjunto).
- Inicio y catálogo son dinámicas (P-21). No se midió Lighthouse ni Web Vitals; **pendiente**.

## Deuda técnica

- Listas guardadas como JSON en texto (colores, calibres, etiquetas, especificaciones). Compatible con SQLite y PostgreSQL, pero sin consultas sobre ellas. Migrar a `jsonb` si se necesitan.
- Límite de intentos de ingreso en memoria: con varias instancias hay que usar Redis.
- Los editores nuevos envían el valor por un `textarea` oculto, para mantener el formato y no tocar las acciones del servidor.

## Seguridad y negocio

- **Contraseña del panel expuesta en el chat.** El dueño debe cambiarla ya, desde `/admin/cuenta` o con `ADMIN_PASSWORD` en el entorno. Las claves demo del README son solo para desarrollo.
- **Correos reales.** Sin `RESEND_API_KEY` no salen correos; el aviso de cotización solo queda en consola y la cotización igual aparece en el panel. Falta definir `RESEND_API_KEY` y `QUOTE_NOTIFY_EMAIL` en producción.
- **Caída en producción por `@unique` nuevo** (`Order.quoteId`, corregido en 89b4c87): `prisma db push` sin `--accept-data-loss` se detiene ante un `CREATE UNIQUE INDEX`. Por eso los cambios de esquema son solo aditivos. Ver [ARQUITECTURA.md](ARQUITECTURA.md).
- **Pruebas en PostgreSQL limitadas.** Todas las pruebas funcionales usan SQLite. Falta correr la suite contra PostgreSQL antes del próximo despliegue de esquema.
- **Datos inventados.** Correo, dirección y horario por defecto no son del negocio. Un cliente que escriba a `ventas@digibox.co` puede no llegar a nadie. Es el riesgo más serio de negocio que dejó este trabajo.

## Pruebas que faltan

- Suite contra PostgreSQL.
- Teclado y lector de pantalla en los editores nuevos (hay prueba funcional, no de accesibilidad manual).
- Reordenar imágenes (hoy con botones; se prueba, pero no con arrastre).
- Flujos reales de correo con `RESEND_API_KEY`.
- Carga y rendimiento (Lighthouse).

Pruebas agregadas en esta iteración (registradas en `/projects/sandbox/.qa/all.sh`): `ux-flash-uso.mjs`, `panel-editores.mjs`, `ux-global.mjs`.

## Decisiones para el dueño

1. Cambiar la contraseña del panel.
2. Reemplazar correo, dirección y horario inventados con datos reales (variables de entorno).
3. Cargar casos y testimonios reales, con autorización de los clientes, en `/admin/casos`.
4. Definir los usos por categoría (`/admin/categorias`).
5. Decidir si se publica un muestrario de marcas con tipo de caja y medida (requiere permiso de cada marca).
6. Configurar `RESEND_API_KEY`.
7. Decidir si el enlace "Acceso interno" sigue en el pie.

## Pendientes priorizados

1. (Alta) Rotar contraseña; datos de contacto reales; `RESEND_API_KEY`.
2. (Alta) Probar el esquema en PostgreSQL antes de desplegar.
3. (Media) Cajón de menú móvil del panel (A-13).
4. (Media) Reordenar imágenes arrastrando y `ImageManager` en categorías e inicio (A-04, A-06).
5. (Media) Cotizar en pasos en móvil (P-14); muestrario de marcas (P-20).
6. (Baja) Progreso real de subida, tablas de guías en móvil, textos de "Visibilidad" y "Cómo trabajamos".

## Verificación

- `npm run build`: OK.
- `bash /projects/sandbox/.qa/all.sh`: 20 pruebas (incluye `ux-global.mjs`).
- Sin desborde horizontal a 320, 390, 768, 1024 y 1440 px en 10 rutas públicas y 12 pantallas del panel.
- `no-guias.mjs`: sin fugas de guías ni troqueles en el sitio público.

### SQL de `prisma migrate diff` (postgresql)

Desde `git show 89b4c87:prisma/schema.prisma` hasta el esquema actual. Solo `ADD COLUMN` con valor por defecto y `CREATE TABLE`; sin `UNIQUE` ni `NOT NULL` sin valor por defecto:

```sql
-- AlterTable
ALTER TABLE "Category" ADD COLUMN     "useCase" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Testimonial" (
    "id" TEXT NOT NULL,
    "quote" TEXT NOT NULL DEFAULT '',
    "author" TEXT NOT NULL DEFAULT '',
    "company" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Testimonial_pkey" PRIMARY KEY ("id")
);
```
