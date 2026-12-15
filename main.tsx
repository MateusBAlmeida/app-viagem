import './style.css';
import { Map, View } from 'ol';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import LineString from 'ol/geom/LineString';
import { fromLonLat, transform } from 'ol/proj'; // Ou use transform, se preferir
import { Style, Stroke } from 'ol/style';
import { montarPlaylist } from './src/playlist';
import type { Track } from './src/types';
import { loginSpotify, handleSpotifyCallback, getSpotifyToken } from './auth/spotify';
import { getTopTracks, createPlaylist, addTracksToPlaylist } from './spotify/api';
import { discoverNewTracks } from './spotify/discovery';

async function geocodeAddress(address: string): Promise<[number, number] | null> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'MeuAppViagem/1.0' } // Nominatim recomenda identificar a aplicação
  });
  const data = await response.json();
  if (data.length === 0) return null;
  // Nominatim retorna lat, lon em formato string, e a ordem é [lon, lat] para o OSRM
  return [parseFloat(data[0].lon), parseFloat(data[0].lat)];
}

async function calcularRotaComParadas(
  partida: [number, number],
  paradas: [number, number][],
  chegada: [number, number]
) {
  // Montar todos os pontos em ordem: partida → paradas → chegada
  const todosPontos = [partida, ...paradas, chegada];
  const coordString = todosPontos.map(c => `${c[0]},${c[1]}`).join(';');
  
  const url = `https://router.project-osrm.org/route/v1/driving/${coordString}?overview=full&geometries=geojson`;
  
  const response = await fetch(url);
  const data = await response.json();
  const route = data.routes[0];
  
  // route.duration é a duração total (incluindo todas as paradas)
  return route;
}

// Executa o callback se estiver voltando do Spotify
handleSpotifyCallback().then((loggedIn) => {
  if (loggedIn) console.log('✅ Logado no Spotify!');
});

// Botão de login (adapte ao seu HTML)
const btnLogin = document.createElement('button');
btnLogin.textContent = 'Login com Spotify';
btnLogin.onclick = () => loginSpotify();
btnLogin.style.position = 'absolute';
btnLogin.style.bottom = '10px';
btnLogin.style.left = '10px';
btnLogin.style.zIndex = '1000';
document.body.appendChild(btnLogin);

// const btnAddParada = document.getElementById('add-parada');
// btnAddParada?.addEventListener('click', () => {
//   const container = document.getElementById('paradas-container')!;
//   const input = document.createElement('input');
//   input.type = 'text';
//   input.className = 'parada-input';
//   input.placeholder = 'Endereço da parada';
//   container.appendChild(input);
// });
// btnAddParada.style.position = 'absolute';
// btnAddParada.style.top = '90px';
// btnAddParada.style.left = '10px';

const map = new Map({
  target: 'map',
  layers: [
    new TileLayer({
      source: new OSM(),
      //className: 'dark-osm-base', // Adiciona a classe para o tema escuro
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


// Calcular rota
let btnCalcular = document.getElementById('calcular');
btnCalcular?.addEventListener('click', async () => {
  const partidaAddr = (document.getElementById('partida') as HTMLInputElement).value;
  const chegadaAddr = (document.getElementById('chegada') as HTMLInputElement).value;
  const paradasAddrs = Array.from(document.querySelectorAll('.parada-input'))
    .map((el: any) => el.value)
    .filter(Boolean);

  // Converter endereços em coordenadas uma por uma (com intervalo)
  const partida = await geocodeAddress(partidaAddr);
  const chegada = await geocodeAddress(chegadaAddr);
  const paradas: [number, number][] = [];
  for (const addr of paradasAddrs) {
    await new Promise(r => setTimeout(r, 1100)); // respeitar limite de 1 req/s
    const coord = await geocodeAddress(addr);
    if (coord) paradas.push(coord);
  }

  if (!partida || !chegada) {
    alert('Não foi possível encontrar o endereço de partida ou chegada');
    return;
  }

  // Chamar OSRM para calcular a rota
  const route = await calcularEDesenharRota(partida, chegada);
  duracaoViagemMin = Math.ceil(route.duration / 60);
});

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
//let route = await calcularEDesenharRota(start, end);

let duracaoViagemMin = 0;

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function exportarPlaylistDescobrimento(duracaoViagemMin: number) {
  try {
    // 1. Descobre músicas novas com base nos artistas favoritos
    let pool = await discoverNewTracks({ seedArtistsCount: 5, tracksPerArtist: 10 });

    // 2. Fallback: se não achou o suficiente, completa com as top tracks
    if (pool.length < 15) {
      console.warn('Poucas descobertas, completando com top tracks');
      const topTracks = await getTopTracks(30);
      const seenIds = new Set(pool.map((t) => t.id));
      pool = [...pool, ...topTracks.filter((t) => !seenIds.has(t.id))];
    }

    // 3. Embaralha e monta a playlist
    const playlist = montarPlaylist(
      shuffleArray(pool),
      duracaoViagemMin,
      'Descobertas da Viagem'
    );

    if (playlist.tracks.length === 0) {
      alert('Não há músicas suficientes.');
      return;
    }

    // 4. Cria no Spotify
    const playlistId = await createPlaylist(
      playlist.name,
      `Músicas novas de artistas que você curte, para uma viagem de ${duracaoViagemMin} min.`
    );
    await addTracksToPlaylist(playlistId, playlist.tracks.map((t) => t.uri));

    console.log(`✅ Playlist com ${playlist.tracks.length} descobertas criada!`);
    window.open(`https://open.spotify.com/playlist/${playlistId}`, '_blank');
  } catch (err) {
    console.error('Erro ao exportar:', err);
  }
}

const btnExport = document.createElement('button');
btnExport.textContent = 'Exportar Playlist de Descobertas';
btnExport.onclick = () => {
  const token = getSpotifyToken();
  if (!token) {
    alert('Você precisa logar no Spotify primeiro!');
    return;
  }
  exportarPlaylistDescobrimento(duracaoViagemMin);
};
btnExport.style.position = 'absolute';
btnExport.style.bottom = '50px';
btnExport.style.left = '10px';
document.body.appendChild(btnExport);