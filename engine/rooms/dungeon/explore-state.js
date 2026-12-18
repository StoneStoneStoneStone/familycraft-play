import { EXPLORE } from './explore-data.js';
import { clueCode } from './puzzles/clue-code.js';

const def = EXPLORE.secretDoors[0];
const operations = new Set(['open', 'band', 'submit', 'help', 'close']);
const spots = new Set(EXPLORE.interactables.map(spot => spot.id));

export function acceptsExploreSnapshot(previous, next, initial = false){
  if (!Number.isSafeInteger(next?.rev) || next.rev < 0 || typeof next.run !== 'string') return false;
  return !previous || (previous.run === next.run ? next.rev >= previous.rev : initial);
}

export class ExploreState {
  constructor(run, tuning, defaultBand = () => def.puzzle.defaultBand){
    this.defaultBand = defaultBand;
    this.tuning = tuning;
    this.run = run;
    this.rev = 0;
    this.found = new Set();
    this.requests = new Map();
    this.codes = new Map(Object.entries(def.puzzle.bands).map(([band, level]) => [band, clueCode(band, level)]));
    this.door = { open: false, solver: null, lease: 0, band: defaultBand(), tries: 0, assisted: 0 };
  }
  snapshot(){
    const { open, solver, band, tries, assisted } = this.door;
    const code = this.codes.get(band), tuning = this.tuning;
    const hint = tries >= tuning.assistAfterTries ? 2 : Number(tries >= tuning.hintAfterTries);
    return { k: 'dExploreState', run: this.run, rev: this.rev, found: [...this.found], doors: {
      [def.id]: { open, solver, band, tries, hint, assisted, options: code.options, slots: code.slots,
        clues: def.clues.map((id, i) => this.found.has(id) ? code.clues[i] : null) }
    } };
  }
  request(sender, message, allowed, pullLever){
    const { k, run, req, id, door, op, input } = message;
    if (run !== this.run || !Number.isSafeInteger(req) || req < 1 ||
        (k === 'dExplore' ? id !== 'lever' && !spots.has(id) : k !== 'dPuzzle' || door !== def.id || !operations.has(op))) return 'denied';
    if (op === 'submit' && (!Array.isArray(input) || input.length > def.clues.length ||
        [...input].some(id => typeof id !== 'string' || id.length > 8))) return 'denied';
    const key = sender + ':' + req;
    if (this.requests.has(key)) return this.requests.get(key).result;
    let result = 'denied';
    if (allowed()){
      if (k === 'dExplore' && id === 'lever'){
        pullLever();
        result = 'pulled';
      } else result = this.apply(sender, message);
    }
    const { lease, band, assisted } = this.door;
    const reply = { result };
    if (result === 'opened') reply.lease = lease;
    if (result === 'help') reply.fill = this.codes.get(band).answer.slice(0, assisted);
    this.requests.set(key, reply);
    return result;
  }
  reply(sender, req){
    return this.requests.get(sender + ':' + req);
  }
  release(sender){
    if (sender === null || this.door.solver !== sender) return false;
    this.door.solver = null;
    this.door.assisted = 0;
    this.rev++;
    return true;
  }
  apply(sender, { k, id, op, band, input, lease }){
    if (k === 'dExplore'){
      if (this.found.has(id)) return 'read';
      this.found.add(id);
      this.rev++;
      return 'found';
    }
    const d = this.door;
    if (d.open) return 'denied';
    if (op === 'open'){
      if (d.solver === sender) return 'opened';
      if (d.solver !== null) return 'busy';
      if (d.lease === 0) d.band = this.defaultBand();
      d.solver = sender;
      d.lease++;
      this.rev++;
      return 'opened';
    }
    if (sender !== d.solver || lease !== d.lease) return 'denied';
    if (op === 'close'){
      this.release(sender);
      return 'closed';
    }
    if (op === 'band' && this.codes.has(band)){
      if (d.band !== band){
        Object.assign(d, { band, tries: 0, assisted: 0 });
        this.rev++;
      }
      return 'band';
    }
    if (!def.clues.every(id => this.found.has(id))) return 'denied';
    const code = this.codes.get(d.band);
    if (op === 'help' && d.tries >= this.tuning.assistAfterTries && input === d.assisted && input < code.slots){
      d.assisted++;
      this.rev++;
      return 'help';
    }
    if (op !== 'submit' || !code.valid(input)) return 'denied';
    this.rev++;
    if (!code.check(input)){
      d.tries++;
      d.assisted = 0;
      return 'wrong';
    }
    d.open = true;
    d.solver = null;
    return 'solved';
  }
}
