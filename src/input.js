// Keyboard and touch pad -> what the player wants: { left, right, jump, attack (just pressed), block (held) }.
export class KnightInput {
  /** touch: flags set by the virtual pad (main.js): L, R, SU (stick), U, J, K (buttons). */
  constructor(scene, touch) {
    this.touch = touch;
    this.keys = scene.input.keyboard.addKeys('LEFT,RIGHT,UP,SPACE,A,D,W,J,K');
    // Latch J taps: Phaser clears justDown on keyup, so a tap whose down and up
    // land in the same (slow) frame would never reach read().
    this.attackTapped = false;
    this.keys.J.on('down', () => { this.attackTapped = true; });
    scene.input.keyboard.addCapture('LEFT,RIGHT,UP,SPACE');
    this.touchAttackWas = false;
  }

  read() {
    const k = this.keys, t = this.touch;
    const attack = this.attackTapped || (t.J && !this.touchAttackWas);
    this.attackTapped = false;
    this.touchAttackWas = !!t.J;
    return {
      left: k.LEFT.isDown || k.A.isDown || !!t.L,
      right: k.RIGHT.isDown || k.D.isDown || !!t.R,
      jump: k.UP.isDown || k.W.isDown || k.SPACE.isDown || !!t.U || !!t.SU,
      attack,
      block: k.K.isDown || !!t.K,
    };
  }
}
