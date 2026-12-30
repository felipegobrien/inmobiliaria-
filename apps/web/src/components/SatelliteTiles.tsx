import { TileLayer } from "react-leaflet";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

/** Fondo de todos los mapas: satélite con nombres de calles y lugares (Esri). */
export function SatelliteTiles() {
  return (
    <>
      <TileLayer
        url={`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`}
        attribution="&copy; Esri"
      />
      <TileLayer
        url={`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`}
      />
      <TileLayer
        url={`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`}
      />
    </>
  );
}
