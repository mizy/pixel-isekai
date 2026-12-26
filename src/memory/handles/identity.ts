// The token ties a slot to one pool and one arena generation.
export type Handle = Readonly<{ pool: symbol; slot: number; generation: number }>;
