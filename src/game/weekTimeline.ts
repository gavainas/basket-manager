import type { GameState } from './types';

/** Fechas relativas al partido: las gestiones se resuelven antes de pasar lista. */
export function weekTimeline(state: Pick<GameState, 'phase' | 'callUpTiming' | 'actionsChosen' | 'lastAsado' | 'week'>) {
  const callUpOffset = state.callUpTiming === 'tarde' ? 0 : -2;
  const todayOffset = state.phase === 'planning' ? -3 : state.phase === 'callUp' ? callUpOffset : 0;
  const asadoDone = state.lastAsado?.week === state.week;
  return {
    todayOffset,
    callUpOffset,
    callUpLabel: state.phase === 'planning' ? 'Pasar lista' : 'Lista enviada',
    asadoOffset: state.actionsChosen.includes('asado') || asadoDone ? -3 : null,
    // Cortas: la columna de un día común no tiene lugar para "Asado previsto" (se leía "previst").
    asadoLabel: asadoDone ? 'Hubo asado' : 'Asado',
  };
}
