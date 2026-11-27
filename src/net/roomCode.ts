/** Room codes: five characters without look-alikes (no 0/O, 1/I), e.g. "K7QPX". */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
const CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;

export function randomRoomCode() {
  const bytes = new Uint8Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Tidies what a player typed or pasted (a code or a whole invite link); null if it isn't one. */
export function normalizeRoomCode(input: string): string | null {
  const fromLink = /[?&]room=([^&#]+)/.exec(input);
  const raw = (fromLink ? decodeURIComponent(fromLink[1]) : input).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return CODE_RE.test(raw) ? raw : null;
}

export function inviteLink(code: string) {
  const url = new URL(window.location.href);
  url.search = `?room=${code}`;
  url.hash = '';
  return url.toString();
}
