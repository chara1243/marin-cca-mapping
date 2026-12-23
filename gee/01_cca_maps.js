/**** Marin Rural Municipality (मरिण गाउँपालिका), Sindhuli
 * Climate change adaptation (जलवायु परिवर्तन अनुकूलन) planning maps
 * Author: Charan Bhattarai
 * Hazard layers are screening indices: verify with ward consultations.        ****/

var marin_rm = ee.FeatureCollection('projects/arctic-plasma-486709-s4/assets/Marin_RM');
var nepal = ee.FeatureCollection('projects/arctic-plasma-486709-s4/assets/Nepal1');

// Set to the ward-number column after checking the Console (e.g. 'NEW_WARD_N')
var WARD_FIELD = null;

var aoi = marin_rm.geometry();
print('Asset features (need one per ward for ward statistics):', marin_rm.size());
print('Asset attributes:', marin_rm.first());

// ---------- 1. Base data ----------
var dem = ee.Image('USGS/SRTMGL1_003');
var slope = ee.Terrain.slope(dem);
var lulc = ee.ImageCollection('ESA/WorldCover/v200').first();   // 2021, 10 m
var merit = ee.Image('MERIT/Hydro/v1_0_1');                     // ~90 m
var pop = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.and(ee.Filter.eq('country', 'NPL'), ee.Filter.eq('year', 2020)))
  .first();

var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi).filterDate('2025-10-01', '2026-05-31')
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
  .map(function (i) {
    var scl = i.select('SCL');
    return i.updateMask(scl.neq(3).and(scl.neq(8)).and(scl.neq(9)).and(scl.neq(10)));
  }).median();

// ---------- 2. Climate (1991-2025) ----------
var years = ee.List.sequence(1991, 2025);
var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').select('precipitation');
var era5 = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR').select('temperature_2m');

var annual = ee.ImageCollection.fromImages(years.map(function (y) {
  var start = ee.Date.fromYMD(y, 1, 1), end = start.advance(1, 'year');
  return chirps.filterDate(start, end).sum().rename('rain_mm')
    .addBands(era5.filterDate(start, end).mean().subtract(273.15).rename('temp_C'))
    .set('system:time_start', start.millis());
}));
var climate = annual.mean().resample('bilinear');

['rain_mm', 'temp_C'].forEach(function (band) {
  print(ui.Chart.image.series(annual.select(band), aoi, ee.Reducer.mean(), 1000)
    .setOptions({title: 'Annual ' + band + ', Marin RM', trendlines: {0: {}},
                 legend: {position: 'none'}}));
});

// ---------- 3. Hazard susceptibility (1 = very low, 5 = very high) ----------
var slopeScore = ee.Image(1).where(slope.gte(10), 2).where(slope.gte(20), 3)
  .where(slope.gte(30), 4).where(slope.gte(40), 5);
var coverScore = lulc.remap([10, 20, 30, 40, 50, 60, 80, 90, 95, 100],
                            [ 1,  2,  3,  3,  4,  5,  1,  1,  1,   2]);
var channels = merit.select('upa').gt(1).selfMask();   // upstream area > 1 km2
var dist = channels.distance(ee.Kernel.euclidean(1000, 'meters'), false).unmask(1000);
var drainScore = ee.Image(1).where(dist.lt(800), 2).where(dist.lt(500), 3)
  .where(dist.lt(250), 4).where(dist.lt(100), 5);

var landslide = slopeScore.multiply(0.5).add(coverScore.multiply(0.25))
  .add(drainScore.multiply(0.25)).round().toInt().rename('landslide');

var hnd = merit.select('hnd');   // height above nearest drainage, m
var flood = ee.Image(1).where(hnd.lt(20), 2).where(hnd.lt(10), 3)
  .where(hnd.lt(5), 4).where(hnd.lt(2), 5)
  .where(slope.gt(8), 1).updateMask(hnd.mask()).toInt().rename('flood');

