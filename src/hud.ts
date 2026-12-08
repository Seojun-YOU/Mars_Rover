export const FUEL_BLOCKS = 12

export function filledBlocks(fuel: number): number {
  return Math.ceil((fuel * FUEL_BLOCKS) / 100)
}
