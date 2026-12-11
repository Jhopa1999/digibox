# Visor 3D de cajas

Botón "Ver en 3D" en la ficha pública de producto. Abre un diálogo con un modelo paramétrico de la caja generado a partir del tipo y las medidas del producto. Es una ilustración aproximada del armado, no el plano del troquel ni una muestra física.

## Tipos logrados

| Tipo (`box3dType`) | Descripción |
| --- | --- |
| `tuck` | Caja plegadiza con tapa abisagrada y lengüeta |
| `mailer` | Caja de envío con tapa, lengüeta y solapas laterales |
| `lid-base` | Tapa y base separadas; la tapa baja sobre la base al armar |
| `briefcase` | Caja maletín con asa semicircular sobre la tapa |

Funciones: giro con ratón y gestos táctiles, zoom, selector de material (textura de imagen del material o procedural), control de armado de 0 a 100 % y animación opcional desde lámina plana. Con `prefers-reduced-motion` no hay animación (queda el control). Sin WebGL se muestra un aviso. El visor no muestra precios, códigos ni datos de guías.

Capturas en `docs/cajas-3d/` (`escritorio-*` y `movil-*`; `-plano` y `-parcial` muestran el armado a 0 % y 55 %). Se regeneran con `SHOTS=1 node scripts/tests/cajas-3d.mjs`.

## Pendientes

- En el armado parcial del maletín el asa crece con el avance (escala) y queda oculta casi hasta el final; es una simplificación.
- La animación de `lid-base` solo traslada la tapa; no pliega la caja completa.
- El canvas usa `touch-action: none` (OrbitControls lo exige para rotar con un dedo). El scroll de la página sigue funcionando tocando fuera del canvas (el diálogo tiene scroll propio); la prueba lo verifica en móvil.
- three emite la advertencia `THREE.Clock deprecated` por react-three-fiber; la prueba la ignora.
- Solo hay cuatro tipos. Cajas con formas más complejas requieren nuevos generadores en `src/components/box3d/geometry.tsx`.

## Versión 2 (fuera de alcance)

Logo y arte del cliente sobre el modelo (carga de archivo, mapeo sobre caras, vista previa y validación). No está implementado.

## Cómo cargar medidas y tipo en productos reales

1. Panel de administración, Productos, abrir el producto.
2. En el bloque de caja 3D elegir "Tipo de caja" (plegadiza, envío, tapa y base, maletín).
3. Completar Largo, Ancho y Alto en milímetros (entre 10 y 1500). Con tipo elegido las tres medidas son obligatorias.
4. Opcional: el botón de sugerencia lee el campo "Medidas" (por ejemplo "20 x 15 x 8 cm") y propone valores; no los escribe solo.
5. Guardar. El botón "Ver en 3D" aparece solo si hay tipo y las tres medidas. Dejar el tipo vacío lo oculta.
6. Los materiales del selector son los materiales compatibles del producto.

Cambio de esquema aditivo: columnas `box3dType` (texto, default vacío), `boxLength`, `boxWidth`, `boxHeight` (reales, nulos). Ver `docs/ARQUITECTURA.md`.

## Impacto en el bundle

- `/producto/[slug]`: 109 kB a 110 kB de First Load JS (+1 kB, la página pasa de 3 kB a 4.19 kB por el botón y el `import()` dinámico). Detalle en `bundle-antes.txt` y `bundle-despues.txt`.
- three y react-three-fiber van en un chunk aparte que solo se descarga al tocar el botón. La prueba `scripts/tests/cajas-3d.mjs` verifica que ese código no esté entre los chunks de la carga inicial.
- Las demás rutas no cambian, salvo variaciones menores de chunks compartidos que ya figuran en la tabla de rutas.
