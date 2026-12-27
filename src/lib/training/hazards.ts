/*
 * Hazard hunt: walk the location and flag what is unsafe. Each run places a random set of
 * hazards; finding them quickly and without false flags scores best.
 */

export type HazardId =
  | "mud-spill"
  | "gas-bottles"
  | "open-grating"
  | "cable"
  | "no-hardhat"
  | "blocked-escape"
  | "dropped-object"
  | "loose-pipe"
  | "extinguisher"
  | "oil-leak"
  | "smoking";

export type Hazard = {
  id: HazardId;
  title: string;
  /** Where to look, shown after the hunt. */
  where: string;
  why: string;
  fix: string;
  /** Danger class, for the debrief. */
  kind: "slips & trips" | "fire" | "falls" | "dropped objects" | "PPE" | "emergency" | "pressure & energy" | "environment";
};

export const HAZARDS: Hazard[] = [
  {
    id: "mud-spill",
    title: "Mud spill on the drill floor",
    where: "Drill floor, between the stairs and the rotary",
    why: "Oil-based or weighted mud on steel plate is as slippery as ice, right where the crew handle pipe.",
    fix: "Stop work in the area, hose it down or spread absorbent, and find where it came from (mud bucket, leaking hose).",
    kind: "slips & trips",
  },
  {
    id: "gas-bottles",
    title: "Gas cylinders stood unsecured",
    where: "Ground level, beside the substructure",
    why: "A cylinder that falls can shear its valve and fly like a rocket. Oxygen and acetylene kept together feed a fire.",
    fix: "Chain the cylinders upright in a rack, caps on when not in use, oxygen kept apart from fuel gas.",
    kind: "pressure & energy",
  },
  {
    id: "open-grating",
    title: "Grating removed from the pit walkway",
    where: "Mud tank walkway",
    why: "An open hole at height: a fall into the tank or onto the agitators below.",
    fix: "Barrier it off now, refit and clip the grating, and use a permit when gratings must be lifted.",
    kind: "falls",
  },
  {
    id: "cable",
    title: "Damaged cable across the walkway",
    where: "Ground level, at the foot of the escape stairs",
    why: "A trip hazard on the escape route, and a damaged sheath can put live conductors underfoot.",
    fix: "Isolate it, route cables overhead or in a protected cable ramp, and replace the damaged length.",
    kind: "slips & trips",
  },
  {
    id: "no-hardhat",
    title: "Crew member without a hard hat",
    where: "Beside the mud pumps",
    why: "Dropped objects and low steel: head injuries are among the most common on a rig.",
    fix: "Stop and talk to them (stop-work authority), and have them put full PPE on before going back to work.",
    kind: "PPE",
  },
  {
    id: "blocked-escape",
    title: "Escape route blocked",
    where: "Bottom of the second stairway from the drill floor",
    why: "In a blowout or fire the crew must get off the floor in seconds. Anything in the way costs lives.",
    fix: "Clear it at once and keep both stairways and the muster route free at all times.",
    kind: "emergency",
  },
  {
    id: "dropped-object",
    title: "Tool left on the handrail at height",
    where: "Front handrail of the drill floor",
    why: "A spanner falling 10 m can kill. Vibration from the rig walks loose items off ledges.",
    fix: "Remove it, tether tools used at height, and do a dropped-objects walk-round before work.",
    kind: "dropped objects",
  },
  {
    id: "loose-pipe",
    title: "Joint of pipe off the rack, not chocked",
    where: "Ground beside the pipe racks",
    why: "A rolling joint crushes feet and legs, and it can be picked up wrongly by the catwalk.",
    fix: "Put it back on the rack with chocks or pins at the ends, and keep people clear while moving tubulars.",
    kind: "pressure & energy",
  },
  {
    id: "extinguisher",
    title: "Fire extinguisher missing",
    where: "Stand at the foot of the mud tank stairs",
    why: "The mud pits and shakers can carry gas from the well. A missing extinguisher fails when it is needed.",
    fix: "Replace it from stores, check the others on the round, and report it so the inspection list is updated.",
    kind: "fire",
  },
  {
    id: "oil-leak",
    title: "Hydraulic oil leak at the accumulator",
    where: "Under the BOP accumulator unit",
    why: "Losing hydraulic fluid can leave the BOP without the pressure to close. Oil on gravel is also a spill and slip.",
    fix: "Tell the driller and toolpusher, check the accumulator pressures, contain the spill and fix the fitting.",
    kind: "environment",
  },
  {
    id: "smoking",
    title: "Smoking near the mud pits",
    where: "Beside the shakers",
    why: "Gas comes out of the mud at the shakers. A lit cigarette in the hazardous area can ignite it.",
    fix: "Stop it now. Smoking only in the designated area, well away from the well, pits and fuel.",
    kind: "fire",
  },
];

export const HAZARD = Object.fromEntries(HAZARDS.map((h) => [h.id, h])) as Record<HazardId, Hazard>;

/** Seconds allowed for a hunt. */
export const HUNT_SECONDS = 6 * 60;
export const HUNT_COUNT = 7;

export function pickHazards(seed: number, n = HUNT_COUNT): HazardId[] {
  let x = seed % 2147483647 || 11;
  const r = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const ids = HAZARDS.map((h) => h.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, n);
}

export type HuntScore = { total: number; passed: boolean; found: number; of: number; falseFlags: number; seconds: number; parts: { label: string; got: number; max: number; note: string }[] };

export function scoreHunt(found: number, of: number, falseFlags: number, seconds: number): HuntScore {
  const f = of ? found / of : 0;
  const findPts = Math.round(70 * f);
  const timePts = found === of ? Math.round(15 * Math.max(0, 1 - seconds / HUNT_SECONDS)) : 0;
  const acc = found + falseFlags ? found / (found + falseFlags) : 0;
  const accPts = Math.round(15 * acc);
  const total = findPts + timePts + accPts;
  return {
    total,
    passed: total >= 70,
    found,
    of,
    falseFlags,
    seconds,
    parts: [
      { label: "Hazards found", got: findPts, max: 70, note: `${found} of ${of}.` },
      { label: "Time", got: timePts, max: 15, note: found === of ? `All found in ${Math.round(seconds)} s.` : "Time points need every hazard found." },
      { label: "Accuracy", got: accPts, max: 15, note: falseFlags ? `${falseFlags} flag${falseFlags === 1 ? "" : "s"} on things that were safe.` : "No false flags." },
    ],
  };
}
