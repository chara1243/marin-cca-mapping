/**** Run together with 01_cca_maps.js (paste at its end)
 * Author: Charan Bhattarai
 * Exports each risk layer with classes 1-5 as raster and polygons   ****/

var classNames = ee.List(['Very low', 'Low', 'Moderate', 'High', 'Very high']);
var riskLayers = {Landslide: landslide, Flood: flood, Priority: priority};

Object.keys(riskLayers).forEach(function (name) {
  var cls = riskLayers[name].rename('class').toByte().clip(aoi);

  // (a) Raster: single band, pixel value = class, 0 = NoData
  Export.image.toDrive({
    image: cls.unmask(0).toByte(),
    description: 'Marin_' + name + '_class_raster', folder: 'Marin_CCA',
    region: aoi.bounds(), scale: 30, crs: 'EPSG:32645', maxPixels: 1e10,
    formatOptions: {noData: 0}});

  // (b) Polygons with labelled attributes
  var polys = cls.reduceToVectors({
    geometry: aoi, scale: 30, crs: 'EPSG:32645', geometryType: 'polygon',
    eightConnected: false, labelProperty: 'class', maxPixels: 1e10, tileScale: 4
  }).map(function (f) {
    var c = ee.Number(f.get('class')).toInt();
    return ee.Feature(f.geometry()).set({
      Class: c,
      Risk: classNames.get(c.subtract(1)),
      Hazard: name,
      Area_ha: f.geometry().area(1).divide(10000)});
  });

  Export.table.toDrive({
    collection: polys, description: 'Marin_' + name + '_class_polygons',
    folder: 'Marin_CCA', fileFormat: 'SHP'});
});
