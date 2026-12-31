export type Point = [number, number]
export type Part = {
  id: string
  path: string
  pivot: Point
  license: string
  slot?: 'weapon'
  sockets?: { tip: Point; grip: Point }
}
export type Clip = {
  duration: number
  tracks: Record<string, Point[]>
  events?: { name: string; tick: number; expected?: number }[]
  locks?: [string, number, number, number, number][]
}
export type Input = {
  template: 'traveler' | 'knight' | 'mira' | 'drop'
  parts: Part[]
  clips: Record<string, Clip>
}
export type Operation =
  | { op: 'equip'; part: string }
  | { op: 'key'; clip: string; track: string; tick: number; value: number }
  | { op: 'parent'; bone: string; parent: string | null }
  | { op: 'weights'; part: string; vertex: number; value: Record<string, number> }
export type Mode = 'A' | 'B' | 'C' | 'D'
export type Options = {
  project?: string
  root?: string
  input?: Input
  base?: number
  ops?: Operation[]
  revision?: number
  out?: string
  format?: 'web' | 'runtime' | 'atlas' | 'frames' | 'mp4'
  clip?: string
  mode?: Mode
  signal?: AbortSignal
  onFrame?: (index: number) => void
}
export type Result = {
  ok: boolean
  code: string
  revision?: number
  artifacts: string[]
  issues: {
    operation?: number
    part?: string
    clip?: string
    tick?: number
    [key: string]: unknown
  }[]
  data?: unknown
}
export function command(
  action:
    'schema' | 'new' | 'inspect' | 'bind' | 'apply' | 'undo' | 'validate' | 'render' | 'export',
  options?: Options
): Promise<Result>
export type Pose = {
  points: Record<string, Point>
  bones: Record<string, [number, number, number]>
  layers: unknown[]
  errors: unknown[]
}
export function sample(project: unknown, clip: string, tick: number, mode?: Mode): Pose
export function draw(
  ctx: unknown,
  project: unknown,
  images: Record<string, unknown>,
  pose: Pose
): void
export function review(project: unknown): {
  issues: Result['issues']
  metrics: Record<string, number>
}

/** Sets contain decoded images. A partial set must supply every member of each included slot. */
export function createWardrobe<T extends { width: number; height: number }>(
  rig: { parts: readonly { id: string; width: number; height: number }[] },
  sets: Readonly<Record<string, Readonly<Record<string, T>>>>,
  slots: Readonly<Record<string, readonly string[]>>,
  base?: string
): (selection?: Readonly<Record<string, string>>) => Record<string, T>
