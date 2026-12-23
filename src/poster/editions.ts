export type EditionId = 'night' | 'snow' | 'cinnabar';
export interface Edition {
  id: EditionId;
  /** Лист, круг неба, краска, акцент. */
  sheet: string; disc: string; ink: string; accent: string; horses: string; milky: number;
}
export const EDITIONS: Record<EditionId, Edition> = {
  night: { id: 'night', sheet: '#101B46', disc: '#0A1233', ink: '#F6F1E4', accent: '#E9705C', horses: '#F2C98A', milky: 0.5 },
  snow: { id: 'snow', sheet: '#F5F7F9', disc: '#FFFFFF', ink: '#16224F', accent: '#C4252A', horses: '#16224F', milky: 0.42 },
  cinnabar: { id: 'cinnabar', sheet: '#A8231C', disc: '#8C1712', ink: '#FBEFD9', accent: '#F2C98A', horses: '#FBEFD9', milky: 0.5 },
};
