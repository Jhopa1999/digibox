# Integración de la marca DIGIBOX v1

Este documento describe cómo se aplicó el Kit de Marca DIGIBOX v1 al sitio y al panel, qué se verificó y qué queda pendiente.

## Estructura

| Ruta | Contenido |
|---|---|
| `brand/DIGIBOX_Kit_de_Marca_v1.zip` | Archivo original del kit, sin cambios. |
| `brand/digibox-brand-v1/` | Kit extraído: `logos/`, `web/`, `documentacion/`. Es la fuente única. |
| `public/brand/logos/` | SVG oficiales del logotipo (copia generada). |
| `public/brand/illustrations/` | Ilustraciones de cajas, sobres, bolsas y materiales (copia generada). |
| `public/` (raíz) | `favicon.ico`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `og-digibox.png`, `site.webmanifest`. |
| `src/styles/digibox.tokens.css` | Tokens de diseño (copia generada de `brand/.../web/digibox.tokens.css`). |
| `src/app/fonts/` | Inter variable en WOFF2 y licencia OFL 1.1. |
| `scripts/sync-brand.mjs` | Copia del kit a `public/` y `src/styles/`. |

Para actualizar la marca: reemplazar el contenido de `brand/digibox-brand-v1/` y ejecutar `npm run brand:sync`. No se editan a mano las copias en `public/brand` ni `src/styles`. El script corrige `start_url` y las rutas de íconos del manifest.

## Mapa de tokens

Los nombres de utilidades de Tailwind anteriores se conservaron y ahora apuntan a tokens de marca.

| Nombre anterior (Tailwind) | Token nuevo | Valor |
|---|---|---|
| `paper` | `--db-paper` | #F7F9F7 |
| `ink` (texto principal) | `--db-graphite` | #192332 |
| `graphite` (texto secundario) | `--db-ink-muted` (`muted`) | #52635F |
| `line` | `--db-border` | #CCD8D3 |
| `cut` (acción primaria) | `--db-jade` | #00786B |
| `cut-dark` | `--db-jade-dark` | #005E54 |
| `kraft` | `--db-kraft` | #C6A581 (solo acento) |
| nuevos | `mint`, `leaf`, `teal`, `danger`, `warning`, `success`, `info`, `ai`, `dark-*` | ver `digibox.tokens.css` |

Reglas de uso: el jade se reserva para el botón principal y los enlaces; el texto va en grafito; el verde hoja (`leaf`) es solo acento. Los estados (éxito, advertencia, error, información) usan los tokens del kit y siempre llevan texto, no solo color. El enfoque visible es un anillo de 3 px con `--db-focus`. Se respeta `prefers-reduced-motion`.

## Mapa de clases de componentes

Definidas en `src/app/globals.css` (capas `base` y `components`, para que las utilidades de Tailwind las sobrescriban).

| Clase | Uso |
|---|---|
| `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-dark`, `.btn-danger`, `.btn-sm` | Botones, mínimo 44 px de alto. Primario en jade, secundario con borde. |
| `.field`, `.label`, `.help`, `.error-text` | Campos, etiquetas visibles, ayuda y error asociados con `aria-describedby` y `aria-invalid`. |
| `.chip`, `.tag`, `.eyebrow` | Filtros, etiquetas de estado y sobretítulos. |
| `.card`, `.alert`, `.table-wrap`, `.empty-state` | Tarjetas, mensajes, tablas con desplazamiento y estados vacíos. |
| `.skip-link` | Enlace para saltar al contenido (`#main`). |
| `.cutline` | Línea punteada en kraft, motivo decorativo. |
| `.ai` (token violeta) | Solo definido. Ninguna interfaz de IA se muestra a clientes. |

## Tipografía: Inter

- Inter 4.x variable, archivo `src/app/fonts/InterVariable.woff2`, licencia SIL Open Font License 1.1 en `src/app/fonts/LICENSE.txt`.
- Se carga con `next/font/local`, `display: swap`, respaldo `system-ui`, variable `--font-inter`.
- Se eliminaron Fraunces y `next/font/google`. El sitio no hace solicitudes a Google Fonts.
- Los títulos usan Inter en pesos 750/700/650 según la escala del kit.

