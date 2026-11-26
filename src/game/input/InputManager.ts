import type { InputState } from '../types';

export type VirtualButton = 'left' | 'right' | 'jump' | 'sprint';

const KEYMAP: Record<string, VirtualButton> = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump',
  KeyW: 'jump',
  ArrowUp: 'jump',
  KeyK: 'jump',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  KeyJ: 'sprint',
};

/**
 * Merges keyboard, touch buttons and gamepads into one InputState per sample.
 * Jump presses are latched so a tap shorter than a frame is never lost.
 */
export class InputManager {
  private keys = new Set<VirtualButton>();
  private virtual = new Set<VirtualButton>();
  private jumpLatched = false;
  private prevJump = false;
  private prevPadJump = false;
  private attached = false;

  private onKeyDown = (e: KeyboardEvent) => {
    const b = KEYMAP[e.code];
    if (!b) return;
    if (e.target instanceof HTMLInputElement) return;
    e.preventDefault();
    if (b === 'jump' && !this.keys.has('jump')) this.jumpLatched = true;
    this.keys.add(b);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const b = KEYMAP[e.code];
    if (b) this.keys.delete(b);
  };

  private onBlur = () => this.reset();

  attach() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  detach() {
    this.attached = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  setVirtual(button: VirtualButton, down: boolean) {
    if (down) {
      if (button === 'jump' && !this.virtual.has('jump')) this.jumpLatched = true;
      this.virtual.add(button);
    } else {
      this.virtual.delete(button);
    }
  }

  reset() {
    this.keys.clear();
    this.virtual.clear();
    this.jumpLatched = false;
  }

  /** Clears pending presses, e.g. when resuming from pause. */
  clearPresses() {
    this.jumpLatched = false;
  }

  sample(): InputState {
    const held = (b: VirtualButton) => this.keys.has(b) || this.virtual.has(b);
    let left = held('left');
    let right = held('right');
    let jump = held('jump');
    let sprint = held('sprint');

    const pad = readGamepad();
    if (pad) {
      left ||= pad.left;
      right ||= pad.right;
      sprint ||= pad.sprint;
      if (pad.jump && !this.prevPadJump) this.jumpLatched = true;
      this.prevPadJump = pad.jump;
      jump ||= pad.jump;
    }

    const jumpPressed = this.jumpLatched || (jump && !this.prevJump);
    this.jumpLatched = false;
    this.prevJump = jump;
    return { left, right, jump, sprint, jumpPressed };
  }
}

function readGamepad() {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  for (const gp of navigator.getGamepads()) {
    if (!gp || !gp.connected) continue;
    const ax = gp.axes[0] ?? 0;
    const btn = (i: number) => !!gp.buttons[i]?.pressed;
    return {
      left: ax < -0.35 || btn(14),
      right: ax > 0.35 || btn(15),
      jump: btn(0) || btn(1),
      sprint: btn(2) || btn(5) || btn(7),
    };
  }
  return null;
}

export const inputManager = new InputManager();
