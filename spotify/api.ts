import { getSpotifyToken, refreshSpotifyToken } from '../auth/spotify';

const API_BASE = 'https://api.spotify.com/v1';

// Wrapper para chamadas autenticadas
async function spotifyFetch(endpoint: string, options: RequestInit = {}) {
  const token = getSpotifyToken();
  if (!token) {
    token = await refreshSpotifyToken();
    if (!token) throw new Error('Não autenticado no Spotify');
  }
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(`Spotify API ${response.status}: ${JSON.stringify(err)}`);
  }

  // Alguns endpoints retornam 201/204 sem body
  if (response.status === 204) return null;
  return response.json();
}

// Pega as músicas mais ouvidas do usuário (últimos 6 meses)
export async function getTopTracks(limit = 30) {
  const data = await spotifyFetch(
    `/me/top/tracks?limit=${limit}&time_range=medium_term`
  );
  return data.items.map(mapSpotifyTrack);
}

// Busca por gênero/artista (texto livre)
export async function searchTracks(query: string, limit = 30) {
  const encoded = encodeURIComponent(query);
  const data = await spotifyFetch(
    `/search?q=${encoded}&type=track&limit=${limit}`
  );
  return data.tracks.items.map(mapSpotifyTrack);
}

// Converte resposta do Spotify para nosso tipo Track
function mapSpotifyTrack(item: any) {
  return {
    id: item.id,
    title: item.name,
    artist: item.artists.map((a: any) => a.name).join(', '),
    durationMs: item.duration_ms,
    uri: item.uri, // já vem como "spotify:track:xxx"
    source: 'spotify' as const,
  };
}

// Pega o ID do usuário logado (necessário para criar playlist)
export async function getCurrentUserId(): Promise<string> {
  const data = await spotifyFetch('/me');
  return data.id;
}

// Cria playlist vazia
export async function createPlaylist(name: string, description = ''): Promise<string> {
  const userId = await getCurrentUserId();
  const data = await spotifyFetch('/me/playlists', {
    method: 'POST',
    body: JSON.stringify({
      name,
      description,
      public: false, // playlist privada por padrão
    }),
  });
  return data.id; // ID da playlist criada
}

// Adiciona faixas (máximo 100 por chamada)
export async function addTracksToPlaylist(
  playlistId: string,
  trackUris: string[]
): Promise<void> {
  // Chunk de 100 em 100 (limite da API)
  for (let i = 0; i < trackUris.length; i += 100) {
    const chunk = trackUris.slice(i, i + 100);
    await spotifyFetch(`/playlists/${playlistId}/items`, {
      method: 'POST',
      body: JSON.stringify({ uris: chunk }),
    });
  }
}

export async function getTopArtists(limit = 10) {
  const data = await spotifyFetch(
    `/me/top/artists?limit=${limit}&time_range=medium_term`
  );
  return data.items.map((a: any) => ({
    id: a.id,
    name: a.name,
    genres: a.genres as string[],
  }));
}