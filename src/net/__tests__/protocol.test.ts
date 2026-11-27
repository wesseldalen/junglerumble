import { describe, expect, it } from 'vitest';
import { createPlayerState } from '../../game/systems/playerSystem';
import { ANIMS, FLAG_ALIVE, FLAG_FACING_RIGHT, encodePlayer, inputBits, inputFromMessage, isAliveFlag } from '../protocol';
import { normalizeRoomCode } from '../roomCode';

describe('room codes', () => {
  it('accepts codes typed in any case, with spaces, or as a whole invite link', () => {
    expect(normalizeRoomCode('k7qpx')).toBe('K7QPX');
    expect(normalizeRoomCode(' K7Q PX ')).toBe('K7QPX');
    expect(normalizeRoomCode('https://example.com/?room=K7QPX')).toBe('K7QPX');
  });

  it('rejects anything that is not a room code', () => {
    expect(normalizeRoomCode('')).toBeNull();
    expect(normalizeRoomCode('ABC')).toBeNull();
    expect(normalizeRoomCode('ABCDEF')).toBeNull();
    // Look-alike characters are never in codes.
    expect(normalizeRoomCode('A0CDE')).toBeNull();
  });
});

describe('network messages', () => {
  it('round-trips control inputs through their bit encoding', () => {
    const input = { left: false, right: true, jump: true, sprint: false, jumpPressed: true };
    const back = inputFromMessage({ r: 1, s: 1, b: inputBits(input), j: 1 }, true);
    expect(back).toEqual(input);
    expect(inputFromMessage(undefined, false)).toEqual({ left: false, right: false, jump: false, sprint: false, jumpPressed: false });
  });

  it('packs a player into a compact snapshot', () => {
    const p = createPlayerState('a', 1.234567, 2);
    p.currentAnimation = 'run';
    p.stats.maxX = 43.9;
    const s = encodePlayer(p, 7);
    expect(s.x).toBe(1.23);
    expect(s.f & FLAG_FACING_RIGHT).toBeTruthy();
    expect(isAliveFlag(s.f)).toBe(true);
    expect(ANIMS[s.a]).toBe('run');
    expect(s.q).toBe(7);
    expect(s.m).toBe(42);
    p.isAlive = false;
    p.eliminatedBy = 'spikes';
    const dead = encodePlayer(p, 7);
    expect(dead.f & FLAG_ALIVE).toBe(0);
    expect(dead.d).toBe('spikes');
    expect(JSON.stringify(dead).length).toBeLessThan(90);
  });
});
