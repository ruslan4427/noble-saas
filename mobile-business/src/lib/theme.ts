export * from '@core/theme'

/** One spacing rhythm for every screen: screen edge 16, inside a card 20 (Card's own padding), 16 between
 * sections and cards, 12 between rows in a card, 8 between a label and its field. */
export const layout = { screen: 16, card: 20, section: 16, row: 12, field: 8 } as const
