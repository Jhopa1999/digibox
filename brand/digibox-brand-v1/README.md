# DIGIBOX | Kit de identidad de marca 1.0.0
Fecha: 8 de diciembre de 2026. Propuesta de implementación basada en las referencias elegidas por el titular.

## Empezar
1. Leer `documentacion/Manual-de-marca-DIGIBOX.pdf`.
2. Abrir `web/demo-autonoma.html` (archivo único) o `web/index.html` para explorar el prototipo local. Funciona sin servidor, sin datos reales y con fuentes del sistema si Inter no está instalado. Para desarrollo: `python -m http.server 8080` desde la raíz del paquete y visitar `/web/`.
3. Usar los SVG del directorio `logos/svg/` como archivos maestros; el texto del logo está convertido a trazados. El logo horizontal incluye el descriptor exacto “Soluciones de empaque”. La variante compacta, sin descriptor, es para tamaños reducidos; no usar como sustituto general.
4. Importar `web/digibox.tokens.css` antes de `web/digibox.components.css`. `digibox.tokens.json` es la referencia de valores; `digibox.dtcg.json` contiene primitivas en formato del Design Tokens Community Group. Conservar un único origen de tokens al integrar.
5. Copiar `favicon.ico`, los iconos PNG y el manifest y `og-digibox.png` a la carpeta pública de la aplicación; ajustar rutas y start_url. El manifest no crea un PWA por sí solo. Usar logo blanco en superficies oscuras. No incluir archivos de fuentes del sistema; obtener Inter del sitio oficial https://rsms.me/inter/download/ (OFL 1.1), alojarlo localmente en WOFF2 con font-display: swap y conservar la licencia.
6. Entregar `documentacion/KIRO-IMPLEMENTACION.md` al desarrollador. Preservar las rutas, los contratos de datos y el backend existentes.

## Contenido
- `logos/svg/`: versiones horizontal, compacta, vertical y símbolo en color, grafito, jade y blanco; icono de aplicación.
- `logos/png/`: versiones transparentes y avatar.
- `logos/print/`: vectores PDF en RGB; para impresión, el proveedor debe convertir al perfil ICC acordado y aprobar una prueba. No son archivos certificados en CMYK, Pantone ni de bordado.
- `web/`: tokens CSS/JSON, componentes, demostración funcional local, favicon, iconos, tarjeta Open Graph y demostración autónoma, ilustraciones esquemáticas de categorías.
- `documentacion/`: manual PDF, fuentes, contraste y especificación de integración.

## Restricciones
No se ha modificado el sitio Railway ni validado el backend privado. Las referencias, el proceso comercial y los estados en la demo son ejemplos, no datos operativos. El arte fue redibujado en vectores a partir de la dirección visual elegida. Antes de oficializar la marca, revisar antecedentes figurativos y fonéticos ante la SIC, aprobar pruebas de impresión/bordado y validar derechos sobre las referencias. No usar ® sin registro. No anunciar atributos ambientales, certificados ni capacidades de IA no verificadas. Los valores de tamaño mínimo de logo son recomendaciones iniciales y requieren prueba física.
