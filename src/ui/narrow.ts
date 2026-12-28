// Whether the screen is the one-column one. The same width is in styles.css.

export const isNarrow = (): boolean => window.matchMedia('(max-width: 47.99rem)').matches
