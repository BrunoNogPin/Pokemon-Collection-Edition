import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { afterEach, expect, it } from 'vitest';

const { createPresence, encode, decode, isId } = createRequire(import.meta.url)('../../electron/discord.cjs');
const channel = (name: string) => (process.platform === 'win32' ? `\\\\?\\pipe\\${name}` : path.join(os.tmpdir(), name));
const ID = '123456789012345678';
let server: net.Server | null = null;
let presence: { set: (next: unknown) => void } | null = null;
afterEach(() => { presence?.set(null); server?.close(); });

it('junta e separa as mensagens, mesmo chegando aos pedaços', () => {
  const both = Buffer.concat([encode(1, { a: 'ção' }), encode(3, { b: 2 })]);
  const first = decode(both.subarray(0, 14));
  expect(first.messages).toEqual([]);
  expect(decode(both).messages).toEqual([{ kind: 1, content: { a: 'ção' } }, { kind: 3, content: { b: 2 } }]);
});

it('o código do aplicativo só tem números', () => {
  expect(isId(ID)).toBe(true);
  for (const wrong of ['', '123', 'abc', `${ID}x`, null]) expect(isId(wrong)).toBe(false);
});

it('se apresenta, mostra o jogo, troca o texto e some ao desligar', async () => {
  const name = channel(`launcher-teste-${process.pid}`);
  const got: { kind: number; content: { cmd?: string; client_id?: string; args?: { activity: Record<string, unknown> } } }[] = [];
  let ended = false;
  let data = Buffer.alloc(0);
  server = net.createServer(socket => {
    socket.on('data', chunk => {
      const next = decode(Buffer.concat([data, chunk]));
      data = next.rest;
      for (const message of next.messages) { got.push(message); if (message.kind === 0) socket.write(encode(1, { cmd: 'DISPATCH', evt: 'READY' })); }
    });
    socket.on('close', () => { ended = true; });
    socket.on('error', () => {});
  });
  await new Promise<void>(resolve => { server!.listen(name, resolve); });
  presence = createPresence({ channels: [channel('launcher-nao-existe'), name], gap: 60, retry: 50 });
  presence!.set({ id: ID, details: 'Pokémon Emerald', state: 'Jogando', since: 1_700_000_000_000 });
  await expect.poll(() => got.length).toBe(2);
  expect(got[0]).toEqual({ kind: 0, content: { v: 1, client_id: ID } });
  expect(got[1].content.args?.activity).toEqual({ details: 'Pokémon Emerald', state: 'Jogando', timestamps: { start: 1_700_000_000 } });
  // Várias mudanças seguidas: as do meio não vão, e a última sempre chega. A primeira pode ir, se o intervalo já tiver passado.
  for (const details of ['Bank', 'Pokédex', 'Mapa']) presence!.set({ id: ID, details, state: 'No launcher' });
  const shown = () => got.slice(2).map(message => message.content.args?.activity.details);
  await expect.poll(() => shown().at(-1)).toBe('Mapa');
  expect(shown()).not.toContain('Pokédex');
  presence!.set(null);
  await expect.poll(() => ended).toBe(true);
});
