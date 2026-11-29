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
      // The motion test: 0 off, 1 interactive drawing, 2 image drawing.
      motionTest: Shaped<number>
    }
  }
}
