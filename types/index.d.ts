// What the Fuji theme keeps between redraws: the latest burst on the backdrop, and the
// latest burst in the Fuji garden panel.
export type Burst = { id: number; x: number; y: number }
export type GardenKind = 'sakura' | 'sushi' | 'kimono' | 'surprise'
export type GardenBurst = { id: number; kind: GardenKind }

declare module 'claude-code' {
  interface PluginState {
    'fuji-serenity': {
      burst: Shaped<Burst | null>
      garden: Shaped<GardenBurst | null>
      // The motion test: 0 off, 1 full Fuji in one drawing, 2 Fuji with branches and clouds
      // still, 3 the moving sun in two layers.
      motionTest: Shaped<number>
    }
  }
}