// Priority = strongest hazard x exposure (people, buildings, cropland)
var exposure = pop.unmask(0).unitScale(0, 10).clamp(0, 1)
  .max(lulc.eq(50)).max(lulc.eq(40).multiply(0.6));
var priority = landslide.max(flood.unmask(1)).multiply(exposure)
  .ceil().max(1).toInt().rename('priority');

// ---------- 4. Themes ----------
var risk = {min: 1, max: 5, palette: ['1a9850', '91cf60', 'fee08b', 'fc8d59', 'd73027']};
var riskNames = ['Very low', 'Low', 'Moderate', 'High', 'Very high'];
var lcCodes = [10, 20, 30, 40, 50, 60, 80, 90, 95, 100];
var lcNames = ['Forest', 'Shrubland', 'Grassland', 'Cropland', 'Built-up',
  'Bare/sparse', 'Water', 'Wetland', 'Mangrove', 'Moss/lichen'];
var lcPal = ['006400', 'ffbb22', 'ffff4c', 'f096ff', 'fa0000', 'b4b4b4', '0064c8',
  '0096a0', '00cf75', 'fae6a0'];

function ramp(image, band, vis, unit) {
  var s = image.reduceRegion({reducer: ee.Reducer.minMax(), geometry: aoi,
    scale: band === 'elev' ? 30 : 500, bestEffort: true});
  return {img: image, vis: vis, unit: unit, stats: s};
}
var elevPal = ['2b83ba', 'abdda4', 'ffffbf', 'fdae61', '8c510a'];
var themes = {
  'Satellite view': {img: s2, vis: {bands: ['B4', 'B3', 'B2'], min: 0, max: 3000}},
  'Land cover 2021': {img: lulc.remap(lcCodes, ee.List.sequence(0, 9)),
    vis: {min: 0, max: 9, palette: lcPal}, names: lcNames, colors: lcPal},
  'Elevation (m)': ramp(dem.rename('elev'), 'elev',
    {min: 200, max: 2000, palette: elevPal}, 'm'),
  'Slope (degrees)': {img: slope, vis: {min: 0, max: 45,
    palette: ['ffffe5', 'fec44f', 'cc4c02', '662506']}, unit: 'degrees'},
  'Mean annual rainfall': ramp(climate.select('rain_mm'), 'rain',
    {min: 1000, max: 2500, palette: ['f7fbff', '6baed6', '08306b']}, 'mm'),
  'Mean annual temperature': ramp(climate.select('temp_C'), 'temp',
    {min: 12, max: 26, palette: ['313695', 'ffffbf', 'a50026']}, '°C'),
  'Landslide susceptibility': {img: landslide, vis: risk, names: riskNames, colors: risk.palette},
  'Flood susceptibility': {img: flood, vis: risk, names: riskNames, colors: risk.palette},
  'Adaptation priority': {img: priority, vis: risk, names: riskNames, colors: risk.palette}
};

var wardLines = ee.Image().byte().paint(marin_rm, 1, 2).visualize({palette: ['000000']});

