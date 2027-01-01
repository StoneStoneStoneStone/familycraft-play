# Pets roadmap (2027-01-01)

Rule from the spec: pets are cube animals that follow you, each has ONE job shown on its prop, each comes from an islander quest, one pet out at a time.
Route for every pet (proven on the dog): Kenney Cube Pets GLB (CC0) -> restyle + prop + moves in `tools/pet/kdog.py` -> rules in `pet-logic.js` -> numbers in `TUNING.pet` + admin.

## Done
- Dog "Biscuit": model, 10 moves, follow, pack 6/9/12, daily pat hearts, pickup overflow (in main).
- Lost-puppy quest: paw prints -> hungry puppy -> dog biscuit (2 apples) -> it joins and gets its bedroll (branch pet-design, waiting for the owner's check).

## Phase 1: finish the dog
1. Dog house: build it (planks + rope), the dog sleeps there at night; later the place to swap pets. Needs a design pass (2 options).
2. Friends see your dog (net `st` field), sounds (bark, eat, happy), name your dog, treats that give hearts.

## Phase 2: three more pets (owner picks A or B; sheet design/pet/out/pets-wave2-options.png)
- A (my pick): Chick = picks up drops around you (from the scarecrow field) / Parrot = night lookout, squawks when a monster is near (from the harbour captain) / Pig = sniffs out ore in the mine (from the mine).
- B: Bunny = run faster (from Zoomy Fox) / Bee = crops grow faster near it (from the apple trees) / Crab = better fishing (from the Fishy Cat).
- Why A: each job helps a different part of the game that already exists (farm, night, mine), and none changes the player's own numbers, so balance stays simple.
- Each pet: design pass first (restyled look + prop, 2 options) -> model -> quest -> job.

## Phase 3: pet system
- Pet house / swap screen (one pet out at a time), pet card in the card book, hearts per pet.