## Uso del logotipo

El componente `src/components/site/Logo.tsx` muestra solo los SVG oficiales:

- Horizontal con descriptor desde el ancho `sm` en adelante. Versión compacta en pantallas estrechas.
- Variantes blancas sobre fondos oscuros (pie de página).
- Texto alternativo: "DIGIBOX, Soluciones de empaque".
- No se reconstruye el logotipo con texto CSS.
- No se usa el símbolo (R). La marca aún no está confirmada como registrada.
- El símbolo solo se usa donde el kit lo permite (ícono de aplicación, favicon).

## Metadatos

`src/app/layout.tsx` define íconos (`favicon.ico`, `apple-touch-icon.png`), manifest, imagen Open Graph `/og-digibox.png` y `themeColor` #00786B.

## Datos de contacto y variables de entorno

`src/lib/site.ts` trae valores por defecto: el celular y WhatsApp 310 813 4881 son el único dato real; correo, dirección y horario son ejemplos inventados por orden del usuario y el dueño debe reemplazarlos con las variables de entorno. Cada variable es opcional y reemplaza al valor por defecto. Si una variable está vacía, esa línea no se muestra; sin `WHATSAPP_NUMBER` se ocultan todos los botones de WhatsApp. La página de contacto siempre ofrece el formulario de cotización.

| Variable | Efecto |
|---|---|
| `SITE_EMAIL` | Correo público. |
| `SITE_PHONE` | Teléfono público. |
| `SITE_ADDRESS` | Dirección pública. |
| `SITE_HOURS` | Horario comercial. |
| `QUOTE_NOTIFY_EMAIL` | Destinatario interno de avisos de cotización (con `RESEND_API_KEY`). Independiente de `SITE_EMAIL`; sin valor, el aviso solo se registra en consola y la cotización igual queda en el panel. |
| `WHATSAPP_NUMBER` | WhatsApp, formato internacional sin `+`. |
| `AI_ENABLED` | `true` activa la bandera `ai_enabled` (`src/lib/flags.ts`). Por defecto apagada. |

Se quitó `force-dynamic` del layout público. Las páginas que consultan la base de datos (inicio, catálogo, fichas, materiales, cotizar) ya son dinámicas y leen las variables al arrancar el servidor. `/contacto` se declara dinámica para leerlas en cada petición. Solo las páginas estáticas (p. ej. `/como-trabajamos`, `not-found`) toman pie, WhatsApp y JSON-LD al compilar, así que las variables deben existir en el build (Railway las expone) y cambiarlas exige redesplegar.

## Accesibilidad

Hecho y automatizado:
- Enlace "saltar al contenido", navegación móvil con botón `aria-expanded` que cierra con Escape, enfoque visible, objetivos de 44 px.
- Etiquetas visibles, mensajes de ayuda y error asociados, `aria-live` en el conteo de resultados del catálogo.
- Texto alternativo solo donde informa; imágenes con ancho y alto; carga diferida salvo la imagen principal.
- Revisión con axe-core sobre inicio, catálogo, producto, materiales, contacto, cotizar y login del panel.

Requiere revisión manual (no garantizado por las pruebas automáticas):
- Lector de pantalla (NVDA, VoiceOver, TalkBack).
- Safari y WebKit. Las pruebas se corrieron en Chromium.
- Zoom al 200 % con revisión visual.

## IA

No hay interfaz de IA para clientes. Solo existe la bandera `ai_enabled` (apagada por defecto) y el token de color violeta `.ai`.

## Resultados de QA

