# SPEC DE IMPLEMENTACIÓN | DIGIBOX BRAND 1.0

## Objetivo
Aplicar el sistema de marca oficial al portal público y al administrador existentes. Mantener funcionalidad y datos. No reescribir la arquitectura ni cambiar contratos de API sin aprobación.

## Reglas de ejecución
1. Inspeccionar repositorio, package.json, framework, estilos, assets y rutas. Identificar componentes comunes, layout público, administrador, cotización y autenticación. Documentar inventario antes de modificar. Crear rama `feature/digibox-brand-v1` y baseline de capturas de escritorio y móvil.
2. Copiar `logos/svg` y recursos web a la carpeta de assets públicos que use el framework. Utilizar el lockup horizontal con “Soluciones de empaque” en encabezado y footer; variante compacta o símbolo cuando no quepa sin pérdida de legibilidad. No reconstruir el wordmark con texto CSS. Usar SVG sin dependencias de fuente.
3. Integrar tokens y clases; preservar la semántica de los componentes nativos. Instalar Inter vía distribución oficial (OFL 1.1), alojar WOFF2 localmente. Usar font-display:swap y fallback system-ui. Centralizar tokens; eliminar colores duplicados naranja / fondos anteriores solo cuando sean de identidad, no de estados funcionales.
4. Reemplazar cabecera y pie, tipografía, botones, enlaces, campos, filtros, cards, tablas, badges, diálogo y mensajes. Aplicar jade a CTA principal; grafito a texto; fondo mineral y superficies blancas; hoja solo en acento. No convertir todo en verde. Usar 12 columnas desktop, 8 tablet, 4 móvil; navegación plegable accesible si no cabe. Conservar URLs y estados de sesión. Mantener acceso interno.
5. Página de inicio: propuesta de valor, dos CTA, categorías Cajas/Sobres/Bolsas/Otros, servicios y proceso de cuatro pasos; ocultar métricas no cargadas, no fabricar estadísticas. Catálogo: buscador, filtros, tarjetas consistentes, estados de carga, error y vacío. Ficha: imagen real, código, dimensiones, descripción, mínimo confirmado, materiales compatibles, opción de cotizar. Materiales: foto/texture real, especificaciones verificadas, no rellenar gramajes desconocidos. Cotización: selección producto/cantidad/material, personalización, guía existente/nueva, adjuntos; respetar validaciones actuales, costos separados, resumen y envío real solo tras validación backend. No exponer precio o disponibilidad no confirmados.
6. Administración: aplicar mismas primitivas semánticas, formularios persistentes con etiquetas visibles, tabla responsive y estados por texto, no solo color. Mantener permisos, validación, sesión, auditoría y CRUD tal como existe. No cambiar datos existentes ni despliegue automático.
7. IA futura: habilitar exclusivamente detrás de feature flag `ai_enabled` (default false si no existe servicio). Etiqueta IA en violeta reservado; aclarar que las sugerencias requieren validación humana; no simular precios, certificaciones o capacidades. Sin datos sensibles innecesarios en prompts. Si el flag está apagado, no mostrar acceso activo a clientes.
8. Accesibilidad: WCAG 2.2 AA como objetivo; contraste normal >=4.5:1, texto grande y controles >=3:1; foco visible, no oculto, navegación con teclado, etiquetas/ayuda/errores asociados, aria-live para resultados, zoom 200%, reflow 320 CSS px, objetivos >=24px según criterio 2.5.8 y diseñar 44px para comodidad, no usar color solo. Revisar modo oscuro si se habilita. Usar reduced-motion. Añadir alt descriptivo solo cuando la imagen aporta información; usar alt vacío para decoración.
9. Rendimiento y SEO: logos SVG, fotos en WebP/AVIF con fallback cuando sea necesario, width/height, srcset/sizes y lazy-loading fuera del primer viewport. No lazy-load de hero LCP. Meta title/description actuales por ruta, Open Graph, favicon. Mantener slug y redirecciones. No publicar datos de prueba: ventas@digibox.example, teléfonos ficticios y cifras cero de la web actual deben sustituirse por datos autorizados u ocultarse.

## Criterios de aceptación
- [ ] Logo exacto en todas las rutas y en el login; descriptor correcto, colores del token; sin ®.
- [ ] No se deforma el arte; alterna a compacto/símbolo cuando el descriptor sea ilegible.
- [ ] Tokens centralizados; cero colores de marca antiguos sin justificación; ningún override arbitrario.
- [ ] Inicio/catálogo/detalle/materiales/cotización/admin/login y sus estados loading/empty/error/success revisados.
- [ ] 320, 375, 768, 1024, 1440 px sin overflow horizontal salvo tabla intencional; zoom 200%.
- [ ] Pruebas de teclado, foco, contraste, lector de pantalla, nombres accesibles y validación por campo.
- [ ] Verificar en Chromium, Firefox y Safari o WebKit; usar axe-core/Playwright más revisión manual. No declarar conformidad solo por automatización.
- [ ] Cotización real probada en QA, sin alterar lógica, sin envío real desde demo. Regresión de autenticación y permisos.
- [ ] Cualquier función de IA no implementada queda oculta o marcada como demo únicamente en QA.
- [ ] Informe de cambios, screenshots antes/después, resultados de tests, rollback y aprobación de negocio antes de producción.

## Entregables del desarrollador
PR con commits claros, inventario de archivos, mapa de tokens, capturas y evidencias de pruebas. No desplegar producción hasta revisión del titular. Los archivos HTML/CSS del kit son referencia funcional de interfaz, no el backend del producto.
