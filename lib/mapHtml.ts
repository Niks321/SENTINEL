import { DEFAULT_MAP_REGION } from '../data/mapDefaults';
import { MAPTILER_API_KEY, MAP_TILE_ATTRIBUTION_HTML, MAP_TILE_URL } from './mapConfig';
import { MAP_MARKER_SYMBOLS } from './mapMarkerSymbols';

export function createMapHtml() {
  const data = JSON.stringify({
    region: DEFAULT_MAP_REGION,
    tiles: MAP_TILE_URL,
    attribution: MAP_TILE_ATTRIBUTION_HTML,
    satelliteTiles: MAPTILER_API_KEY ? `https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=${MAPTILER_API_KEY}` : '',
    satelliteAttribution: '&copy; <a href="https://www.maptiler.com/copyright/">MapTiler</a>',
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
html,body,#map{height:100%;width:100%;margin:0;overflow:hidden;background:#e9eef5}
.leaflet-container{touch-action:none}
.leaflet-control-attribution{font:11px Arial,sans-serif}
.leaflet-bottom{z-index:1100}
.leaflet-container.sentinel-drawing,.leaflet-container.sentinel-drawing .leaflet-interactive{cursor:crosshair!important}
.leaflet-control-zoom{pointer-events:auto!important;touch-action:manipulation}
.leaflet-control-zoom a{width:38px!important;height:38px!important;line-height:38px!important;font-size:23px!important}
.sentinel-marker{width:34px;height:40px;display:flex;align-items:center;justify-content:center;position:relative}
.sentinel-marker span{width:30px;height:30px;border:2px solid #fff;border-radius:50% 50% 50% 8px;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 7px #0005;font:16px system-ui,sans-serif}
.sentinel-marker span b{display:block;transform:rotate(45deg);font-size:16px;font-weight:500;line-height:1}
.sentinel-marker b{transform:rotate(45deg);font-weight:500}
.sentinel-point{width:27px;height:27px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#D32F2F;color:#fff;border:2px solid white;box-shadow:0 1px 5px #0005;font:bold 12px system-ui,sans-serif}
.sentinel-marker-vulnerable span{border-radius:50%;border-color:#fff}
.sentinel-cluster-badge{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;border-radius:9px;background:#FF6B35;color:#16324F;border:2px solid #fff;font:800 10px/14px system-ui,sans-serif;text-align:center;padding:0 3px;box-shadow:0 1px 4px #0005}
.sentinel-group-popup{min-width:220px;max-width:270px;font:12px/1.4 system-ui,sans-serif;color:#16324F}
.sentinel-group-head{font-weight:800;font-size:12px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center}
.sentinel-tabs{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px}
.sentinel-tab{border:1px solid #cbd5e1;background:#f3f6f8;color:#16324F;border-radius:6px;padding:4px 7px;font:700 11px system-ui,sans-serif;cursor:pointer;max-width:118px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sentinel-tab.active{background:#16324F;color:#fff;border-color:#16324F}
.sentinel-tab-panel{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px}
.sentinel-tab-pager{display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:10px;color:#60758a}
.sentinel-tab-pager button{border:1px solid #cbd5e1;background:#fff;color:#16324F;border-radius:5px;padding:2px 7px;font:700 10px system-ui,sans-serif;cursor:pointer}
.sentinel-tab-pager button:disabled{opacity:.4;cursor:default}
.sentinel-radar-control{display:flex;align-items:center;gap:7px;padding:8px 10px;background:#fff;border:1px solid #cbd5e1;border-radius:9px;box-shadow:0 2px 8px #0004;font:12px system-ui,sans-serif;pointer-events:auto;touch-action:manipulation}
.sentinel-radar-label{color:#14213D;font-size:10px;letter-spacing:.5px}
.sentinel-radar-control button{min-width:58px;min-height:38px;border:0;border-radius:6px;padding:6px 9px;background:#1F4E9C;color:white;font-weight:700;cursor:pointer;touch-action:manipulation}
.sentinel-radar-control button:disabled{background:#7a8da5}
.sentinel-radar-control input{width:clamp(72px,15vw,130px);min-height:34px;cursor:pointer;touch-action:manipulation}
.sentinel-radar-time{min-width:70px;color:#12263F;font-size:10px;font-variant-numeric:tabular-nums}
.sentinel-weather-stack{display:flex;flex-direction:column;gap:3px}
.sentinel-cloud-chip{border-radius:7px;padding:4px 6px;background:#fffe;color:#14213D;box-shadow:0 1px 5px #0005;font:bold 11px system-ui,sans-serif;white-space:nowrap}
.sentinel-wind-flow{stroke-dasharray:3 7;animation:sentinel-flow 1.2s linear infinite;filter:drop-shadow(0 1px 2px #0008)}
.sentinel-wind-arrow{color:#fff;text-shadow:0 1px 4px #000,0 0 2px #000;font:700 15px system-ui,sans-serif;line-height:18px;width:18px;text-align:center;}
@keyframes sentinel-flow{to{stroke-dashoffset:-20}}
@media(max-width:650px){.leaflet-bottom.leaflet-left{bottom:58px}.sentinel-radar-control{max-width:calc(100vw - 18px);gap:5px;padding:6px 7px}.sentinel-radar-control input{width:clamp(62px,19vw,100px)}.sentinel-radar-time{min-width:54px}}
</style>
</head><body><div id="map" aria-label="Community safety map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js"></script>
<script>
(function(){
  var data=${data};
  var markerSymbols=${JSON.stringify(MAP_MARKER_SYMBOLS)};
  var map=L.map('map',{scrollWheelZoom:true,touchZoom:true,doubleClickZoom:true,dragging:true,zoomControl:false,keyboard:true}).setView([data.region.latitude,data.region.longitude],7);
  L.control.zoom({position:'bottomright'}).addTo(map);
  var marker=null, accuracyCircle=null, currentLocation=null, hasCenteredOnLocation=false, overlayLayer=L.layerGroup().addTo(map), radarLayer=null, radarFrames=[], radarHost='', radarIndex=0, radarControl=null, radarTimer=null, radarRefreshTimer=null, radarLoading=false, satelliteLayer=null, satelliteTimer=null, satelliteRetryTimer=null, satelliteFrameOffset=40, satelliteRetryCount=0, satelliteFrameFailed=0, imergLayer=null, imergRetryTimer=null, imergDateOffset=0, imergFailures=0, imergLoaded=0, baseLayer=null, forecastLayer=L.layerGroup().addTo(map), cycloneLayer=L.layerGroup().addTo(map), forecastTimer=null, forecastRequest=0, forecastCache=null, forecastController=null, cycloneLoaded=false, cycloneLoading=false, cycloneTimer=null, mapLayers={baseLayer:'street',weatherLayers:[],drawingMode:false,forecastHour:6,forecastModel:'icon'};
  var satelliteErrorSent=false, weatherErrorsSent={};
  function send(type,layer){var message={type:type};if(layer)message.layer=layer;if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(message));else window.parent.postMessage(message,'*');}
  function setBaseLayer(name){
    var desired=name==='satellite'&&data.satelliteTiles?'satellite':'street';
    if(baseLayer&&mapLayers.baseLayer===desired)return;
    var url=name==='satellite'&&data.satelliteTiles?data.satelliteTiles:data.tiles;
    var attribution=name==='satellite'&&data.satelliteTiles?data.satelliteAttribution:data.attribution;
    if(baseLayer)map.removeLayer(baseLayer);
    baseLayer=L.tileLayer(url,{maxZoom:19,attribution:attribution});
    if(name==='satellite'&&data.satelliteTiles)baseLayer.on('tileerror',function(){if(!satelliteErrorSent){satelliteErrorSent=true;send('sentinel-satellite-layer-error');}});
    baseLayer.addTo(map);
    mapLayers.baseLayer=desired;
  }
  function satelliteFrameTime(){var date=new Date(Date.now()-satelliteFrameOffset*60000);date.setUTCMinutes(Math.floor(date.getUTCMinutes()/10)*10,0,0);return date.toISOString().replace(/\.\d{3}Z$/,'Z');}
  function satelliteUrl(){return 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Himawari_AHI_Band13_Clean_Infrared/default/'+encodeURIComponent(satelliteFrameTime())+'/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png';}
  function retrySatelliteFrame(){if(!satelliteLayer||satelliteRetryTimer)return;if(satelliteRetryCount>=6){reportWeatherError('satelliteLive');return;}satelliteRetryTimer=setTimeout(function(){satelliteRetryTimer=null;satelliteRetryCount++;satelliteFrameOffset=Math.min(100,satelliteFrameOffset+10);satelliteLayer.setUrl(satelliteUrl());},1200);}
  function syncSatelliteLayer(active){
    if(!active){if(satelliteTimer){clearInterval(satelliteTimer);satelliteTimer=null;}if(satelliteRetryTimer){clearTimeout(satelliteRetryTimer);satelliteRetryTimer=null;}if(satelliteLayer){map.removeLayer(satelliteLayer);satelliteLayer=null;}satelliteRetryCount=0;satelliteFrameOffset=40;satelliteErrorSent=false;weatherErrorsSent.satelliteLive=false;return;}
    if(!satelliteLayer){satelliteLayer=L.tileLayer(satelliteUrl(),{maxNativeZoom:9,maxZoom:19,opacity:.72,keepBuffer:3,updateWhenIdle:true,attribution:'<a href="https://earthdata.nasa.gov/">NASA GIBS · Himawari-9/AHI</a>'});satelliteLayer.on('loading',function(){satelliteFrameFailed=0;});satelliteLayer.on('tileerror',function(){satelliteFrameFailed++;});satelliteLayer.on('load',function(){if(satelliteFrameFailed){retrySatelliteFrame();}else{satelliteRetryCount=0;weatherErrorsSent.satelliteLive=false;}});satelliteLayer.addTo(map);}
    if(!satelliteTimer)satelliteTimer=setInterval(function(){if(satelliteLayer){satelliteFrameOffset=40;satelliteRetryCount=0;satelliteLayer.setUrl(satelliteUrl());}},600000);
  }
  function imergUrl(){var date=new Date(Date.now()-4*60*60*1000);date.setUTCDate(date.getUTCDate()-imergDateOffset);date.setUTCMinutes(Math.floor(date.getUTCMinutes()/30)*30,0,0);var time=date.toISOString().replace('.000Z','Z');return 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/all/IMERG_Precipitation_Rate_30min_v7_NRT/default/'+encodeURIComponent(time)+'/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png';}
  function retryImerg(){if(!imergLayer||imergRetryTimer)return;if(imergDateOffset>=2){reportWeatherError('satelliteRain');return;}imergRetryTimer=setTimeout(function(){imergRetryTimer=null;imergDateOffset++;imergFailures=0;imergLayer.setUrl(imergUrl());},900);}
  function syncImergLayer(active){
    if(!active){if(imergRetryTimer){clearTimeout(imergRetryTimer);imergRetryTimer=null;}if(imergLayer){map.removeLayer(imergLayer);imergLayer=null;}imergDateOffset=0;imergFailures=0;weatherErrorsSent.satelliteRain=false;return;}
    if(!imergLayer){imergLayer=L.tileLayer(imergUrl(),{maxNativeZoom:6,maxZoom:19,opacity:.78,keepBuffer:2,updateWhenIdle:true,attribution:'<a href="https://gpm.nasa.gov/data/imerg">NASA GPM IMERG</a>'});imergLayer.on('loading',function(){imergFailures=0;imergLoaded=0;});imergLayer.on('tileerror',function(){imergFailures++;});imergLayer.on('tileload',function(){imergLoaded++;});imergLayer.on('load',function(){if(imergFailures&&imergLoaded===0)retryImerg();else{weatherErrorsSent.satelliteRain=false;}});imergLayer.addTo(map);}
  }
  function setDrawingMode(active){mapLayers.drawingMode=Boolean(active);map.getContainer().classList.toggle('sentinel-drawing',mapLayers.drawingMode);}
  function reportWeatherError(layer){if(layer==='rain'&&radarControl&&!radarFrames.length){var control=radarControl.getContainer(),button=control&&control.querySelector('button'),time=control&&control.querySelector('.sentinel-radar-time');if(button){button.disabled=false;button.textContent='Retry';}if(time)time.textContent='Radar unavailable';}if(!weatherErrorsSent[layer]){weatherErrorsSent[layer]=true;send('sentinel-weather-layer-error',layer);}}
  function watchWeatherTiles(tileLayer,layer){var loaded=0,failed=0;tileLayer.on('loading',function(){loaded=0;failed=0;});tileLayer.on('tileload',function(){loaded++;});tileLayer.on('tileerror',function(){failed++;});tileLayer.on('load',function(){if(failed>0&&loaded===0)reportWeatherError(layer);});}
  function forecastLayersActive(){return ['rainForecast','wind','clouds','temperature','humidity','pressure'].some(function(layer){return mapLayers.weatherLayers.indexOf(layer)>=0;});}
  function forecastColor(layer,value){
    var stops=layer==='rainForecast'?[[0,'#d9f0ff'],[.1,'#9be7ff'],[1,'#35a7f2'],[2,'#43bd75'],[5,'#f3da3d'],[10,'#f28c28'],[20,'#e53935'],[35,'#a82e9b']]:
      layer==='wind'?[[0,'#5142a5'],[15,'#3587cf'],[35,'#42b99b'],[60,'#e7d24c'],[90,'#f28c28'],[120,'#d53675']]:
      layer==='clouds'?[[0,'#f8fafc'],[100,'#64748b']]:
      layer==='temperature'?[[15,'#2864b4'],[22,'#44b6d0'],[27,'#72be68'],[32,'#f2ce48'],[36,'#ed7a32'],[42,'#c83948']]:
      layer==='humidity'?[[0,'#f5f5f5'],[40,'#73c9ec'],[70,'#2876d2'],[100,'#163783']]:[[980,'#7852a9'],[1000,'#3c8bc0'],[1013,'#58a76b'],[1025,'#e1bf4b'],[1040,'#d45753']];
    if(value<=stops[0][0])return stops[0][1];if(value>=stops[stops.length-1][0])return stops[stops.length-1][1];
    for(var i=1;i<stops.length;i++)if(value<=stops[i][0]){var a=stops[i-1],b=stops[i],t=(value-a[0])/(b[0]-a[0]),ca=parseInt(a[1].slice(1),16),cb=parseInt(b[1].slice(1),16),r=Math.round(((ca>>16)&255)*(1-t)+((cb>>16)&255)*t),g=Math.round(((ca>>8)&255)*(1-t)+((cb>>8)&255)*t),bl=Math.round((ca&255)*(1-t)+(cb&255)*t);return 'rgb('+r+','+g+','+bl+')';}
    return '#64748b';
  }
  function weatherValue(layer,current){var field=layer==='rainForecast'?'precipitation':layer==='wind'?'wind_speed_10m':layer==='clouds'?'cloud_cover':layer==='temperature'?'temperature_2m':layer==='humidity'?'relative_humidity_2m':'pressure_msl',value=current[field];if(layer==='rainForecast'&&value==null)value=current.rain;return value==null||!Number.isFinite(Number(value))?null:Number(value);}
  function weatherUnit(layer,units){units=units||{};return layer==='rainForecast'?' '+(units.precipitation||'mm')+' / 1 h':layer==='wind'?' '+(units.wind_speed_10m||'km/h'):layer==='clouds'||layer==='humidity'?' '+(layer==='clouds'?(units.cloud_cover||'%'):(units.relative_humidity_2m||'%')):layer==='temperature'?' '+(units.temperature_2m||'deg C'):' '+(units.pressure_msl||'hPa');}
  function renderForecast(points,stepLat,stepLon,forecastTime){
    forecastLayer.clearLayers();var rainHeatPoints=[],layers=mapLayers.weatherLayers.filter(function(layer){return ['rainForecast','wind','clouds','temperature','humidity','pressure'].indexOf(layer)>=0;});
    points.forEach(function(point,index){var current=point.current;if(!current)return;var lat=point.latitude,lon=point.longitude;
        layers.forEach(function(layer){var value=weatherValue(layer,current);if(value==null){if(layer==='rainForecast')L.rectangle([[lat-stepLat/2,lon-stepLon/2],[lat+stepLat/2,lon+stepLon/2]],{color:'#64748b',weight:1,dashArray:'3 4',opacity:.55,fillOpacity:0}).addTo(forecastLayer).bindPopup('<b>No precipitation sample</b><br><small>No value returned for this sampled point.</small>');return;}var color=forecastColor(layer,value),gust=Number(current.wind_gusts_10m||0),popup='<b>'+escapeHtml(layer==='rainForecast'?'Precipitation forecast - hourly accumulation':layer==='wind'?'Wind forecast':layer==='clouds'?'Cloud forecast':layer==='temperature'?'Temperature forecast':layer==='humidity'?'Humidity forecast':'Pressure forecast')+'</b><br>'+value.toFixed(layer==='rainForecast'?1:0)+weatherUnit(layer,point.units)+(layer==='wind'&&gust?' - gusts '+gust.toFixed(0)+' km/h':'')+'<br><small>Open-Meteo '+mapLayers.forecastModel.toUpperCase()+' - '+escapeHtml(point.timezone||'UTC')+' - valid '+escapeHtml(forecastTime)+(point.elevation!=null?' - elevation '+escapeHtml(point.elevation)+' m':'')+' - sampled points with interpolated display</small>';
        if(layer==='rainForecast'){
          if(value<=0)return;
          if(typeof L.heatLayer==='function'){rainHeatPoints.push([lat,lon,Math.min(1,value/35)]);return;}
        }
        if(layer==='wind'){
          var bearing=(Number(current.wind_direction_10m||0)+180)%360,angle=bearing*Math.PI/180,dy=Math.cos(angle)*stepLat*.34,dx=Math.sin(angle)*stepLon*.34/Math.max(.2,Math.cos(lat*Math.PI/180)),midLat=lat+dy*.16,midLon=lon+dx*.16;
          L.polyline([[lat-dy/2,lon-dx/2],[lat+dy/2,lon+dx/2]],{color:color,weight:3,opacity:.9,className:'sentinel-wind-flow'}).addTo(forecastLayer).bindPopup(popup);
          if(index%4===0)L.marker([midLat,midLon],{interactive:false,keyboard:false,icon:L.divIcon({className:'',html:'<div class="sentinel-wind-arrow" style="transform:rotate('+bearing+'deg)">↑</div>',iconSize:[18,18],iconAnchor:[9,9]})}).addTo(forecastLayer);
          return;
        }
        var opacity=layer==='clouds'?.13+value/100*.32:layer==='humidity'?.2+value/100*.35:layer==='rainForecast'?.28+Math.min(value/25,.42):.3;
        L.rectangle([[lat-stepLat/2,lon-stepLon/2],[lat+stepLat/2,lon+stepLon/2]],{color:color,weight:0,fillColor:color,fillOpacity:opacity,interactive:!mapLayers.drawingMode}).addTo(forecastLayer).bindPopup(popup);
      });
    });
    if(rainHeatPoints.length&&typeof L.heatLayer==='function'){var spacing=Math.max(14,Math.min(map.getSize().x/9,map.getSize().y/9));L.heatLayer(rainHeatPoints,{radius:spacing*.72,blur:spacing*.55,maxZoom:12,minOpacity:.13,max:1,gradient:{0.005:'#D9F0FF',0.015:'#9BE7FF',0.06:'#35A7F2',0.14:'#43BD75',0.29:'#F3DA3D',0.57:'#F28C28',0.86:'#E53935',1:'#A82E9B'}}).addTo(forecastLayer);}
  }
  function updateRadarFrame(index){
    if(!radarFrames.length)return;
    radarIndex=Math.max(0,Math.min(index,radarFrames.length-1));
    var frame=radarFrames[radarIndex], tileSize=window.devicePixelRatio>=2?512:256, url=radarHost+frame.path+'/'+tileSize+'/{z}/{x}/{y}/2/1_1.png';
    if(!radarLayer){radarLayer=L.tileLayer(url,{tileSize:256,maxNativeZoom:7,maxZoom:19,opacity:.85,attribution:'<a href="https://www.rainviewer.com/">Weather data by RainViewer</a>'});watchWeatherTiles(radarLayer,'rain');radarLayer.addTo(map);}
    else radarLayer.setUrl(url);
    if(radarControl){var container=radarControl.getContainer(), range=container.querySelector('input'), time=container.querySelector('.sentinel-radar-time'),button=container.querySelector('button');if(range){range.value=String(radarIndex);range.disabled=false;}if(button){button.disabled=false;if(!radarTimer)button.textContent='Play';}if(time)time.textContent=new Date(frame.time*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});}
  }
  function createRadarControl(){
    if(radarControl)return;
    radarControl=L.control({position:'bottomleft'});
    radarControl.onAdd=function(){
      var container=L.DomUtil.create('div','sentinel-radar-control');
      container.innerHTML='<strong class="sentinel-radar-label">RAIN</strong><button type="button" aria-label="Play radar timeline" disabled>Loading</button><input type="range" min="0" value="0" disabled aria-label="Radar time"><span class="sentinel-radar-time">Loading frames</span>';
      L.DomEvent.disableClickPropagation(container);L.DomEvent.disableScrollPropagation(container);
      var button=container.querySelector('button'), range=container.querySelector('input');
      range.addEventListener('input',function(){if(radarTimer){clearInterval(radarTimer);radarTimer=null;button.textContent='Play';}updateRadarFrame(Number(range.value));});
      button.addEventListener('click',function(){
        if(!radarFrames.length){button.disabled=true;button.textContent='Loading';loadRadarFrames();return;}
        if(radarTimer){clearInterval(radarTimer);radarTimer=null;button.textContent='Play';return;}
        button.textContent='Pause';radarTimer=setInterval(function(){updateRadarFrame((radarIndex+1)%radarFrames.length);},800);
      });
      return container;
    };
    radarControl.addTo(map);
  }
  async function loadRadarFrames(){
    if(radarLoading||mapLayers.weatherLayers.indexOf('rain')<0)return;
    radarLoading=true;
    try{
      var response=await fetch('https://api.rainviewer.com/public/weather-maps.json');
      if(!response.ok)throw new Error('Radar unavailable');
      var payload=await response.json(), frames=payload.radar&&payload.radar.past||[];
      if(!frames.length)throw new Error('No radar frames available');
      if(mapLayers.weatherLayers.indexOf('rain')<0)return;
      radarHost=payload.host;radarFrames=frames;createRadarControl();
      var range=radarControl.getContainer().querySelector('input');range.max=String(radarFrames.length-1);
      updateRadarFrame(radarFrames.length-1);
    }catch(error){reportWeatherError('rain');}
    finally{radarLoading=false;}
  }
  async function setRainLayer(active){
    if(!active){if(radarTimer){clearInterval(radarTimer);radarTimer=null;}if(radarRefreshTimer){clearInterval(radarRefreshTimer);radarRefreshTimer=null;}if(radarLayer){map.removeLayer(radarLayer);radarLayer=null;}if(radarControl){map.removeControl(radarControl);radarControl=null;}radarFrames=[];return;}
    createRadarControl();
    if(radarRefreshTimer)return;
    await loadRadarFrames();
    if(mapLayers.weatherLayers.indexOf('rain')>=0&&radarFrames.length&&!radarRefreshTimer)radarRefreshTimer=setInterval(loadRadarFrames,300000);
  }
  function showForecast(raw,lats,lons,stepLat,stepLon){
    var hourly=raw[0]&&raw[0].hourly;if(!hourly||!Array.isArray(hourly.time)||!hourly.time.length)throw new Error('Forecast time series missing');
    var baseTime=new Date(hourly.time[0]+'Z').getTime(),targetTime=Date.now()+Math.max(0,Number(mapLayers.forecastHour)||0)*3600000,forecastIndex=Math.min(hourly.time.length-1,Math.max(0,Math.floor((targetTime-baseTime)/3600000))),forecastTime=hourly.time[forecastIndex],fields=['precipitation','rain','wind_speed_10m','wind_direction_10m','wind_gusts_10m','cloud_cover','temperature_2m','relative_humidity_2m','pressure_msl'],seen={},points=[];
    raw.forEach(function(item,index){if(!item.hourly||typeof item.latitude!=='number'||typeof item.longitude!=='number')return;var key=item.latitude.toFixed(3)+','+item.longitude.toFixed(3);if(seen[key])return;seen[key]=true;var current={};fields.forEach(function(field){current[field]=Array.isArray(item.hourly[field])?item.hourly[field][forecastIndex]:null;});points.push({latitude:item.latitude,longitude:item.longitude,elevation:item.elevation,timezone:item.timezone,units:item.hourly_units,current:current});});
    if(!points.length)throw new Error('No forecast points returned');
    renderForecast(points,stepLat,stepLon,forecastTime);
  }
  function fetchForecast(){
    if(forecastTimer)clearTimeout(forecastTimer);
    if(forecastTimer){clearTimeout(forecastTimer);forecastTimer=null;}if(forecastController){forecastController.abort();forecastController=null;}
    if(!forecastLayersActive()){forecastRequest++;forecastLayer.clearLayers();return;}
    var requestId=++forecastRequest;
    forecastTimer=setTimeout(async function(){try{
      var bounds=map.getBounds(),south=Math.max(-80,bounds.getSouth()),north=Math.min(80,bounds.getNorth()),west=bounds.getWest(),east=bounds.getEast();
      if(east-west>300){west=-180;east=180;}var columns=9,rows=9,stepLat=Math.max(.1,(north-south)/(rows-1)),stepLon=Math.max(.1,(east-west)/(columns-1)),lats=[],lons=[];
      for(var y=0;y<rows;y++)for(var x=0;x<columns;x++){lats.push((south+y*(north-south)/(rows-1)).toFixed(3));var longitude=west+x*(east-west)/(columns-1);lons.push((((longitude+180)%360+360)%360-180).toFixed(3));}
      var cacheKey=[mapLayers.forecastModel,south.toFixed(3),north.toFixed(3),west.toFixed(3),east.toFixed(3)].join(':');
      if(forecastCache&&forecastCache.key===cacheKey&&Date.now()-forecastCache.updatedAt<1800000){showForecast(forecastCache.raw,lats,lons,stepLat,stepLon);return;}
      var endpoint=mapLayers.forecastModel==='gfs'?'https://api.open-meteo.com/v1/gfs':'https://api.open-meteo.com/v1/dwd-icon';var url=endpoint+'?latitude='+lats.join(',')+'&longitude='+lons.join(',')+'&hourly=temperature_2m,precipitation,rain,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,relative_humidity_2m,pressure_msl&forecast_days=3&precipitation_unit=mm&temperature_unit=celsius&wind_speed_unit=kmh&timezone=UTC';
      forecastController=new AbortController();var response=await fetch(url,{signal:forecastController.signal});if(!response.ok)throw new Error('Forecast unavailable');var payload=await response.json();if(requestId!==forecastRequest)return;
      var raw=Array.isArray(payload)?payload:[payload];forecastCache={key:cacheKey,raw:raw,updatedAt:Date.now()};showForecast(raw,lats,lons,stepLat,stepLon);
    }catch(error){if(requestId===forecastRequest){var active=mapLayers.weatherLayers.filter(function(layer){return ['rainForecast','wind','clouds','temperature','humidity','pressure'].indexOf(layer)>=0;});active.forEach(function(layer){reportWeatherError(layer);});}}},550);
  }
  async function fetchCyclones(){if(cycloneLoaded||cycloneLoading||mapLayers.weatherLayers.indexOf('typhoons')<0)return;cycloneLoading=true;try{
    var end=new Date(),start=new Date(Date.now()-30*86400000),fmt=function(d){return d.toISOString().slice(0,10)};
    var url='https://www.gdacs.org/gdacsapi/api/Events/geteventlist/SEARCH?eventlist=TC&fromdate='+fmt(start)+'&todate='+fmt(end);
    var response=await fetch(url);if(!response.ok)throw new Error('Cyclone feed unavailable');var payload=await response.json(), geo=payload.geojson||payload;
    if(geo&&geo.features){cycloneLayer.clearLayers();L.geoJSON(geo,{style:function(feature){var level=String(feature.properties&&feature.properties.alertlevel||'orange').toLowerCase();return {color:level==='red'?'#d32f2f':level==='green'?'#339966':'#ed8b00',weight:feature.geometry&&(/LineString|MultiLineString/.test(feature.geometry.type))?4:2,opacity:.92,fillOpacity:.16};},pointToLayer:function(feature,latlng){var level=String(feature.properties&&feature.properties.alertlevel||'orange').toLowerCase();return L.circleMarker(latlng,{radius:8,color:'#fff',weight:2,fillColor:level==='red'?'#d32f2f':level==='green'?'#339966':'#ed8b00',fillOpacity:1});},onEachFeature:function(feature,layer){var p=feature.properties||{},name=p.name||p.eventname||p.eventname_en||'Tropical cyclone',level=p.alertlevel||'unknown',wind=p.maxwind||p.wind||p.severitydata&&p.severitydata.severity;if(feature.geometry&&feature.geometry.type==='Point')layer.bindTooltip(escapeHtml(name),{direction:'top',offset:[0,-8]});layer.bindPopup('<b>'+escapeHtml(name)+'</b><br>GDACS alert: '+escapeHtml(level)+(wind?'<br>Maximum wind: '+escapeHtml(wind)+' km/h':'')+'<br><small>Forecast and observed event data · GDACS</small>');}}).addTo(cycloneLayer);}
    cycloneLoaded=true;
  }catch(error){reportWeatherError('typhoons');}finally{cycloneLoading=false;}}
  window.updateSentinelMapLayers=function(next){next=next||{};setBaseLayer(next.baseLayer||'street');setDrawingMode(next.drawingMode);var prior=mapLayers.weatherLayers;mapLayers.weatherLayers=Array.isArray(next.weatherLayers)?next.weatherLayers:[];if(next.forecastModel&&next.forecastModel!==mapLayers.forecastModel){mapLayers.forecastModel=next.forecastModel;['rainForecast','wind','clouds','temperature','humidity','pressure'].forEach(function(layer){weatherErrorsSent[layer]=false;});}if(typeof next.forecastHour==='number'&&next.forecastHour!==mapLayers.forecastHour)mapLayers.forecastHour=next.forecastHour;['satelliteLive','satelliteRain','rain','rainForecast','wind','clouds','temperature','humidity','pressure','typhoons'].forEach(function(layer){if(prior.indexOf(layer)<0||mapLayers.weatherLayers.indexOf(layer)<0)weatherErrorsSent[layer]=false;});syncSatelliteLayer(mapLayers.weatherLayers.indexOf('satelliteLive')>=0);syncImergLayer(mapLayers.weatherLayers.indexOf('satelliteRain')>=0);if(prior.indexOf('rain')!==mapLayers.weatherLayers.indexOf('rain'))setRainLayer(mapLayers.weatherLayers.indexOf('rain')>=0);fetchForecast();if(mapLayers.weatherLayers.indexOf('typhoons')>=0){fetchCyclones();if(!cycloneTimer)cycloneTimer=setInterval(function(){cycloneLoaded=false;fetchCyclones();},900000);}else{if(cycloneTimer){clearInterval(cycloneTimer);cycloneTimer=null;}cycloneLayer.clearLayers();cycloneLoaded=false;}};
  setBaseLayer('street');
  window.updateSentinelLocation=function(point){
    if(!point||typeof point.latitude!=='number'||typeof point.longitude!=='number')return;
    currentLocation=[point.latitude,point.longitude];
    var latlng=[point.latitude,point.longitude];
    if(!marker)marker=L.marker(latlng,{icon:L.divIcon({className:'',html:'<div class="sentinel-marker"><span style="background:#1F4E9C"><b>'+markerSymbols.location+'</b></span></div>',iconSize:[34,40],iconAnchor:[17,38],popupAnchor:[0,-34]})}).addTo(map).bindPopup('Your live location');else marker.setLatLng(latlng);
    if(accuracyCircle)map.removeLayer(accuracyCircle);
    if(typeof point.accuracy==='number')accuracyCircle=L.circle(latlng,{radius:point.accuracy,color:'#1F4E9C',weight:1,fillColor:'#1F4E9C',fillOpacity:0.12}).addTo(map);
    if(!hasCenteredOnLocation){map.setView(latlng,13,{animate:false});hasCenteredOnLocation=true;}
  };
  window.centerSentinelOnLocation=function(){if(currentLocation)map.setView(currentLocation,13,{animate:false});};
  window.updateSentinelOverlays=function(items){
    overlayLayer.clearLayers();
    var pointGroups={};
    var singleAndShapeItems=[];
    (items||[]).forEach(function(item){
      if(!item||typeof item.latitude!=='number'||typeof item.longitude!=='number')return;
      var isShape=(item.type==='danger'&&Array.isArray(item.coordinates)&&item.coordinates.length>=3)||((item.type==='route'||item.type==='danger')&&Array.isArray(item.coordinates)&&item.coordinates.length>1)||item.type==='draw-point';
      if(isShape){singleAndShapeItems.push(item);return;}
      var key=item.latitude.toFixed(4)+','+item.longitude.toFixed(4);
      if(!pointGroups[key])pointGroups[key]=[];
      pointGroups[key].push(item);
    });
    var palette={danger:'#2E9B63',distress:'#D32F2F',evacuation:'#1F4E9C',police:'#1769AA',pnp:'#1769AA',fire:'#D64A32',mdrrmo:'#2E7D4F',hospital:'#0E7490',citizen:'#14213D',vulnerable:'#7B4EA3',route:'#1F4E9C','draw-point':'#D32F2F'};
    function itemColor(item){return item.type==='danger'?(item.warningLevel==='red'?'#D32F2F':item.warningLevel==='orange'?'#EF7D22':item.warningLevel==='yellow'?'#E6B422':'#2E9B63'):(palette[item.type]||'#1F4E9C');}
    function itemPopup(item){
      var html='<strong>'+escapeHtml(item.name||'Map item')+'</strong>'+(item.type==='danger'?'<br>Zone status: '+escapeHtml(item.warningLevel&&item.warningLevel!=='green'?item.warningLevel.toUpperCase()+' WARNING':'No active warning'):'')+(item.description?'<br>'+escapeHtml(item.description):'');
      if(item.destinationName)html+='<br>Route to '+escapeHtml(item.destinationName);
      return html;
    }
    singleAndShapeItems.forEach(function(item){
      var color=itemColor(item),popup=itemPopup(item);
      if(item.type==='draw-point'){
        L.marker([item.latitude,item.longitude],{interactive:false,keyboard:false,icon:L.divIcon({className:'',html:'<div class="sentinel-point">'+escapeHtml(item.pointNumber||'o')+'</div>',iconSize:[27,27],iconAnchor:[13,13]})}).addTo(overlayLayer).bindPopup(popup);
      } else if(item.type==='danger'&&Array.isArray(item.coordinates)&&item.coordinates.length>=3){
        L.polygon(item.coordinates.map(function(point){return [point.latitude,point.longitude]}),{color:color,weight:3,dashArray:item.name==='Danger area draft'?'7 7':null,fillColor:color,fillOpacity:item.name==='Danger area draft'?.16:.28,interactive:!mapLayers.drawingMode,bubblingMouseEvents:true}).addTo(overlayLayer).bindPopup(popup);
      } else if((item.type==='route'||item.type==='danger')&&Array.isArray(item.coordinates)&&item.coordinates.length>1){
        L.polyline(item.coordinates.map(function(point){return [point.latitude,point.longitude]}),{color:color,weight:5,opacity:.85,interactive:!mapLayers.drawingMode,bubblingMouseEvents:true}).addTo(overlayLayer).bindPopup(popup);
      }
    });
    Object.keys(pointGroups).forEach(function(key){
      var group=pointGroups[key];
      var lead=group[0];
      var color=itemColor(lead);
      var glyph=markerGlyph(lead.type,color,lead.description,lead.name);
      var badge=group.length>1?'<b class="sentinel-cluster-badge">'+group.length+'</b>':'';
      var icon=L.divIcon({className:'',html:'<div class="sentinel-marker sentinel-marker-'+escapeHtml(lead.type)+'"><span style="background:'+color+'"><b>'+escapeHtml(glyph)+'</b></span>'+badge+'</div>',iconSize:[34,40],iconAnchor:[17,38],popupAnchor:[0,-34]});
      var m=L.marker([lead.latitude,lead.longitude],{interactive:!mapLayers.drawingMode,keyboard:!mapLayers.drawingMode,icon:icon}).addTo(overlayLayer);
      if(group.length===1){
        m.bindPopup(itemPopup(lead));
        if(lead.radiusMeters>0)L.circle([lead.latitude,lead.longitude],{radius:lead.radiusMeters,color:color,weight:1,fillColor:color,fillOpacity:.12,interactive:!mapLayers.drawingMode,bubblingMouseEvents:true}).addTo(overlayLayer);
      } else {
        m.bindPopup(function(){
          var wrap=document.createElement('div');wrap.className='sentinel-group-popup';
          var page=0, perPage=4, selected=0;
          function renderGroup(){
            var pageCount=Math.max(1,Math.ceil(group.length/perPage));
            var start=page*perPage;
            var slice=group.slice(start,start+perPage);
            if(selected<start||selected>=start+slice.length)selected=start;
            var activeItem=group[selected]||group[0];
            wrap.innerHTML='<div class="sentinel-group-head"><span>'+group.length+' at this location</span><span>'+escapeHtml(lead.latitude.toFixed(4))+', '+escapeHtml(lead.longitude.toFixed(4))+'</span></div><div class="sentinel-tabs"></div><div class="sentinel-tab-panel">'+itemPopup(activeItem)+'</div>'+(pageCount>1?'<div class="sentinel-tab-pager"><button type="button" data-dir="-1"'+(page<=0?' disabled':'')+'>Prev</button><span>Page '+(page+1)+' / '+pageCount+'</span><button type="button" data-dir="1"'+(page>=pageCount-1?' disabled':'')+'>Next</button></div>':'');
            var tabsEl=wrap.querySelector('.sentinel-tabs');
            slice.forEach(function(it,idx){
              var globalIdx=start+idx;
              var btn=document.createElement('button');btn.type='button';
              btn.className='sentinel-tab'+(globalIdx===selected?' active':'');
              btn.textContent=it.name||('Person '+(globalIdx+1));
              btn.addEventListener('click',function(ev){ev.stopPropagation();selected=globalIdx;renderGroup();});
              tabsEl.appendChild(btn);
            });
            wrap.querySelectorAll('.sentinel-tab-pager button').forEach(function(btn){
              btn.addEventListener('click',function(ev){ev.stopPropagation();page=Math.max(0,Math.min(pageCount-1,page+Number(btn.getAttribute('data-dir'))));selected=page*perPage;renderGroup();});
            });
          }
          renderGroup();
          return wrap;
        },{maxWidth:290});
      }
    });
    if(items&&items.length&& !marker){
      var points=items.filter(function(item){return item&&typeof item.latitude==='number'&&typeof item.longitude==='number'}).map(function(item){return [item.latitude,item.longitude]});
      if(points.length)map.fitBounds(points,{padding:[24,24],maxZoom:8});
    }
  };
  function markerGlyph(type,color,description,name){
    if(type==='vulnerable'){
      var label=(String(description||'')+' '+String(name||'')).toLowerCase();
      if(label.indexOf('pregnan')>=0)return markerSymbols.vulnerablePregnant||markerSymbols.vulnerable;
      if(label.indexOf('child')>=0||label.indexOf('infant')>=0)return markerSymbols.vulnerableChild||markerSymbols.vulnerable;
      if(label.indexOf('disabil')>=0||label.indexOf('pwd')>=0||label.indexOf('mobil')>=0)return markerSymbols.vulnerableDisability||markerSymbols.vulnerable;
      if(label.indexOf('senior')>=0||label.indexOf('older')>=0||label.indexOf('elder')>=0)return markerSymbols.vulnerableOlderAdult||markerSymbols.vulnerable;
      if(label.indexOf('medical')>=0||label.indexOf('health')>=0)return markerSymbols.vulnerableMedical||markerSymbols.vulnerable;
    }
    return markerSymbols[type]||markerSymbols.location;
  }
  function escapeHtml(value){return String(value).replace(/[&<>\"']/g,function(character){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[character]})}
  window.addEventListener('message',function(event){
    var message=event.data;
    if(message&&message.type==='sentinel-center-location')window.centerSentinelOnLocation();
    if(message&&message.type==='sentinel-location'&&message.point){
      try{window.updateSentinelLocation(JSON.parse(message.point));}catch(error){}
    }
    if(message&&message.type==='sentinel-overlays'&&message.overlays){
      try{window.updateSentinelOverlays(JSON.parse(message.overlays));}catch(error){}
    }
    if(message&&message.type==='sentinel-map-layers')window.updateSentinelMapLayers(message);
  });
  map.on('click',function(event){
    var point={latitude:event.latlng.lat,longitude:event.latlng.lng};
    if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify({type:'sentinel-map-click',point:point}));
    else window.parent.postMessage({type:'sentinel-map-click',point:point},'*');
  });
  map.on('moveend',fetchForecast);
  setTimeout(function(){map.invalidateSize();},250);
  send('sentinel-map-ready');
})();
</script></body></html>`;
}
