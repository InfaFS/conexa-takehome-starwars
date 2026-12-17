import type { AppConfigService } from '../config/app-config.service.js';
import { MoviesSourceError } from '../movies-sync/movies-source.js';
import { SwapiClient } from './swapi.client.js';

const config = {
  get: (key: string) =>
    ({
      SWAPI_BASE_URL: 'https://swapi.test/api/',
      SWAPI_TIMEOUT_MS: 1000,
      SWAPI_RETRIES: 2,
    })[key],
} as unknown as AppConfigService;

const film = {
  uid: '1',
  properties: {
    title: 'A New Hope',
    episode_id: 4,
    director: 'George Lucas',
    producer: 'Gary Kurtz, Rick McCallum',
    release_date: '1977-05-25',
    opening_crawl: 'It is a period of civil war.',
    characters: ['https://swapi.test/api/people/1'],
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('SwapiClient', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const sleep = vi.fn(async () => undefined);
  const client = new SwapiClient(config, sleep);

  beforeEach(() => {
    fetchMock.mockReset();
    sleep.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterAll(() => vi.unstubAllGlobals());

  it('mapea las películas de SWAPI al modelo propio', async () => {
    fetchMock.mockResolvedValue(json({ message: 'ok', result: [film] }));
    expect(await client.fetchAll()).toEqual([
      {
        externalId: '1',
        title: 'A New Hope',
        episodeId: 4,
        director: 'George Lucas',
        producer: 'Gary Kurtz, Rick McCallum',
        releaseDate: '1977-05-25',
        openingCrawl: 'It is a period of civil war.',
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://swapi.test/api/films',
      expect.anything(),
    );
  });

  it('reintenta con backoff exponencial ante un 5xx y luego tiene éxito', async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json({}, 502))
      .mockResolvedValueOnce(json({ result: [film] }));
    await expect(client.fetchAll()).resolves.toHaveLength(1);
    expect(sleep.mock.calls).toEqual([[500], [1000]]);
  });

  it('reintenta ante errores de red y se rinde tras agotar los reintentos', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(client.fetchAll()).rejects.toThrow(MoviesSourceError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('no reintenta un 4xx', async () => {
    fetchMock.mockResolvedValue(json({}, 404));
    await expect(client.fetchAll()).rejects.toThrow('SWAPI respondió HTTP 404');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rechaza una respuesta con un formato inesperado', async () => {
    fetchMock.mockResolvedValue(
      json({ result: [{ uid: '1', properties: { title: 'x' } }] }),
    );
    await expect(client.fetchAll()).rejects.toThrow(/formato inesperado/);
  });

  it('rechaza un cuerpo que no es JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }));
    await expect(client.fetchAll()).rejects.toThrow(/no es JSON/);
  });
});
