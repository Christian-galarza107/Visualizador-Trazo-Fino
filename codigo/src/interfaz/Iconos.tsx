const t = {
  deshacer: 'M9 7 5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2', rehacer: 'm15 7 4 4-4 4M19 11h-9a5 5 0 0 0 0 10h2',
  menu: 'M4 8h16M4 16h16', cerrar: 'M6 6l12 12M18 6 6 18', sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  ocaso: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M5 9l1.800 1.800M19 9l-1.800 1.800M8 21.500h8',
  luna: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.500 10.500Z', cota: 'M3 12h18M3 8v8M21 8v8', flecha: 'M5 12h14M13 6l6 6-6 6', mas: 'M12 5v14M5 12h14', bajar: 'm6 9 6 6 6-6', menos: 'M5 12h14', atras: 'M19 12H5M11 6l-6 6 6 6', play: 'M8 5v14l11-7Z', pausa: 'M9 5v14M15 5v14',
  reiniciar: 'M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500', giro: 'M4 12c0-2 3.600-3.500 8-3.500s8 1.500 8 3.500-3.600 3.500-8 3.500M14.500 13l-2.700 2.500 2.700 2.500', ajustes: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.500v5M9 13.500v5',
  presentar: 'M4 5h16v11H4zM10 8.200v4.600l3.800-2.300ZM9 20h6',
} as const;
export function Icono({ de }: { de: keyof typeof t }) {
  return <svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={t[de]} /></svg>;
}