// ---------- 5. Map layout: title, selector, legend, locator ----------
var legend = ui.Panel({style: {position: 'bottom-left', padding: '8px'}});
function row(color, text) {
  return ui.Panel([ui.Label('', {backgroundColor: '#' + color, padding: '7px', margin: '2px'}),
    ui.Label(text, {margin: '2px 6px', fontSize: '12px'})], ui.Panel.Layout.flow('horizontal'));
}
function show(name) {
  var t = themes[name];
  Map.layers().reset([
    ui.Map.Layer(t.img.clip(aoi), t.vis, name),
    ui.Map.Layer(wardLines, {}, 'Boundaries')]);
  legend.clear();
  legend.add(ui.Label(name, {fontWeight: 'bold'}));
  if (t.names) {
    t.names.forEach(function (n, i) {
      if (n !== 'Mangrove' && n !== 'Moss/lichen') legend.add(row(t.colors[i], n));
    });
  } else if (t.vis.palette) {
    legend.add(ui.Thumbnail({
      image: ee.Image.pixelLonLat().select(0),
      params: {bbox: [0, 0, 1, 0.1], dimensions: '150x12', min: 0, max: 1,
               palette: t.vis.palette},
      style: {margin: '2px'}}));
    legend.add(ui.Label(t.vis.min + '  to  ' + t.vis.max + ' ' + t.unit, {fontSize: '12px'}));
    if (t.stats) t.stats.evaluate(function (s) {
      print(name + ' actual min/max (adjust vis if needed):', s);
    });
  }
}
var title = ui.Panel({style: {position: 'top-center'}});
title.add(ui.Label('Marin Rural Municipality, Sindhuli: Climate Adaptation Planning',
  {fontWeight: 'bold', fontSize: '16px'}));
title.add(ui.Select({items: Object.keys(themes), value: 'Adaptation priority', onChange: show}));

var inset = ui.Map({style: {position: 'bottom-right', width: '240px', height: '160px'}});
inset.setControlVisibility(false);
inset.addLayer(nepal.style({color: '555555', fillColor: '00000000', width: 1}), {}, 'Nepal');
inset.addLayer(marin_rm.style({color: 'ff0000', fillColor: 'ff000099'}), {}, 'Marin');
inset.centerObject(nepal, 5);

Map.add(title);
Map.add(legend);
Map.add(inset);
Map.centerObject(marin_rm, 12);
show('Adaptation priority');

// ---------- 6. Ward-wise statistics ----------
var wards = marin_rm.map(function (f) {
  return f.set('ward', WARD_FIELD ? f.get(WARD_FIELD) : f.id());
});
var ha = ee.Image.pixelArea().divide(10000);
var areas = ee.Image.cat([
  ha.rename('total_ha'),
  ha.multiply(landslide.gte(4)).rename('landslide_high_ha'),
  ha.multiply(flood.unmask(1).gte(4)).rename('flood_high_ha'),
  ha.multiply(lulc.eq(40).and(flood.unmask(1).gte(4))).rename('cropland_flood_ha'),
  ha.multiply(lulc.eq(50).and(priority.gte(4))).rename('builtup_priority_ha'),
  ha.multiply(lulc.eq(10)).rename('forest_ha')
]);
var stats = areas.reduceRegions({collection: wards, reducer: ee.Reducer.sum(),
  scale: 30, tileScale: 4});
stats = pop.rename('pop').reduceRegions({collection: stats,
  reducer: ee.Reducer.sum().setOutputs(['pop_2020']), crs: pop.projection(), tileScale: 4});
var cols = ['ward', 'total_ha', 'pop_2020', 'landslide_high_ha', 'flood_high_ha',
  'cropland_flood_ha', 'builtup_priority_ha', 'forest_ha'];
var table = stats.select(cols, null, false);
print(ui.Chart.feature.byFeature(table, 'ward',
  ['landslide_high_ha', 'flood_high_ha']).setChartType('ColumnChart')
  .setOptions({title: 'High + very high hazard area by ward (ha)'}));
print('Ward table:', table);

// ---------- 7. Exports (run from the Tasks tab) ----------
Export.table.toDrive({collection: table, description: 'Marin_ward_statistics',
  folder: 'Marin_CCA', fileFormat: 'CSV', selectors: cols});

Object.keys(themes).forEach(function (name) {
  var t = themes[name];
  var file = 'Marin_' + name.replace(/[^A-Za-z0-9]+/g, '_');
  Export.image.toDrive({
    image: t.img.clip(aoi).visualize(t.vis).blend(wardLines),
    description: file, folder: 'Marin_CCA', region: aoi.bounds(),
    scale: 10, crs: 'EPSG:32645', maxPixels: 1e10});
});
