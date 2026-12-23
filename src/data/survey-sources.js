// Published 3D cities beyond Japan whose makers allow reuse with credit. Each was asked from a browser on another site and answered; each is read near the hero only.
// type: "pack" is our own small files (public/city), "3dt" 3D Tiles, "i3s" an Esri scene layer. box: west, south, east, north. move: degrees north and east that bring a survey onto the map (San Francisco sat 2.1 m too far east over 139 buildings; the others are within half a metre). Small places come before the countries round them.
import packs from './local/city-packs.json' with { type: 'json' };
const W = [
  ["Kilbirnie", "Kilbirnie_3D_Buildings", [174.789, -41.323, 174.804, -41.312]],
  ["Mount Victoria", "Mount_Victoria_3D_Buildings", [174.781, -41.305, 174.792, -41.292]],
  ["Rongotai", "Rongotai_3D_Buildings", [174.799, -41.336, 174.813, -41.317]],
  ["Hataitai", "Hataitai_3D_Buildings", [174.79, -41.312, 174.806, -41.296]],
  ["Lyall Bay", "Lyall_Bay_3D_Buildings", [174.788, -41.342, 174.8, -41.322]],
  ["Oriental Bay", "Oriental_Bay_3D_Buildings", [174.784, -41.294, 174.8, -41.288]],
  ["Thorndon", "Thorndon_3D_Buildings", [174.766, -41.281, 174.783, -41.266]],
  ["Roseneath", "Roseneath_3D_Buildings", [174.796, -41.297, 174.805, -41.286]],
  ["Kelburn", "Kelburn_3D_Buildings", [174.754, -41.294, 174.773, -41.279]],
  ["Miramar", "Miramar_3D_Buildings", [174.809, -41.326, 174.829, -41.301]],
  ["Strathmore Park", "Strathmore_Park_3D_Buildings", [174.813, -41.339, 174.831, -41.324]],
  ["Southgate", "Southgate_3D_Buildings", [174.776, -41.345, 174.785, -41.33]],
  ["Seatoun", "Seatoun_3D_Buildings", [174.824, -41.329, 174.838, -41.311]],
  ["Breaker Bay", "Breaker_Bay", [174.822, -41.342, 174.835, -41.329]],
  ["Melrose", "Melrose_3D_Buildings", [174.785, -41.332, 174.793, -41.32]],
  ["Houghton Bay", "Houghton_Bay_3D_Buildings", [174.779, -41.345, 174.791, -41.33]],
  ["Karori", "Karori_3D_Buildings", [174.7, -41.31, 174.755, -41.273]],
  ["Island Bay", "Island_Bay_3D_Buildings", [174.761, -41.349, 174.782, -41.328]],
  ["Brooklyn", "Brooklyn", [174.722, -41.332, 174.77, -41.297]],
  ["Newtown", "Newtown_3D_Buildings", [174.773, -41.324, 174.791, -41.302]],
  ["Makara", "Makara_3D_Buildings", [174.697, -41.289, 174.717, -41.264]],
  ["Aro Valley", "Aro_Valley", [174.754, -41.299, 174.771, -41.289]],
  ["Wadestown", "Wadestown_3D_Buildings", [174.764, -41.268, 174.787, -41.258]],
  ["Karaka Bays", "Karaka_Bays_3D_Buildings", [174.828, -41.312, 174.833, -41.296]],
  ["Woodridge", "Woodridge_3D_Buildings", [174.828, -41.221, 174.842, -41.212]],
  ["Grenada Village", "Grenada_Village_3D_Buildings", [174.816, -41.212, 174.836, -41.195]],
  ["Khandallah", "Khandallah_3D_Buildings", [174.776, -41.258, 174.809, -41.238]],
  ["Newlands", "Newlands_3D_Buildings", [174.807, -41.238, 174.84, -41.219]],
  ["Wilton", "Wilton_3D_Buildings", [174.754, -41.275, 174.769, -41.263]],
  ["Northland", "Northland_3D_Buildings", [174.754, -41.287, 174.767, -41.272]],
  ["Berhampore", "Berhampore", [174.77, -41.33, 174.786, -41.315]],
  ["Johnsonville", "Johnsonville_3D_Buildings", [174.789, -41.237, 174.814, -41.213]],
  ["Vogeltown", "Vogeltown_3D_Buildings", [174.766, -41.316, 174.772, -41.31]],
  ["Paparangi", "Paparangi_3D_Buildings", [174.81, -41.222, 174.825, -41.21]],
  ["Owhiro Bay", "Owhiro_Bay_3D_Buildings", [174.737, -41.349, 174.766, -41.323]],
  ["Ngaio", "Ngaio_3D_Buildings", [174.762, -41.258, 174.783, -41.24]],
  ["Kingston", "Kingston_3D_Buildings", [174.76, -41.329, 174.769, -41.32]],
  ["Takapu Valley", "Takapu_Valley_3D_Buildings", [174.832, -41.187, 174.858, -41.165]],
  ["Churton Park", "Churton_Park", [174.796, -41.217, 174.815, -41.188]],
  ["Grenada North", "Grenada_North_3D_Buildings", [174.832, -41.19, 174.844, -41.18]],
  ["Mornington", "Mornington_3D_Buildings", [174.762, -41.322, 174.769, -41.316]],
  ["Kaiwharawhara", "Kaiwharawhara_3D_Buildings", [174.783, -41.263, 174.8, -41.253]],
  ["Broadmeadows", "Broadmeadows", [174.79, -41.24, 174.798, -41.228]],
  ["Crofton Downs", "Crofton_Downs", [174.754, -41.263, 174.769, -41.251]],
  ["Highbury", "Highbury_3D_Buildings", [174.753, -41.297, 174.76, -41.291]]
];
export const SURVEYS = [
  { id: 'nyc', name: 'New York City', type: 'pack', by: 'NYC Office of Technology and Innovation, 3-D Building Model', lic: 'NYC Open Data' },
  { id: 'miami', name: 'Miami-Dade County', type: 'pack', by: 'Miami-Dade County GIS, BuildingModel3D (2015)', lic: 'provided as is, not a survey' },
  { id: 'wien', name: 'Vienna', type: 'pack', by: 'Stadt Wien, data.wien.gv.at', lic: 'CC BY 4.0' },
  { id: 'riga', name: 'Riga', type: 'pack', by: 'Rīgas valstspilsētas pašvaldība', lic: 'CC BY 4.0' },
  {"id": "washington-dc", "name": "Washington DC", "type": "i3s", "url": "https://services.arcgis.com/neT9SoYxizqTHZPH/arcgis/rest/services/3D_Buildings_2024_Maximum_Height_Web_Scene_WSL1/SceneServer/layers/0", "box": [-77.115, 38.803, -76.91, 38.996], "by": "DC Office of the Chief Technology Officer", "lic": "CC BY 4.0"},
  {"id": "connecticut", "name": "Connecticut", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/3FL1kr7L4LvwA2Kb/arcgis/rest/services/CT_3D_Buildings/SceneServer/layers/0", "box": [-73.734, 40.974, -71.779, 42.06], "by": "State of Connecticut GIS Office", "lic": "CC0"},
  {"id": "toronto", "name": "Toronto", "type": "i3s", "url": "https://services.arcgis.com/As5CFN3ThbQpy8Ph/arcgis/rest/services/Multipatch_South/SceneServer/layers/0", "box": [-79.46, 43.612, -79.28, 43.711], "by": "City of Toronto, 3D Massing", "lic": "Open Government Licence Toronto", "split": 1},
  {"id": "boulder-colorado", "name": "Boulder, Colorado", "type": "i3s", "url": "https://services.arcgis.com/ePKBjXrBZ2vEEgWd/arcgis/rest/services/Buildings3D/SceneServer/layers/0", "box": [-105.35, 39.868, -105.136, 40.127], "by": "City of Boulder", "lic": "CC0"},
  {"id": "christchurch", "name": "Christchurch", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/XTtANUDT8Va4DLwI/arcgis/rest/services/Christchurch_3D_Buildings_2018_WGS84/SceneServer/layers/0", "box": [172.613, -43.54, 172.651, -43.521], "by": "Christchurch City Council", "lic": "CC BY 4.0"},
  {"id": "waimakariri", "name": "Waimakariri", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/9XkyXrI4Gfu05Eoe/arcgis/rest/services/Buildings_LOD1/SceneServer/layers/0", "box": [171.953, -43.454, 172.727, -43.04], "by": "Waimakariri District Council", "lic": "CC BY 4.0"},
  {"id": "brisbane", "name": "Brisbane", "type": "i3s", "url": "https://services1.arcgis.com/HrMiNYsSqqPpLTDE/arcgis/rest/services/Brisbane_buildings/SceneServer/layers/0", "box": [153.011, -27.479, 153.055, -27.434], "by": "Brisbane City Council data", "lic": "CC BY 4.0"},
  {"id": "tallinn", "name": "Tallinn", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/ZYGCYltwz5ExeoGm/arcgis/rest/services/hooned_lod2_tallinn_slpk/SceneServer/layers/0", "box": [24.553, 59.351, 24.923, 59.587], "by": "Estonian Land and Spatial Development Board", "lic": "open data, credit required"},
  {"id": "townsville", "name": "Townsville", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/3VCE6mezZtwKJeIR/arcgis/rest/services/Townsville_Background_Buildings3D/SceneServer/layers/0", "box": [146.791, -19.273, 146.838, -19.239], "by": "Townsville City Council data", "lic": "CC BY 4.0"},
  {"id": "mairena-del-aljarafe", "name": "Mairena del Aljarafe", "type": "i3s", "url": "https://services-eu1.arcgis.com/TjY3V5jjtfjlZpUw/arcgis/rest/services/CATASTRO_3D2_WSL1/SceneServer/layers/0", "box": [-6.101, 37.308, -6.029, 37.38], "by": "Dirección General del Catastro", "lic": "CC BY 4.0"},
  {"id": "san-francisco", "name": "San Francisco", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/QCty4ZXRXx9qyVVL/arcgis/rest/services/San_Francisco_3D_color_roofs_2023_Lidar/SceneServer/layers/0", "box": [-122.515, 37.704, -122.357, 37.832], "by": "City and County of San Francisco, USGS lidar", "lic": "PDDL", "geo": 1, "move": [0, -2.43e-5]},
  {"id": "helsinki-city", "name": "Helsinki", "type": "3dt", "url": "https://kartta.hel.fi/3d/datasource-data/16fc3fd5-df6d-4f48-bfd5-9aeee430a02f/tileset.json", "box": [24.82, 60.1, 25.26, 60.3], "by": "City of Helsinki", "lic": "CC BY 4.0"},
  {"id": "prague", "name": "Prague", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/SBTXIEUGWbqzUecw/arcgis/rest/services/budovy3D_2020_2/SceneServer/layers/0", "box": [14.23, 49.943, 14.701, 50.178], "by": "IPR Praha", "lic": "CC BY 4.0"},
  {"id": "estonia", "name": "Estonia", "type": "i3s", "url": "https://tiles.arcgis.com/tiles/ZYGCYltwz5ExeoGm/arcgis/rest/services/Hooned_LOD2/SceneServer/layers/0", "box": [21.75, 57.5, 28.25, 59.84], "by": "Republic of Estonia Land and Spatial Development Board", "lic": "open data, credit required"},
  {"id": "germany", "name": "Germany", "type": "3dt", "url": "https://sgx.geodatenzentrum.de/gdz_basemapde_3d_gebaeude/lod2_4326_null.json", "box": [5.8, 47.2, 15.1, 55.1], "by": "basemap.de / GeoBasis-DE / BKG and the state surveys", "lic": "CC BY 4.0"},
  {"id": "netherlands", "name": "Netherlands", "type": "3dt", "url": "https://3dbag.fsn1.your-objectstorage.com/v20250903/cesium3dtiles/lod22/tileset.json", "box": [3.3, 50.7, 7.3, 53.6], "by": "3DBAG by tudelft3d and 3DGI", "lic": "CC BY 4.0"},
  {"id": "switzerland-and-liechtenstein", "name": "Switzerland and Liechtenstein", "type": "3dt", "url": "https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/tileset.json", "box": [5.9, 45.8, 10.6, 47.9], "by": "Federal Office of Topography swisstopo", "lic": "swisstopo open government data"},
  ...W.map(([n, s, box]) => ({ id: 'wellington-' + n.toLowerCase().replace(/ /g, '-'), name: 'Wellington', type: 'i3s', url: `https://tiles.arcgis.com/tiles/CPYspmTk3abe6d7i/arcgis/rest/services/${s}/SceneServer/layers/0`, box, by: 'Wellington City Council and AAM', lic: 'CC BY 4.0' })),
];
const bits = new Map();
/** Which cells a pack has: (row, col) -> true. */
export function hasCell(id, i, j) { const p = packs[id]; if (!p) return false; let b = bits.get(id); if (!b) bits.set(id, (b = Uint8Array.from(atob(p[4]), (c) => c.charCodeAt(0)))); const r = i - p[0], c = j - p[1], k = r * p[3] + c; return r >= 0 && c >= 0 && r < p[2] && c < p[3] && (b[k >> 3] >> (k & 7) & 1) === 1; }
for (const s of SURVEYS) if (s.type === 'pack' && packs[s.id]) { const [i, j, h, w] = packs[s.id]; s.box = [j / 80, i / 100, (j + w) / 80, (i + h) / 100]; }
/** The published surveys that reach within m metres of a place, at most two. */
export function surveysAt(lat, lon, m, list = SURVEYS) { const a = m / 111320, b = a / Math.cos((lat * Math.PI) / 180); return list.filter((s) => s.box && lon > s.box[0] - b && lon < s.box[2] + b && lat > s.box[1] - a && lat < s.box[3] + a).slice(0, 2); }
/** One credit line for each maker. */
export const surveyCredits = () => [...new Map(SURVEYS.map((s) => [s.by, `${s.name}: ${s.by} (${s.lic})`])).values()];
