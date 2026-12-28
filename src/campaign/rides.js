// The campaign: ten rides, in order. No DOM in here or below, so tools/story.mjs can play them all in Node.
import last from './rides/01.js';
import spare from './rides/02.js';
import manners from './rides/03.js';
import weather from './rides/04.js';
import fingers from './rides/05.js';
import small from './rides/06.js';
import pim from './rides/07.js';
import knots from './rides/08.js';
import ribs from './rides/09.js';
import ring from './rides/10.js';
import out from './rides/11.js';
export { rulesOf } from './script.js';
export const RIDES = [last, spare, manners, weather, fingers, small, pim, knots, ribs, ring, out];
RIDES.forEach((r, i) => { r.n = i + 1; });
