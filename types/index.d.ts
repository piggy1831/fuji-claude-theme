// What the Fuji theme keeps between redraws: the latest burst in the Fuji garden panel.
export type GardenKind = 'sakura' | 'sushi' | 'kimono' | 'surprise'
export type GardenBurst = { id: number; kind: GardenKind }

declare module 'claude-code' {
  interface PluginState {
    'fuji-serenity': {
      garden: Shaped<GardenBurst | null>
    }
  }
}
