export interface Track {
  id: string;
  title: string;
  artist: string;
  durationMs: number;
  uri: string;
  source: 'spotify' | 'ytmusic';
}

export interface Playlist {
  name: string;
  tracks: Track[];
  totalDurationMs: number;
  targetDurationMin: number;
}