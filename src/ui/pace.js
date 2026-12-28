// How often to draw. A laptop with a fast screen asks for a new picture 120, 165 or 240 times a second. Drawing every one of them
// makes it hot and nothing else, so we draw at most so many. And evenly: every second or every third time the screen asks. Two
// refreshes, then three, then two would be a little nearer the number, and the eye would see it as a stutter.
export class Pace {
  constructor() { this.shown = this.due = -1e9; this.was = 0; this.low = 99; this.n = 0; this.gap = 0; }
  /** the screen is asking, at t milliseconds. Is it time for another picture, if there may be `fps` of them in a second? */
  ask(t, fps) {
    const g = t - this.was; this.was = t; if (g > 1.5) this.low = Math.min(this.low, g); if (++this.n >= 40) { this.gap = this.low; this.low = 99; this.n = 0; } // what this screen really takes from one refresh to the next
    if (!fps) return false; const step = 1000 / fps, slack = Math.min(1, step * .06), even = !this.gap || 1000 / (this.gap * Math.ceil((step - slack) / this.gap)) > fps * .7; // a 75 Hz screen would be down to 37: there, a small stutter is the lesser evil
    if (even ? t - this.shown < step - slack : t < this.due - slack) return false; this.due = Math.max(this.due + step, t); this.shown = t; return true;
  }
}
