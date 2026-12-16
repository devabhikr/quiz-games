// The pixelfx effects the quiz uses, in one place (see NOTICE.md).
export { createFrame, clearFrame, createFx, composite } from "./core/index.js";
import * as confetti from "./fx/ui/confetti.js";
import * as firework from "./fx/explosions/firework-burst.js";
import * as sparkle from "./fx/pickups/collect-burst.js";
import * as starfall from "./fx/arcane/star-fall.js";
import * as poof from "./fx/spawn/poof.js";
import * as pow from "./fx/explosions/cartoon-pow.js";

export const MODULES = { confetti, firework, sparkle, starfall, poof, pow };
