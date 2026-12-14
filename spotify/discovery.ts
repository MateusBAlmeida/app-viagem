import { getTopArtists, getTopTracks, searchTracks } from './api';
import type { Track } from '../src/types';

interface DiscoveryOptions {
  seedArtistsCount?: number; // quantos artistas favoritos usar como semente
  tracksPerArtist?: number;  // quantas músicas buscar por artista
}

export async function discoverNewTracks(
  options: DiscoveryOptions = {}
): Promise<Track[]> {
  const { seedArtistsCount = 5, tracksPerArtist = 10 } = options;

  // 1. Artistas favoritos do usuário
  const topArtists = await getTopArtists(seedArtistsCount * 2);

  // 2. Músicas que o usuário já ouve (para filtrar)
  const heardTracks = await getTopTracks(50);
  const heardIds = new Set(heardTracks.map((t) => t.id));

  const discovered: Track[] = [];
  const seenIds = new Set<string>();

  // 3. Para cada artista favorito, buscar músicas dele
  for (const artist of topArtists.slice(0, seedArtistsCount)) {
    // Busca com filtro de artista
    const tracks = await searchTracks(`artist:"${artist.name}"`, tracksPerArtist);

    for (const track of tracks) {
      // Filtra: não repetida, não já ouvida
      if (!seenIds.has(track.id) && !heardIds.has(track.id)) {
        seenIds.add(track.id);
        discovered.push(track);
      }
    }

    // Pequeno delay para respeitar rate limit do Spotify
    await new Promise((r) => setTimeout(r, 100));
  }

  return discovered;
}