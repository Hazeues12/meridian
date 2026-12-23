// Open aerial photos published by national and regional mapping agencies: real ground and real roofs, close up.
// Every one here needs no key, lets a browser on another site read it, and allows reuse with credit (checked against each service's own terms, December 2026).
// Left out on purpose: Tasmania and the Canary Islands' own service (no commercial use or changes), Queensland (contains licensed Planet pictures),
// Hong Kong (its logo must be on the map), Taiwan (watermarked), Toronto, Cape Town, Argentina and South Australia (terms unclear or restricted).
import { ORTHO_COVER } from './ortho-cover.js';

const M = 20037508.342789244;
const wms = (base, layer, { fmt = 'jpeg', v = '1.3.0', style = '' } = {}) => (z, x, y) => {
  const s = 2 * M / 2 ** z, b = [-M + x * s, M - (y + 1) * s, -M + (x + 1) * s, M - y * s].map((n) => n.toFixed(3)).join(',');
  return `${base}${base.includes('?') ? '&' : '?'}SERVICE=WMS&VERSION=${v}&REQUEST=GetMap&LAYERS=${layer}&STYLES=${style}&FORMAT=image/${fmt}&${v === '1.3.0' ? 'CRS' : 'SRS'}=EPSG:3857&WIDTH=512&HEIGHT=512&BBOX=${b}`;
};
const W = (id, max, gain, credit, ...a) => ({ id, max, gain, credit, size: 512, url: wms(...a) }); // map servers: bigger pictures, a quarter of the requests
const T = (id, max, gain, credit, url) => ({ id, max, gain, credit, size: 256, url });
const DL = 'dl-de/by-2-0', CC = 'CC BY 4.0';

