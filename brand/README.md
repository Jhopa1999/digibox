# Marca DIGIBOX

Esta carpeta guarda el kit de marca oficial y es la fuente única de la identidad visual.

## Contenido

- `DIGIBOX_Kit_de_Marca_v1.zip`: archivo original del kit, sin modificar.
- `digibox-brand-v1/`: el kit extraído.
  - `logos/svg`, `logos/png`, `logos/print`: logotipos oficiales (horizontal, vertical, compacto, símbolo, app icon).
  - `web/`: tokens, componentes de referencia, favicon, íconos, manifest, imagen OG e ilustraciones.
  - `documentacion/`: manual de marca, guía de implementación (`KIRO-IMPLEMENTACION.md`), QA y contraste.
  - `README.md`: reglas de uso de la marca.

## Fuente única de tokens

`brand/digibox-brand-v1/web/digibox.tokens.css` es la única fuente de los tokens (colores, espaciado, radios, tipografía).
No se edita en otro lugar. La app usa una copia generada en `src/styles/digibox.tokens.css`.

## Sincronizar con la app

```bash
npm run brand:sync
```

El script `scripts/sync-brand.mjs` copia desde `brand/` hacia:

- `public/brand/logos/` (SVG de logotipos)
- `public/brand/illustrations/` (cajas, sobres, bolsas, materiales)
- `public/` (favicon, íconos, apple-touch-icon, manifest, imagen OG)
- `src/styles/digibox.tokens.css` (tokens)

No edites a mano los archivos copiados. Cambia el kit en `brand/` y vuelve a ejecutar el script.
