import { onValue, ref, set } from 'firebase/database';
import type { GameSimulation } from '../../game/GameSimulation';
import { isCollapsible } from '../../game/systems/platformSystem';
import { firebase } from '../firebase';
import { encodePlayer, inputFromMessage } from '../protocol';
import { publishResult, setStatus } from '../rooms';
import { addRace } from '../series';
import { useMp } from '../store';
import type { InputMessage, MatchResult, MatchSetup, RankingEntry, Snapshot } from '../types';

/** Snapshots per second sent by the host. */
export const SNAPSHOT_HZ = 12;
/** A runner whose connection is gone this long is out of the round. */
const DISCONNECT_GRACE_MS = 2500;
/** Pause between the deciding moment and the results, so the last fall is seen. */
const RESULT_DELAY_MS = 1400;

/**
 * The host's side of a round. The host runs the one authoritative simulation: it feeds every
 * remote runner's latest inputs into it, so positions, collisions, eliminations and the winner
 * are all decided here, then publishes compact snapshots for everyone else to render.
 *
 * This is client-hosted authority: fine for casual play, but a modified host client could cheat.
 * The interface (inputs in, snapshots and a result out) is what a dedicated server would
 * implement instead.
 */
export class HostAuthority {
  private latest = new Map<string, InputMessage>();
  /** Jump presses already applied, per player. */
  private consumed = new Map<string, number>();
  private gone = new Map<string, number>();
  private deathOrder: { id: string; time: number }[] = [];
  private lastPublish = 0;
  private decided = false;
  private announcedPlaying = false;
  private readonly offs: (() => void)[] = [];

  private readonly code: string;
  private readonly uid: string;
  private readonly match: MatchSetup;
  private readonly sim: GameSimulation;

  constructor(code: string, uid: string, match: MatchSetup, sim: GameSimulation) {
    this.code = code;
    this.uid = uid;
    this.match = match;
    this.sim = sim;
    this.offs.push(
      onValue(ref(firebase().db, `rooms/${code}/inputs`), (s) => {
        const all = (s.val() as Record<string, InputMessage> | null) ?? {};
        for (const [id, msg] of Object.entries(all)) if (msg && msg.r === match.round && match.roster[id]) this.latest.set(id, msg);
      }),
    );
  }

  /** Feeds remote inputs into the simulation for the next step (one jump press per step). */
  beforeStep() {
    for (const id of Object.keys(this.match.roster)) {
      if (id === this.uid) continue;
      const msg = this.latest.get(id);
      let used = this.consumed.get(id) ?? 0;
      // Never replay a long backlog of presses (after a stall): at most one pending.
      if (msg && msg.j - used > 1) used = msg.j - 1;
      const pressed = !!msg && msg.j > used;
      if (pressed) used++;
      this.consumed.set(id, used);
      this.sim.setInput(id, inputFromMessage(msg, pressed));
    }
  }

  /** Rules after each step: disconnects, the death order and the end of the round. */
  afterStep(now: number) {
    if (!this.announcedPlaying) {
      this.announcedPlaying = true;
      void setStatus(this.code, 'playing').catch(() => {});
    }
    const players = useMp.getState().players;
    for (const id of Object.keys(this.match.roster)) {
      const p = this.sim.getPlayer(id);
      if (!p) continue;
      // Runners whose connection dropped are out after a short grace period.
      const connected = id === this.uid || players[id]?.connected;
      if (!connected && p.isAlive) {
        const since = this.gone.get(id) ?? now;
        this.gone.set(id, since);
        if (now - since > DISCONNECT_GRACE_MS) this.sim.forceEliminate(p, 'disconnect');
      } else this.gone.delete(id);
      if (!p.isAlive && !this.deathOrder.some((d) => d.id === id)) this.deathOrder.push({ id, time: this.sim.time });
    }
    if (this.decided) return;
    const ids = Object.keys(this.match.roster);
    const alive = ids.filter((id) => this.sim.getPlayer(id)?.isAlive);
    // Last runner standing wins; a solo round ends when its runner is out.
    const over = ids.length >= 2 ? alive.length <= 1 : alive.length === 0;
    if (!over) return;
    this.decided = true;
    const result = this.buildResult(alive[0] ?? null);
    window.setTimeout(() => void publishResult(this.code, result).catch(() => {}), RESULT_DELAY_MS);
  }

  private buildResult(survivor: string | null): MatchResult {
    const ids = Object.keys(this.match.roster);
    // Survivor first, then the latest to fall (ties: whoever got further).
    const fallen = [...this.deathOrder].sort((a, b) => b.time - a.time || this.distance(b.id) - this.distance(a.id)).map((d) => d.id);
    const order = [...(survivor ? [survivor] : []), ...fallen.filter((id) => id !== survivor)];
    const ranking: Record<string, RankingEntry> = {};
    order.forEach((id, i) => {
      const p = this.sim.getPlayer(id);
      const death = this.deathOrder.find((d) => d.id === id);
      ranking[id] = { place: i + 1, distance: this.distance(id), time: Math.round((death?.time ?? this.sim.time) * 10) / 10, cause: p?.eliminatedBy ?? null };
    });
    for (const id of ids) if (!ranking[id]) ranking[id] = { place: order.length + 1, distance: this.distance(id), time: 0, cause: 'disconnect' };
    // A solo round has no winner; otherwise the survivor, or whoever fell last.
    const winner = ids.length >= 2 ? (order[0] ?? null) : null;
    return { round: this.match.round, winner, ranking, reason: 'finished', race: this.match.race, standings: addRace(this.match.standings, ranking, this.match.roster) };
  }

  private distance(id: string) {
    const p = this.sim.getPlayer(id);
    return p ? Math.max(0, Math.floor(p.stats.maxX - p.stats.startX)) : 0;
  }

  /** Publishes a snapshot when one is due (SNAPSHOT_HZ, independent of the frame rate). */
  maybePublish(now: number) {
    if (now - this.lastPublish < 1000 / SNAPSHOT_HZ) return;
    this.lastPublish = now;
    const p: Snapshot['p'] = {};
    for (const id of Object.keys(this.match.roster)) {
      const player = this.sim.getPlayer(id);
      if (player) p[id] = encodePlayer(player, this.latest.get(id)?.s ?? 0);
    }
    const snap: Snapshot = { r: this.match.round, k: Math.round(now), t: Math.round(this.sim.time * 1000) / 1000, c: Math.round(this.sim.chase.x * 100) / 100, p };
    // Collapses triggered by any runner, so every screen drops the same platforms.
    const w: Record<string, number> = {};
    for (const plat of this.sim.platforms) if (plat.phase !== 'idle' && isCollapsible(plat)) w[plat.def.id] = Math.round(plat.cycleStart * 1000) / 1000;
    if (Object.keys(w).length) snap.w = w;
    void set(ref(firebase().db, `rooms/${this.code}/snap`), snap).catch(() => {});
  }

  dispose() {
    this.offs.forEach((off) => off());
  }
}
