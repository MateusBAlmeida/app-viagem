import './style.css';
import {Map, View} from 'ol';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import LineString from 'ol/geom/LineString';
import { fromLonLat } from 'ol/proj'; // Ou use transform, se preferir
import { Style, Stroke } from 'ol/style';
import { montarPlaylist } from './src/playlist';
import type { Track } from './src/types';

const map = new Map({
  target: 'map',
  layers: [
    new TileLayer({
      source: new OSM()
    })
  ],
  view: new View({
    center: [0, 0],
    zoom: 2
  })
});

const routeSource = new VectorSource();
const routeLayer = new VectorLayer({
  source: routeSource,
  style: new Style({
    stroke: new Stroke({
      color: '#2563eb', // Azul
      width: 5,
    }),
  }),
});

map.addLayer(routeLayer);

// Coordenadas de exemplo: São Paulo (lon, lat) -> Rio de Janeiro (lon, lat)
// Lembre-se: OSRM espera LONGETUDE, LATITUDE nesta ordem.
const start: [number, number] = [-46.6333, -23.5505]; // São Paulo
const end: [number, number] = [-43.1729, -22.9068];   // Rio de Janeiro

async function calcularEDesenharRota(start: [number, number], end: [number, number]) {
  const url = `https://router.project-osrm.org/route/v1/driving/${start[0]},${start[1]};${end[0]},${end[1]}?overview=full&geometries=geojson`;

  try {
    const response = await fetch(url);
    const data = await response.json();

    if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
      console.error('Nenhuma rota encontrada.');
      return;
    }

    const route = data.routes[0];
    
    // 🎯 AQUI está a duração que você vai usar para a playlist:
    const durationSeconds = route.duration;
    const durationMinutes = Math.round(durationSeconds / 60);
    console.log(`Duração da viagem: ${durationMinutes} minutos`);

    // A geometria vem em GeoJSON (EPSG:4326)
    const coordinates = route.geometry.coordinates; // Array de [lon, lat]

    // Converter cada coordenada para EPSG:3857 usando fromLonLat
    // (fromLonLat aceita [lon, lat] e retorna [x, y] em 3857)
    const projectedCoordinates = coordinates.map((coord: [number, number]) => 
      fromLonLat(coord)
    );

    // Criar a feature e adicionar à fonte
    const routeFeature = new Feature({
      geometry: new LineString(projectedCoordinates),
    });

    routeSource.clear(); // Limpa rotas anteriores
    routeSource.addFeature(routeFeature);

    // Ajustar o zoom do mapa para mostrar a rota inteira
    map.getView().fit(routeFeature.getGeometry()!.getExtent(), {
      padding: [50, 50, 50, 50],
      maxZoom: 12,
    });

    return route; // Retorna os dados para usar na playlist depois

  } catch (error) {
    console.error('Erro ao buscar rota no OSRM:', error);
  }
}

// Chamar a função
let route = await calcularEDesenharRota(start, end);

const duracaoViagemMin = Math.ceil(route.duration / 60);

// Mock temporário
const mockTracks: Track[] = Array.from({ length: 30 }, (_, i) => ({
  id: `mock-${i}`,
  title: `Música ${i + 1}`,
  artist: `Artista ${i % 5}`,
  durationMs: (Math.random() * 120 + 150) * 1000,
  uri: `mock:track:${i}`,
  source: 'spotify',
}));

const playlist = montarPlaylist(mockTracks, duracaoViagemMin, 'Viagem Teste');
console.log('🎵 Playlist:', playlist);