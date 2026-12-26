import { describe, expect, it } from 'vitest';
import { createPreseasonNewGame } from '../src/game/preseason';
import { PRESEASON_EVENTS } from '../src/game/preseasonEvents';
import { Rng } from '../src/game/rng';
import type { GameState } from '../src/game/types';

/**
 * "Malas referencias" (dic 2026): en una Carrera recién fundada, con cero
 * confirmados, decía "Tu capitán te manda un audio sobre Joaquín Lemos: …
 * pero en Sin club terminaron todos peleados con él".
 */
const evento = PRESEASON_EVENTS.find((e) => e.id === 'ps_malas_referencias')!;

function conFichable(previousTeam: string, confirmados: boolean): { s: GameState; id: string } {
  const s = structuredClone(createPreseasonNewGame(5));
  const mp = s.preseason!.market[0];
  mp.previousTeam = previousTeam;
  mp.socialRep = 30;
  for (const p of s.players) s.preseason!.continuity[p.id] = confirmados ? 'confirmado' : 'no_respondio';
  return { s, id: mp.id };
}

describe('las malas referencias las pasa alguien que existe, de un lugar que existe (dic 2026)', () => {
  it('sin confirmados avisa un conocido, y una situación no se nombra como club', () => {
    const { s, id } = conFichable('Sin club', false);
    const texto = evento.text(s, [id]);
    expect(texto).not.toMatch(/capitán/);
    expect(texto).not.toMatch(/en Sin club/);
    expect(texto).toMatch(/^Un conocido del barrio te manda un audio/);
    expect(texto).toContain('en el último equipo donde jugó');
    const desenlace = evento.resolve(structuredClone(s), [id], 0, new Rng(1));
    expect(desenlace).not.toMatch(/capitán/);
  });

  it('con confirmados avisa uno del plantel, y un club del mundo sí se nombra', () => {
    const club = 'Unión Vecinal';
    const { s, id } = conFichable(club, true);
    const texto = evento.text(s, [id]);
    expect(s.players.some((p) => texto.startsWith(`${p.name} te manda un audio`))).toBe(true);
    expect(texto).toContain(`en ${club} terminaron`);
  });
});

describe('las juveniles se dicen como juveniles (dic 2026)', () => {
  it('"en las juveniles de Ferro del Norte", no "en Juveniles de…"', () => {
    const { s, id } = conFichable('Juveniles de Ferro del Norte', true);
    expect(evento.text(s, [id])).toContain('en las juveniles de Ferro del Norte terminaron');
  });
});

describe('las malas referencias no las pasa un tocayo (dic 2026)', () => {
  it('si el que más se mueve se apellida como el apuntado, avisa otro del plantel', () => {
    const { s, id } = conFichable('Unión Vecinal', true);
    const mp = s.preseason!.market.find((m) => m.id === id)!;
    // El más social del plantel, con el apellido del apuntado.
    const [primero] = [...s.players].sort((a, b) => b.social - a.social || a.name.localeCompare(b.name));
    const apellidoDelPrimero = primero.name.replace(/"[^"]*"\s*/g, '').trim().split(/\s+/).pop()!;
    mp.name = `Rolando ${apellidoDelPrimero}`;
    const texto = evento.text(s, [id]);
    expect(texto.startsWith(`${primero.name} te manda`)).toBe(false);
    expect(s.players.some((p) => p.id !== primero.id && texto.startsWith(`${p.name} te manda un audio sobre ${mp.name}`))).toBe(true);
    const desenlace = evento.resolve(structuredClone(s), [id], 0, new Rng(1));
    expect(desenlace).not.toContain(`${primero.name} te manda`);
  });
});
