export type PanelInput = Readonly<{
  pressed: (key: string) => boolean;
  click?: Readonly<{ x: number; y: number }> | null;
}>;
