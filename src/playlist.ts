import type { Track, Playlist } from './types';

const DURACAO_MEDIA_MUSICA_MIN = 3.5;

export function montarPlaylist(
  tracks: Track[],
  duracaoAlvoMin: number,
  nomePlaylist: string
): Playlist {
  const alvoMs = duracaoAlvoMin * 60 * 1000;
  const selecionadas: Track[] = [];
  let totalMs = 0;

  for (const track of tracks) {
    if (totalMs >= alvoMs) break;
    if (totalMs + track.durationMs > alvoMs * 1.15) continue;
    selecionadas.push(track);
    totalMs += track.durationMs;
  }

  return {
    name: nomePlaylist,
    tracks: selecionadas,
    totalDurationMs: totalMs,
    targetDurationMin: duracaoAlvoMin,
  };
}