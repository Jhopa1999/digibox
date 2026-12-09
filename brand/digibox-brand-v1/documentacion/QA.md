# Control de calidad del kit

- Manual: 16 páginas A4 horizontal. Renderizado con WeasyPrint, inspección visual de las 16 páginas, corrección de la página 5 y nueva renderización.
- Logo: trazados SVG, sin referencias a fuentes ni imágenes externas. PNG transparente; PDF de impresión vectorial en RGB.
- Contraste: cálculo sRGB de las combinaciones documentadas en `contraste-verificado.json`. No equivale a certificación WCAG del portal.
- Demo autónoma: Chromium, cargada como HTML local en el navegador de pruebas debido a restricciones de navegación del entorno. Se comprobó ancho de 320, 375, 768, 1024 y 1440 px, filtros, limpieza, preselección de referencia, error de cantidad, confirmación local, alternancia de tema y ausencia de errores JS. Resultados en `pruebas-demo.json`.
- Pendientes: pruebas con lector de pantalla, Firefox/Safari, integración con aplicación real, regresión de backend, validación jurídica del signo, pruebas de impresión/bordado, aprobación del titular.
