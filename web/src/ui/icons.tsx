const P = {
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></>, locate: <path d="m20 4-7 17-2.5-7.5L3 11z" />, layers: <path d="m12 4 9 5-9 5-9-5zM3 14l9 5 9-5" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.5-3.5L3 10M3 5v5h5M4 13a8 8 0 0 0 14.5 3.5L21 14M21 19v-5h-5" />, close: <path d="m6 6 12 12M18 6 6 18" />, undo: <path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6v1" />,
  play: <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />, pause: <path d="M7 5h4v14H7zM14 5h4v14h-4z" fill="currentColor" stroke="none" />,
};
export const Icon = ({ n }: { n: keyof typeof P }) => <svg viewBox="0 0 24 24" aria-hidden="true">{P[n]}</svg>;