| Verificación | Resultado |
|---|---|
| `npm run build` | Pasa |
| `npx tsc --noEmit` | Pasa |
| `shots.mjs` (Playwright: flujos públicos, cotización, login, gestión de cotizaciones, CRUD del panel, móvil) | Pasa |
| axe-core (`axe.mjs`) | 0 violaciones serias o críticas |
| Desbordamiento horizontal a 320, 375, 768, 1024 y 1440 px | Sin desbordamiento |
| Datos de contacto de prueba en páginas construidas | Ausentes |
| `/contacto` y `/` tras arrancar con `SITE_EMAIL` distinto al del build | Muestran el valor de arranque (verificado con curl); `/como-trabajamos` (estática) no |
| axe-core tras los cambios de esta revisión | 0 serias o críticas; solo moderadas: `region` en el botón flotante de WhatsApp y `heading-order` del catálogo |
| Teclado en Chromium (`kbd.mjs`) | Pasa: skip link con Tab y Enter, menú móvil con Enter y Escape, orden de Tab en login |
| Regresión de login, cotización y CRUD (`shots.mjs`) | Pasa |
| Firefox y WebKit | **Pendiente de revisión manual.** `npx playwright install firefox webkit` descarga los navegadores, pero el host no tiene las bibliotecas del sistema y no arrancan |
| Lector de pantalla | Pendiente de revisión manual |

Hallazgo moderado pendiente: axe reporta `heading-order` en las tarjetas del catálogo (el título de tarjeta salta de nivel). No bloquea, queda como nota de mejora.

Las imágenes de productos de demostración (bolsa naranja) son cargas de la base de datos, no parte de la interfaz; se reemplazan desde el panel.

Capturas: [antes](marca-capturas/antes) y [después](marca-capturas/despues) (escritorio 1440 px; las que empiezan con `m-` son móviles de 375 px).

## Inventario de archivos modificados

Rama `feature/digibox-brand-v1`; el detalle completo se obtiene con `git diff --stat master..HEAD`.

- **Marca y activos:** `brand/` (kit y zip), `public/brand/`, `public/favicon.ico`, `public/icon-*.png`, `public/apple-touch-icon.png`, `public/og-digibox.png`, `public/site.webmanifest`, `scripts/sync-brand.mjs`, `package.json` (script `brand:sync`).
- **Tokens, tipografía y estilos:** `src/styles/digibox.tokens.css`, `src/app/fonts/`, `src/app/globals.css`, `src/app/layout.tsx`.
- **Componentes del sitio:** `src/components/site/` (Logo, Header, Footer, ProductCard, Gallery), `src/components/Photo.tsx`.
- **Páginas públicas:** `src/app/(public)/` (inicio, catálogo con `loading.tsx`, producto, materiales, cómo trabajamos, contacto, cotizar, `error.tsx`, layout), `src/app/not-found.tsx`.
- **Panel y login:** `src/app/admin/`, `src/components/admin/`.
- **Datos y utilidades:** `src/lib/site.ts`, `src/lib/flags.ts`, `src/lib/format.ts`, `src/lib/notify.ts`, `.env.example`.
- **Documentación:** `README.md`, `docs/ARQUITECTURA.md`, `docs/MARCA.md`, `docs/marca-capturas/`.

## Reversión

No hay cambios en la base de datos ni migraciones. Para revertir:
- Si aún no se fusionó: cerrar el PR o borrar la rama.
- Si ya se fusionó: `git revert -m 1 <commit de fusión>` y volver a desplegar.

## Decisiones pendientes del propietario

1. Datos de contacto reales: definir `SITE_EMAIL`, `SITE_PHONE`, `SITE_ADDRESS`, `SITE_HOURS` y `WHATSAPP_NUMBER` en producción.
2. Verificación de marca en la SIC (Superintendencia de Industria y Comercio) antes de usar el símbolo (R) o afirmar registro.
3. Pruebas de impresión de los materiales de marca.
4. Aprobación del resultado antes de pasar a producción.
5. Pruebas manuales en Safari/WebKit y con lector de pantalla.
6. Nota de orden de encabezados en las tarjetas del catálogo (`heading-order`).
7. Reemplazar las fotos de demostración por fotos reales de productos.
