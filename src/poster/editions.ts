/** Краски плаката. Издание одно, ночное: светлое и красное выглядели слабее. */
export interface Edition {
  /** Лист, круг неба, краска, акцент. */
  sheet: string; disc: string; ink: string; accent: string; horses: string; milky: number;
}
export const NIGHT: Edition = { sheet: '#101B46', disc: '#0A1233', ink: '#F6F1E4', accent: '#E9705C', horses: '#F2C98A', milky: 0.5 };