/** Smaller areas first: the first outline that holds a place is asked first. `gain` evens out brightness between countries. */
export const ORTHO = [
  W('be-br', 20, 1, 'Brussels UrbIS (CC0)', 'https://geoservices-grid.irisnet.be/geoserver/urbisgrid/ows', 'Ortho'),
  T('it-bo', 20, 1, `Comune di Bologna (${CC})`, (z, x, y) => `https://sitmappe.comune.bologna.it/tms/tileserver/Ortofoto2026/${z}/${x}/${y}.png`),
  W('se-got', 20, 1, 'Göteborgs Stad (CC0)', 'https://opengeodata.goteborg.se/services/ortofoto/wms/v1', 'orto', { style: 'raster' }),
  W('br-rio', 19, 1, `Instituto Pereira Passos, Rio de Janeiro (${CC})`, 'https://pgeo3.rio.rj.gov.br/arcgis/services/Imagens/Mosaico_2024/ImageServer/WMSServer', 'Mosaico_2024'),
  W('de-be', 20, 1, 'Geoportal Berlin (dl-de/zero-2-0)', 'https://gdi.berlin.de/services/wms/truedop_2024', 'truedop_2024'),
  W('de-hh', 19, 1, `Freie und Hansestadt Hamburg, LGV (${DL})`, 'https://geodienste.hamburg.de/wms_dop_zeitreihe_belaubt', 'dop_zeitreihe_belaubt'),
  T('lu', 20, 1, 'Administration du cadastre et de la topographie, Luxembourg (CC0)', (z, x, y) => `https://wmts.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/${z}/${x}/${y}.jpeg`),
  W('it-st', 19, 1, `Autonome Provinz Bozen (${CC})`, 'https://geoservices.buergernetz.bz.it/mapproxy/p_bz-Orthoimagery/wms', 'Aerial-2023-RGB'),
  W('de-sl', 19, 1, `LVGL Saarland (${DL})`, 'https://geoportal.saarland.de/freewms/truedop', 'sl_dop20_rgb'),
  W('de-th', 19, 1, `GDI-Th (${CC})`, 'https://www.geoproxy.geoportal-th.de/geoproxy/services/DOP', 'th_dop'),
  W('de-sn', 19, 1, `GeoSN (${DL})`, 'https://geodienste.sachsen.de/wms_geosn_dop-rgb/guest', 'sn_dop_020'),
  W('de-rp', 19, 1, `GeoBasis-DE / LVermGeoRP (${DL})`, 'https://geo4.service24.rlp.de/wms/rp_dop20.fcgi', 'rp_dop20'),
  W('de-he', 19, 1, 'Hessische Verwaltung für Bodenmanagement und Geoinformation', 'https://www.gds-srv.hessen.de/cgi-bin/lika-services/ogc-free-images.ows', 'he_dop20_rgb'),
  W('de-mv', 19, 1, `GeoBasis-DE/M-V (${CC})`, 'https://www.geodaten-mv.de/dienste/adv_dop', 'mv_dop'),
  W('de-bb', 19, 1, `GeoBasis-DE/LGB (${DL})`, 'https://isk.geobasis-bb.de/mapproxy/dop20c/service/wms', 'bebb_dop20c'),
  W('de-nw', 19, 1, 'Geobasis NRW (dl-de/zero-2-0)', 'https://www.wms.nrw.de/geobasis/wms_nw_dop', 'nw_dop_rgb'),
  W('de-bw', 19, 1.1, `LGL Baden-Württemberg (${DL})`, 'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C', 'IMAGES_DOP_20_RGB'),
  W('de-ni', 19, 1, `LGLN Niedersachsen (${CC})`, 'https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms', 'ni_dop20'),
  T('de-by', 19, 1, `Bayerische Vermessungsverwaltung (${CC})`, (z, x, y) => `https://wmtsod1.bayernwolke.de/wmts/by_dop/smerc/${z}/${x}/${y}`),
  T('be-vl', 20, 1, 'Digitaal Vlaanderen', (z, x, y) => `https://geo.api.vlaanderen.be/OMWRGBMRVL/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=omwrgbmrvl&STYLE=&FORMAT=image/png&tileMatrixSet=GoogleMapsVL&tileMatrix=${z}&tileRow=${y}&tileCol=${x}`),
  W('be-wa', 19, 1, `Service public de Wallonie (${CC})`, 'https://geoservices.wallonie.be/arcgis/services/IMAGERIE/ORTHO_LAST/MapServer/WmsServer', '0'),
  W('it-to', 19, 1.05, `Regione Toscana (${CC})`, 'https://www502.regione.toscana.it/ows_ofc/com.rt.wms.RTmap/wms?map=owsofc', 'rt_ofc.5k22.32bit'),
  T('nl', 20, 1, `Beeldmateriaal.nl / PDOK (${CC})`, (z, x, y) => `https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/${z}/${x}/${y}.jpeg`),
  T('ch', 20, 1.12, 'Federal Office of Topography swisstopo', (z, x, y) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`),
  T('at', 19, 1, `basemap.at (${CC})`, (z, x, y) => `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`),
  T('cz', 19, 1.14, `ČÚZK (${CC})`, (z, x, y) => `https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO_WM/MapServer/tile/${z}/${y}/${x}`),
  T('ee', 18, 1.08, 'Estonian Land Board (Maa-amet)', (z, x, y) => `https://tiles.maaamet.ee/tm/tms/1.0.0/foto@GMC/${z}/${x}/${2 ** z - 1 - y}.png`),
  W('pt', 19, 1, `Direção-Geral do Território (${CC})`, 'https://cartografia.dgterritorio.gov.pt/wms/ortos2018', 'Ortos2018-RGB', { style: 'default' }),
  W('uy', 19, 1.28, 'IDE Uruguay (datos abiertos)', 'https://mapas.ide.uy/geoserver-raster/ortofotos/ows', 'ORTOFOTOS_2019'),
  T('es', 19, 1.1, `PNOA, Instituto Geográfico Nacional de España (${CC})`, (z, x, y) => `https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/${z}/${x}/${2 ** z - 1 - y}.jpeg`),
  T('fr', 19, 1, 'IGN France, BD ORTHO (Licence Ouverte 2.0)', (z, x, y) => `https://data.geopf.fr/tms/1.0.0/ORTHOIMAGERY.ORTHOPHOTOS/${z}/${x}/${y}.jpeg`),
  T('pl', 19, 1, 'GUGiK, geoportal.gov.pl', (z, x, y) => `https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMTS/StandardResolution?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTOFOTOMAPA&STYLE=default&FORMAT=image/jpeg&tileMatrixSet=EPSG:3857&tileMatrix=EPSG:3857:${z}&tileRow=${y}&tileCol=${x}`),
  W('fi', 18, 1, `National Land Survey of Finland (${CC})`, 'https://tiles.kartat.kapsi.fi/ortokuva', 'ortokuva', { v: '1.1.1' }),
  T('au-nsw', 19, 0.76, 'State Government of NSW, Spatial Services (CC BY 3.0)', (z, x, y) => `https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/tile/${z}/${y}/${x}`),
  T('jp', 18, 1, 'Geospatial Information Authority of Japan (GSI)', (z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`),
  T('svalbard', 17, 1, `Norwegian Polar Institute (${CC})`, (z, x, y) => `https://geodata.npolar.no/arcgis/rest/services/Basisdata/NP_Ortofoto_Svalbard_WMTS_3857/MapServer/tile/${z}/${y}/${x}`),
];

ORTHO.find((s) => s.id === 'jp').haze = true; // many rural frames were taken through blue haze
for (const s of ORTHO) s.rings = (ORTHO_COVER[s.id] || []).map((r) => { let w = 999, S = 999, e = -999, n = -999; for (let i = 0; i < r.length; i += 2) { w = Math.min(w, r[i]); e = Math.max(e, r[i]); S = Math.min(S, r[i + 1]); n = Math.max(n, r[i + 1]); } return { r, w, s: S, e, n }; });

const inRing = (r, lon, lat) => { let hit = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ya = r[i + 1], yb = r[j + 1]; if ((ya > lat) !== (yb > lat) && lon < (r[j] - r[i]) * (lat - ya) / (yb - ya) + r[i]) hit = !hit; } return hit; };
const cut = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
/** Does an outline touch a lat/lon box? 2: the box is entirely inside, 1: partly, 0: no. */
function touch(g, B) {
  if (B.south > g.n || B.north < g.s || B.west > g.e || B.east < g.w) return 0;
  const c = [[B.west, B.south], [B.east, B.south], [B.east, B.north], [B.west, B.north]], inside = c.filter((p) => inRing(g.r, ...p)).length; let crossed = false;
  for (let i = 0, j = g.r.length - 2; i < g.r.length && !crossed; j = i, i += 2) { const a = [g.r[j], g.r[j + 1]], b = [g.r[i], g.r[i + 1]]; crossed = (b[0] >= B.west && b[0] <= B.east && b[1] >= B.south && b[1] <= B.north) || c.some((p, k) => cut(a, b, p, c[(k + 1) % 4])); }
  return inside === 4 && !crossed ? 2 : inside || crossed ? 1 : 0;
}
const down = new Map(); // service id -> { n: failures in a row, until }
/** A service that failed three times running is left alone for five minutes: the satellite picture stands in. */
export function orthoResult(id, ok, now = Date.now()) { const d = down.get(id) || { n: 0, until: 0 }; if (ok) { d.n = 0; d.until = 0; } else if (++d.n >= 3) { d.n = 0; d.until = now + 300000; } down.set(id, d); }
/** The photo services for a box, best first: [{ source, rings: outlines to clip to, or null when the whole box is covered }]. */
export function orthoFor(B, now = Date.now()) {
  const out = []; for (const s of ORTHO) { if ((down.get(s.id)?.until ?? 0) > now) continue; const t = s.rings.map((g) => [g, touch(g, B)]).filter((q) => q[1]); if (!t.length) continue; const whole = t.some((q) => q[1] === 2); out.push({ source: s, rings: whole ? null : t.map((q) => q[0].r) }); if (whole) break; } return out;
}
/** Is there any open aerial photo at a point? */
export const orthoAt = (lat, lon) => orthoFor({ north: lat, south: lat, east: lon, west: lon })[0]?.source ?? null;
/** USDA NAIP aerials at full resolution (public domain), as one picture of a web-mercator box. Sharp but slow, so only for the ground right around the hero. */
export const NAIP_URL = (W3, S3, E3, N3, w, h) => `https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?bbox=${[W3, S3, E3, N3].map((n) => n.toFixed(2)).join(',')}&bboxSR=3857&imageSR=3857&size=${w},${h}&format=jpg&f=image`;
export const merc = (lat, lon) => [lon * 111319.490793, Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 6378137];
export const ORTHO_CREDITS = 'Aerial photos: ' + ORTHO.map((s) => s.credit).join(' · ');
