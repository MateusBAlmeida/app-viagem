const CLIENT_ID = import.meta.env.VITE_CLIENT_ID;
const REDIRECT_URI = import.meta.env.VITE_REDIRECT_URI;
const SCOPES = [
  'playlist-modify-public',
  'playlist-modify-private',
  'user-read-private',
  'user-top-read', // para ler as músicas mais ouvidas
].join(' ');

// Gera string aleatória para o code_verifier
function generateRandomString(length: number): string {
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const values = crypto.getRandomValues(new Uint8Array(length));
  return values.reduce((acc, x) => acc + possible[x % possible.length], '');
}

// SHA-256 + base64url (padrão PKCE)
async function sha256(plain: string): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return crypto.subtle.digest('SHA-256', data);
}

function base64urlEncode(input: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(input)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

// 1. Inicia o login
export async function loginSpotify(): Promise<void> {
  const verifier = generateRandomString(64);
  const challenge = base64urlEncode(await sha256(verifier));

  // Guarda o verifier para usar depois do redirect
  localStorage.setItem('spotify_code_verifier', verifier);

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

// 2. Troca o code pelo token (chamado no retorno do redirect)
export async function handleSpotifyCallback(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const error = params.get('error');

  if (error) {
    console.error('Erro no login Spotify:', error);
    return false;
  }
  if (!code) return false; // não é callback, é acesso normal

  const verifier = localStorage.getItem('spotify_code_verifier');
  if (!verifier) {
    console.error('Code verifier não encontrado');
    return false;
  }

  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: 'authorization_code',
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
  });

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const data = await response.json();

  if (!response.ok) {
    console.error('Erro ao obter token:', data);
    return false;
  }

  // Salva token + expiração
  localStorage.setItem('spotify_access_token', data.access_token);
  localStorage.setItem(
    'spotify_expires_at',
    String(Date.now() + data.expires_in * 1000)
  );
  if (data.refresh_token) {
    localStorage.setItem('spotify_refresh_token', data.refresh_token);
  }

  // Limpa a URL (remove ?code=...)
  window.history.replaceState({}, document.title, '/');
  return true;
}

// 3. Verifica se já tem token válido
export function getSpotifyToken(): string | null {
  const token = localStorage.getItem('spotify_access_token');
  const expiresAt = Number(localStorage.getItem('spotify_expires_at') || 0);
  if (!token || Date.now() > expiresAt - 60000) return null; // margem de 1 min
  return token;
}

export function logoutSpotify(): void {
  localStorage.removeItem('spotify_access_token');
  localStorage.removeItem('spotify_expires_at');
  localStorage.removeItem('spotify_refresh_token');
  localStorage.removeItem('spotify_code_verifier');
}

export async function refreshSpotifyToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem('spotify_refresh_token');
  if (!refreshToken) return null;

  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) return null;

  const data = await response.json();
  localStorage.setItem('spotify_access_token', data.access_token);
  localStorage.setItem(
    'spotify_expires_at',
    String(Date.now() + data.expires_in * 1000)
  );
  if (data.refresh_token) {
    localStorage.setItem('spotify_refresh_token', data.refresh_token);
  }
  return data.access_token;
}