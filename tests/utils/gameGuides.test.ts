import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { useGames } from '~/composables/useGames';
import { GAME_GUIDES } from '~/utils/gameGuides';

describe('game gallery and upper-right guide', () => {
  const native = useGames().games.filter(g => !g.daily && g.available !== false && g.type === 'native');

  it('has one registered link for every native game page', () => {
    const pages = readdirSync(new URL('../../app/pages/games/', import.meta.url))
      .filter(name => name.endsWith('.vue')).map(name => `/games/${name.slice(0, -4)}`);
    expect(native.map(g => g.to).sort()).toEqual(pages.sort());
  });

  it('has both rules and a distinct strategy for every native game', () => {
    expect(Object.keys(GAME_GUIDES).sort()).toEqual(native.map(g => g.id).sort());
    for (const game of native) {
      const { rules, strategy } = GAME_GUIDES[game.id]!;
      expect(rules.trim(), game.id).not.toBe('');
      expect(strategy.trim(), game.id).not.toBe('');
      expect(rules, game.id).not.toEqual(strategy);
    }
  });
});
