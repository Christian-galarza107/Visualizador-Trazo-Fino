/** ¿La página está en una dirección que otra persona pueda abrir? Un archivo local o un servidor propio, no. */
export function direccionPublica(u: { protocol: string; hostname: string }): boolean {
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h.includes('.') || /\.(local|localhost|internal|lan|home|test)$/.test(h)) return false; // también descarta IPv6
  return !/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(h);
}
