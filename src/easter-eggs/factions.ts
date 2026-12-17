import { Permission, Role } from '../authorization/permissions.js';
import type { Episode } from './saga.js';

export type Faction = 'sith' | 'jedi';

/**
 * Qué permiso habilita cada facción. El orden es la precedencia: si alguien
 * tiene los dos permisos, gana el primero (the dark side is stronger).
 */
export const FACTION_PERMISSIONS: readonly [Faction, Permission][] = [
  ['sith', Permission.MoviesSithCommentary],
  ['jedi', Permission.MoviesJediCommentary],
];

export function factionFor(
  permissions: ReadonlySet<string>,
): Faction | undefined {
  return FACTION_PERMISSIONS.find(([, permission]) =>
    permissions.has(permission),
  )?.[0];
}

export const COMMENTARY: Record<Faction, Record<Episode, string>> = {
  jedi: {
    1: 'A boy strong with the Force, we found. Trained, he should not have been... trained, he was.',
    2: 'Begun, the Clone War has. Noticed, the Jedi Council had not.',
    3: 'Order 66. A bad day for the Order, it was. Hide on Dagobah, I did.',
    4: 'One farm boy, two droids and a single well-aimed torpedo. Use the Force, he did.',
    5: 'Do. Or do not. There is no try. Lifted an X-wing out of a swamp, a Jedi did.',
    6: 'Good in him, there still was. Redeemed, the Chosen One was. Balance, at last.',
    7: 'Strong with the Force, the girl is. Familiar, the plot feels. Not bad... just not quite the same.',
    8: 'Burned the sacred texts, I did. Page-turners, they were not. Learn from failure, we must.',
    9: '"Somehow Palpatine returned." Explain it, even the Force cannot. Hmm.',
  },
  sith: {
    1: 'Everything proceeds as I have foreseen: a Senate, a blockade and a very gullible Jedi Council.',
    2: "I don't like sand. I do like a secret clone army ordered in my name, though.",
    3: 'The dark side is a pathway to many abilities some consider to be unnatural. Also: never duel on lava without the high ground.',
    4: 'A battle station the size of a moon, undone by a two-meter exhaust port. Interns designed that one.',
    5: 'I am your father. Best plot twist in the galaxy, and I delivered it myself.',
    6: 'Thrown down a reactor shaft by my own apprentice. Disappointing. The Ewoks, I admit, were a tactical surprise.',
    7: 'Starkiller Base: a bigger Death Star. The First Order learned nothing from the Empire. Not bad, just not quite the same.',
    8: "Snoke, cut in half in his own throne room. Bold. Cinematic. Still not George's galaxy.",
    9: 'Somehow Palpatine returned. Even the dark side has limits to what it can explain.',
  },
};

/** Usuarios del seed: contraseñas públicas a propósito, están en el README. */
export const FORCE_USERS: readonly {
  email: string;
  password: string;
  role: Role;
}[] = [
  { email: 'luke@skywalker.com', password: 'IAmAJedi1!', role: Role.Jedi },
  { email: 'yoda@dagobah.com', password: 'DoOrDoNot1!', role: Role.Jedi },
  { email: 'anakin@skywalker.com', password: 'IHateSand1!', role: Role.Sith },
];
