import { z } from 'zod';

/** Forma esperada de `GET /films`. Solo se validan los campos que se usan. */
export const swapiFilmsResponseSchema = z.object({
  result: z
    .array(
      z.object({
        uid: z.string().min(1),
        properties: z.object({
          title: z.string().min(1),
          episode_id: z.number().int().positive().nullable(),
          director: z.string().min(1),
          producer: z.string().min(1),
          release_date: z.iso.date(),
          opening_crawl: z.string().nullable().optional(),
        }),
      }),
    )
    .min(1),
});

export type SwapiFilmsResponse = z.infer<typeof swapiFilmsResponseSchema>;
