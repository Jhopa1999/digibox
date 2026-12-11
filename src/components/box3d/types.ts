/** Datos que la ficha pasa al visor 3D. Sin precios, códigos ni datos de guías o troqueles. */
export type Box3dMaterial = { id: string; name: string; kind: string; imageUrl: string | null };
export type Box3dData = {
  type: "tuck" | "lid-base" | "mailer" | "briefcase";
  length: number; // mm
  width: number; // mm
  height: number; // mm
  productName: string;
  materials: Box3dMaterial[];
};
