import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { jugarFecha, partidaNueva, resolverEventos } from './jugar';

it('arma playoffs', () => {
  for (let seed = 1; seed < 60; seed++) {
    let s = partidaNueva(seed);
    while (s.phase === 'planning' && s.week <= s.seasonLength) s = jugarFecha(s);
    s = resolverEventos(s);
    if (s.phase === 'planning' && s.playoffs && s.playoffs.qualified) {
      writeFileSync(process.env.OUT!, JSON.stringify(s));
      console.log('seed', seed, s.week, s.phase);
      // también la final
      let t = jugarFecha(s); t = resolverEventos(t);
      writeFileSync(process.env.OUT!.replace('.json', '-final.json'), JSON.stringify(t));
      console.log('final', t.week, t.phase);
      return;
    }
  }
});
