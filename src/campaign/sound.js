// The campaign's own noises, built from the instruments the game already has.
export class Sound {
  constructor(audio) { this.a = audio; this.want = 0; }
  /** 0: the desert as usual. 1: everything but you holds its breath */
  hush(k) { this.want = k; }
  frame(dt) { const a = this.a; a.hush = (a.hush || 0) + (this.want - (a.hush || 0)) * (1 - Math.exp(-dt * (this.want > (a.hush || 0) ? 3.4 : 1.6))); if (a.hush < .004) a.hush = 0; }
  stop() { this.want = 0; this.a.hush = 0; }
  // it rises: a note you feel in the chair, and a great deal of sand running off something
  rise() { const a = this.a; a.tone(30, 5.4, .55, 'sine'); a.tone(45.4, 4.8, .20, 'triangle', .2); a.tone(60.5, 4.2, .06, 'sawtooth', .5); a.puff(.55, 460, 4.6); a.puff(.20, 2600, 4.2, 'highpass'); }
  breath() { const a = this.a; a.puff(.85, 190, 2.9); a.puff(.30, 760, 2.3, 'bandpass'); a.roar(.16, 26, 3.0); }
  leave() { const a = this.a; a.tone(27, 3.4, .42, 'sine'); a.puff(.42, 340, 3.2); }
  gone() { this.a.thud(.42, 34); this.a.puff(.12, 1400, 1.6, 'highpass'); }
  // it leaves the ground, and comes back to it
  out(p = 1) { const a = this.a; a.roar(1.5 * p, 38, 3.2); a.thud(1.5 * p, 40); a.puff(1 * p, 620, 2.6); }
  in(p = 1) { const a = this.a; a.boom(1.5 * p); a.crumble(p); a.thud(1.4 * p, 34); }
  under(k) { this.a.thud(.10 + .42 * k, 30 + 6 * k); this.a.puff(.06 + .12 * k, 180, .5); }
  gulp() { const a = this.a; a.thud(1, 58); a.puff(.5, 420, .5); a.chime(9); }
  steal(n) { this.a.tone(520 + n * 46, .09, .05, 'triangle'); }
}
