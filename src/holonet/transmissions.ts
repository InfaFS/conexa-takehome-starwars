/** Transmisiones de HoloNet: se loguean al arrancar y periódicamente. */
export type Era = 'original-trilogy' | 'prequels' | 'disney-era';

export interface Channel {
  label: string;
  /** Expresión cron (UTC). */
  cron: string;
  lines: readonly string[];
}

export const CHANNELS: Record<Era, Channel> = {
  'original-trilogy': {
    label: 'Original trilogy',
    cron: '*/15 * * * *',
    lines: [
      'Episode IV: a farm boy, an old wizard and a smuggler walk into a cantina. The rest is history.',
      'Episode V: the Empire strikes back, and so does the best plot twist in cinema.',
      'Episode VI: a second Death Star, and the Empire still did not cover the weak spot.',
      'Reminder from the archives: Han shot first.',
      'Fun fact: Chewbacca never got a medal at Yavin. HoloNet is still waiting for an explanation.',
    ],
  },
  prequels: {
    label: 'Prequels',
    cron: '*/20 * * * *',
    lines: [
      'Episode I: the taxation of trade routes has never been this epic.',
      'Episode II: a love story, a clone army and a strong opinion about sand.',
      'Episode III: the high ground turned out to be decisive.',
      'Hello there.',
      'Breaking: Senate confirms it is, in fact, the Senate.',
    ],
  },
  'disney-era': {
    label: 'Disney era',
    cron: '0 * * * *',
    lines: [
      'Episode VII: a desert planet, a droid with secret plans and a bigger Death Star. Not bad... just not quite the same.',
      "Episode VIII: bold choices and green milk. Beautiful to look at, but it is not George's galaxy.",
      'Episode IX: "Somehow Palpatine returned." Somehow.',
      'HoloNet editorial: the Disney era looks great, but the original magic is hard to bottle.',
      'Survey: 9 out of 10 Wookiees prefer the original trilogy. The tenth one was eating a porg.',
    ],
  },
};
