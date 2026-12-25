import { FORMATIONS, RESERVOIR, type Env } from "./model";

/** Window event fired when an equipment label or anchor is clicked in the 3D scene: detail = { id }. */
export const EQUIP_EVENT = "field-equip";

/**
 * Field equipment encyclopedia. Every item that can be clicked in the 3D scene, plus
 * the tools that only appear downhole or in the guide.
 */

export type EquipArea =
  | "hoisting"
  | "floor"
  | "circulating"
  | "solids"
  | "mudlog"
  | "wellcontrol"
  | "cementing"
  | "casing"
  | "fishing"
  | "downhole"
  | "power"
  | "offshore"
  | "production"
  | "seismic"
  | "geology";

export type Equip = {
  id: string;
  name: string;
  area: EquipArea;
  aka?: string;
  /** One sentence: what it is for. */
  summary: string;
  /** How it works, in short paragraphs. */
  how: string[];
  specs?: [string, string][];
  /** What it does in this campaign. */
  here?: string;
  watch?: string[];
  /** Where it appears in 3D. Omitted = guide only, or every setting. */
  envs?: Env[];
  related?: string[];
};

export const AREAS: { id: EquipArea; label: string }[] = [
  { id: "hoisting", label: "Hoisting & derrick" },
  { id: "floor", label: "Rig floor & pipe handling" },
  { id: "circulating", label: "Mud & circulating system" },
  { id: "solids", label: "Solids control" },
  { id: "mudlog", label: "Mud logging" },
  { id: "wellcontrol", label: "Well control" },
  { id: "cementing", label: "Cementing" },
  { id: "casing", label: "Casing & wellhead" },
  { id: "fishing", label: "Fishing & remedial" },
  { id: "downhole", label: "Downhole tools" },
  { id: "power", label: "Power & site" },
  { id: "offshore", label: "Offshore rig" },
  { id: "production", label: "Production & EPF" },
  { id: "seismic", label: "Seismic" },
  { id: "geology", label: "Formations" },
];

const LAND: Env[] = ["onshore"];
const SEA: Env[] = ["shallow", "deep"];
const JU: Env[] = ["shallow"];
const SS: Env[] = ["deep"];

const LIST: Equip[] = [
  /* ---------------------------- hoisting ---------------------------- */
  {
    id: "mast",
    name: "Mast / derrick",
    area: "hoisting",
    aka: "Derrick",
    summary: "The steel tower that carries the hoisting load and gives the height to stand pipe back in stands.",
    how: [
      "A land rig uses a mast: a cantilevered tower assembled horizontally, pinned at the back of the floor and raised as one piece by the drawworks. Offshore rigs use a fixed four-legged derrick bolted to the drill floor.",
      "The tower has to hold the full hook load of the heaviest string, usually the casing, plus wind load and the setback weight of every stand racked inside it. Tall masts (about 140 to 150 ft) allow triples, stands of three joints of about 93 ft, which cut connection time on trips.",
    ],
    specs: [
      ["Height (this rig)", "about 142 ft clear"],
      ["Hook load rating", "1,000,000 to 1,500,000 lbf"],
      ["Stand length", "3 joints, about 93 ft"],
      ["Setback capacity", "about 20,000 ft of 5\" drill pipe"],
    ],
    here: "Raised during rig-up (the Raise mast task) and lowered again at rig-down. It walks with the substructure when the rig moves to the next slot.",
    watch: ["Raising and lowering are the highest-risk lifts on the rig: clear the area and check the weather.", "Wind limits for racking pipe and for raising the mast."],
    related: ["crown", "monkeyboard", "drawworks", "substructure"],
  },
  {
    id: "crown",
    name: "Crown block",
    area: "hoisting",
    summary: "The fixed set of sheaves at the top of the mast that the drill line runs over.",
    how: [
      "The drill line runs from the drawworks drum up to the crown, then reeves back and forth between the crown sheaves and the travelling block sheaves. With 10 or 12 lines strung, the block multiplies the pull of the fast line ten or twelve times.",
      "The dead line comes off the last sheave down to the deadline anchor, where a load cell reads the weight indicator. That is how the driller sees hook load and weight on bit.",
    ],
    specs: [["Lines strung", "10 to 12"], ["Sheave diameter", "about 60 in"], ["Rating", "matches the mast"]],
    watch: ["Crown-saver (crown-o-matic) stops the block before it hits the crown.", "Ton-miles on the drill line: slip and cut the line on schedule."],
    related: ["block", "drawworks", "mast"],
  },
  {
    id: "monkeyboard",
    name: "Racking board",
    area: "hoisting",
    aka: "Monkey board",
    summary: "The platform about 90 ft up the mast where the derrickman racks stands of pipe during trips.",
    how: [
      "When pulling out of hole, each stand is unscrewed at the floor and its top is pushed back into the fingers of the racking board, while its bottom sits on the setback area of the floor. Running in, the derrickman unlatches each stand from the fingers and swings it over to the elevators.",
      "Many modern rigs use a pipe-handling robot instead of a person at the board, but the board is still there as the storage frame.",
    ],
    specs: [["Height above floor", "about 85 to 90 ft"], ["Capacity", "about 200 stands of 5\" pipe"]],
    here: "Stands appear in the mast as the string is pulled during trips and fishing jobs.",
    watch: ["Fall protection and an escape line (Geronimo) to the ground.", "Dropped objects from the board."],
    related: ["mast", "drillpipe"],
  },
  {
    id: "block",
    name: "Travelling block & hook",
    area: "hoisting",
    summary: "The moving sheave block that hangs from the drill line and carries the top drive and the string.",
    how: [
      "The block rides up and down the mast on the drill line. Below it hang the hook, the bails (links) and the elevators that latch around the pipe below a tool joint.",
      "On a top-drive rig the block is guided by rails so it can't spin. Its position is tracked by an encoder on the drawworks, which gives the bit depth readout.",
    ],
    specs: [["Rating", "500 to 750 short tons"], ["Speed", "up to about 3 ft/s tripping"]],
    here: "Moves up and down through every trip, connection and casing run.",
    related: ["topdrive", "crown", "drawworks"],
  },
  {
    id: "topdrive",
    name: "Top drive",
    area: "hoisting",
    summary: "An electric or hydraulic motor hung from the block that turns the drill string from the top and pumps mud through it.",
    how: [
      "The top drive replaced the kelly and rotary table on most rigs. It screws directly into the top of the string, so the crew can rotate and circulate while tripping (back-reaming) and can drill a full 93 ft stand at a time.",
      "It has a gooseneck connected to the kelly hose for mud, a pipe handler with a back-up wrench to make and break connections, and an internal blowout preventer (IBOP) valve to shut off flow up the string in a kick.",
    ],
    specs: [["Power", "1,000 to 1,500 hp"], ["Continuous torque", "about 45,000 to 60,000 ft·lbf"], ["Speed", "0 to 220 rpm"]],
    here: "Supplies the RPM you set in the driller's console. Its torque rises in the stuck-pipe and pack-off scenarios.",
    watch: ["Torque spikes or stalling are early signs of pack-off or a stuck string.", "Close the IBOP fast if the well flows up the pipe."],
    related: ["block", "standpipe", "drillpipe"],
  },
  {
    id: "drawworks",
    name: "Drawworks",
    area: "hoisting",
    summary: "The big hoisting winch that reels the drill line in and out to raise and lower the string.",
    how: [
      "A grooved drum driven by AC motors winds the fast line. Braking is mostly regenerative through the motors, backed up by disc brakes for parking and emergencies.",
      "The driller controls it from the cabin. An auto-driller can feed the line out to hold a set weight on bit, rate of penetration or differential pressure.",
    ],
    specs: [["Input power", "2,000 hp on this rig"], ["Drum line", "1-1/2\" drill line"], ["Brakes", "regenerative AC plus calipers"]],
    here: "The rig is a 2,000 hp class: that rating comes from the drawworks.",
    watch: ["Weight indicator drops (lost weight) while drilling can mean a twist-off.", "Overpull on trips: compare with the expected drag."],
    related: ["crown", "block", "doghouse"],
  },
  {
    id: "substructure",
    name: "Substructure & walking system",
    area: "hoisting",
    summary: "The steel box frame that lifts the drill floor above the cellar and carries the mast, setback and BOP clearance.",
    how: [
      "The floor sits about 30 ft above the ground so the BOP stack fits underneath. The substructure is rated separately for the hook load and the setback load of racked pipe.",
      "Pad rigs have hydraulic walking feet. They lift the whole rig, step it a few feet and set it down again, so the rig moves between wells in the same cellar without rigging down.",
    ],
    specs: [["Floor height", "about 30 ft"], ["Walking step", "about 3 to 5 ft per cycle"]],
    here: "Walks the rig between the four slots when you skid to the next well on the pad.",
    envs: LAND,
    related: ["cellar", "mast", "bop"],
  },

  {
    id: "landrig",
    name: "Land drilling rig",
    area: "hoisting",
    summary: "A 2,000 hp AC walking rig: mast, substructure, mud system and power, moved in by truck and rigged up on a gravel pad.",
    how: [
      "A land rig arrives as dozens of truck loads and is rigged up in a few days: substructure and floor first, then the mast is pinned and raised, then the mud system, power and BOP are hooked up.",
      "Pad drilling puts several wells in one cellar. The rig walks from slot to slot on hydraulic feet, so only the mud lines and cables need moving.",
    ],
    specs: [["Drawworks", "2,000 hp"], ["Hook load", "about 1,000,000 lbf"], ["Mud pumps", "2 × 1,600 hp"], ["Depth capacity", "about 20,000 ft"]],
    envs: LAND,
    related: ["mast", "substructure", "drawworks", "mudpump"],
  },
  {
    id: "jackup",
    name: "Jack-up rig",
    area: "offshore",
    summary: "A self-elevating rig that stands on three legs on the seabed, for water up to about 400 ft deep.",
    how: [
      "It is towed to location floating, lowers its legs to the seabed, then jacks its hull out of the water. A stable, fixed platform lets it use a surface BOP like a land rig.",
      "The cantilevered drill floor slides out over the stern to reach the conductor or a platform's well slots.",
    ],
    specs: [["Water depth", "up to about 400 ft"], ["Legs", "3 lattice legs with spud cans"], ["BOP", "surface, on the cantilever"]],
    envs: JU,
    related: ["legs", "cantilever", "conductor"],
  },
  {
    id: "semisub",
    name: "Semi-submersible rig",
    area: "offshore",
    summary: "A floating rig on ballasted pontoons and columns, moored over the well, for deep water.",
    how: [
      "The rig floats, so the BOP sits on the seabed and a marine riser connects it to the rig. Motion compensators on the hook and riser tensioners cancel the rig's heave.",
      "It is held on location by eight mooring lines or by dynamic positioning thrusters.",
    ],
    specs: [["Water depth", "up to about 10,000 ft"], ["Station keeping", "8-point mooring"], ["BOP", "subsea, 18-3/4 in"]],
    envs: SS,
    related: ["pontoons", "moorings", "riser", "subseabop"],
  },

  /* ---------------------------- rig floor ---------------------------- */
  {
    id: "rotary",
    name: "Rotary table",
    area: "floor",
    summary: "The turntable in the floor that holds the slips and, on older rigs, turns the string.",
    how: [
      "With a top drive the rotary is mainly a support. The master bushing and slips sit inside it, and the whole string hangs there during connections. It can still turn the string as a back-up.",
      "Its opening sets the largest tool that can pass through the floor, for example 37-1/2 or 49-1/2 in.",
    ],
    specs: [["Opening", "37-1/2 in"], ["Static load", "about 650 tons"]],
    related: ["slips", "roughneck"],
  },
  {
    id: "slips",
    name: "Slips",
    area: "floor",
    summary: "Tapered gripping wedges that hang the string in the rotary while connections are made.",
    how: [
      "The slips have hardened dies on the inside. They drop into the tapered bowl of the master bushing, so the weight of the string wedges them tighter. Power slips are set by air or hydraulics.",
      "Casing and drill collars need their own slips, plus a safety clamp on collars, because they have no upset tool joint to stop them sliding.",
    ],
    watch: ["Never set slips while the string is moving down.", "Slip crushing on thin-wall pipe in deep wells."],
    related: ["rotary", "roughneck", "tongs"],
  },
  {
    id: "roughneck",
    name: "Iron roughneck",
    area: "floor",
    summary: "A floor robot that spins and torques drill-pipe connections with no one handling tongs.",
    how: [
      "It rolls or swings to the well centre, clamps the lower joint in its back-up jaws, spins the upper joint in with the spinner, then applies make-up torque with the torque wrench. Breaking out is the same in reverse.",
      "Each connection is made to the torque the pipe is rated for, which protects the shoulder seal and stops downhole make-up.",
    ],
    specs: [["Make-up torque", "up to about 100,000 ft·lbf"], ["Pipe range", "3-1/2 to 9-1/2 in"]],
    here: "Visible on the floor during every connection and trip.",
    related: ["tongs", "slips"],
  },
  {
    id: "tongs",
    name: "Manual rig tongs",
    area: "floor",
    summary: "Large wrenches hung on cables, used as back-up or for odd sizes the roughneck can't take.",
    how: [
      "Two tongs work as a pair: one bites the lower joint and is tied back to a post, the other is pulled by the cathead or a hydraulic cylinder to break or make the connection.",
      "They are still used for drill collars, BHA tools and fishing tools.",
    ],
    watch: ["Keep hands out of the bite zone.", "A snub line breaking is a serious hazard."],
    related: ["roughneck", "casingtong"],
  },
  {
    id: "doghouse",
    name: "Driller's cabin",
    area: "floor",
    aka: "Doghouse",
    summary: "The control room on the floor where the driller runs the drawworks, top drive and mud pumps.",
    how: [
      "Two joystick chairs give the driller and assistant control of hoisting, rotation, pumps and the pipe-handling machines. Screens show hook load, weight on bit, torque, standpipe pressure, pump strokes, pit volume and flow out.",
      "Driller alarms, such as pit gain, flow-out change and torque limits, are set here. The BOP remote panel sits alongside so the driller can shut in the well in seconds.",
    ],
    here: "The driller's console in the Instruments panel is what this cabin shows.",
    related: ["drawworks", "topdrive", "bop", "mudlog"],
  },
  {
    id: "mousehole",
    name: "Mousehole",
    area: "floor",
    summary: "A short pipe sleeve through the floor where the next joint waits to be picked up.",
    how: ["Joints come up the V-door ramp and are dropped into the mousehole. Stands can also be built offline there. The rathole beside it held the kelly on older rigs."],
    related: ["catwalk"],
  },
  {
    id: "catwalk",
    name: "Catwalk & V-door",
    area: "floor",
    summary: "The ramp and walkway that bring pipe from the racks up to the rig floor.",
    how: [
      "Tubulars are rolled from the racks onto the catwalk, then a pipe-handling machine or the air tugger pulls each joint up the V-door ramp to the floor. Automated catwalks lift the joint straight to the elevators.",
    ],
    related: ["piperack", "mousehole"],
  },
  {
    id: "piperack",
    name: "Pipe racks",
    area: "floor",
    summary: "Steel racks either side of the catwalk holding drill pipe, collars and the next casing string.",
    how: [
      "Pipe is tallied (measured and numbered) on the racks, drifted to make sure nothing is inside, and has its threads cleaned and doped before it goes up. The tally is how the driller knows the exact length of the string in the hole.",
    ],
    here: "Drill pipe sits on one side of the catwalk, casing for the next section on the other.",
    related: ["drillpipe", "casing", "catwalk"],
  },
  {
    id: "standpipe",
    name: "Standpipe & kelly hose",
    area: "floor",
    summary: "The high-pressure line that carries mud up the mast and down the flexible hose into the top drive.",
    how: [
      "From the pumps, mud runs through the standpipe manifold on the floor, up the standpipe along the mast, then through the rotary (kelly) hose to the gooseneck of the top drive.",
      "The standpipe pressure (SPP) gauge is one of the driller's key readings. It is the total friction of the whole circulating system plus any pressure needed to turn the motor.",
    ],
    specs: [["Working pressure", "5,000 to 7,500 psi"]],
    here: "SPP on the console. A slow fall at constant strokes is the washout warning.",
    watch: ["SPP drop at constant pump rate: washout or twist-off.", "SPP rise: plugged nozzles, pack-off or a motor stall."],
    related: ["mudpump", "topdrive"],
  },

  /* ---------------------------- circulating ---------------------------- */
  {
    id: "mudpump",
    name: "Mud pumps",
    area: "circulating",
    aka: "Triplex pumps",
    summary: "High-pressure piston pumps that drive drilling fluid down the string and back up the annulus.",
    how: [
      "Each triplex pump has three single-acting pistons in replaceable liners. The liner size sets the volume per stroke and the pressure limit. Smaller liners give higher pressure at less flow.",
      "Pulsation dampeners (the charged spheres on the discharge) smooth the pressure. Pop-off relief valves protect the system. Pump strokes per minute times output per stroke gives the flow rate.",
    ],
    specs: [["Rating", "1,600 to 2,200 hp each"], ["Output", "about 0.1 bbl/stroke (6-1/2\" liners)"], ["Max pressure", "5,000 to 7,500 psi"]],
    here: "Sets the flow rate (gpm). Each section has a minimum flow to keep the hole clean.",
    watch: ["Below minimum annular velocity cuttings settle and the hole packs off.", "High flow raises ECD and can break down weak formations."],
    related: ["standpipe", "mudtanks", "suction"],
  },
  {
    id: "mudtanks",
    name: "Active mud tanks",
    area: "circulating",
    aka: "Mud pits",
    summary: "The steel tanks holding the active circulating system, with agitators to keep it mixed.",
    how: [
      "Returns flow from the shakers through the sand trap, degasser and solids-control compartments, then into the suction tank the pumps draw from. Reserve tanks hold pre-mixed mud and pills.",
      "Float sensors in each tank feed the pit volume totaliser (PVT). A rising total volume with nothing added is a kick until proven otherwise.",
    ],
    specs: [["Active volume", "about 800 to 1,200 bbl"], ["Agitators", "15 to 25 hp each"]],
    here: "The pit-gain readout comes from these tanks.",
    watch: ["Pit gain: kick. Pit loss: losses to the formation.", "Record volumes before every trip and connection."],
    related: ["agitator", "mudpump", "shaker", "triptank"],
  },
  {
    id: "agitator",
    name: "Mud agitators",
    area: "circulating",
    summary: "Motor-driven impellers on top of each tank that stop weighting material settling out.",
    how: ["A gearbox drives a long shaft with an impeller near the tank floor. Mud guns (jets fed by a centrifugal pump) also stir the corners and help mix new chemicals."],
    related: ["mudtanks"],
  },
  {
    id: "hopper",
    name: "Mixing hopper",
    area: "circulating",
    summary: "A jet funnel where sacks of barite, bentonite and chemicals are added to the mud.",
    how: [
      "A centrifugal pump forces mud through a venturi under the funnel. The low pressure sucks powder in and shears it into the fluid. A sack cutter and a dust extraction hood sit on the table beside it.",
      "Mixing a heavy kill-weight or a lost-circulation pill is done here, often into a separate pill tank.",
    ],
    here: "Weighting up the mud and building LCM pills both go through the hopper.",
    watch: ["Dust: wear a respirator for barite and caustic.", "Caustic soda and lime are corrosive: handle with gloves and goggles."],
    related: ["barite", "mudtanks", "chemicals"],
  },
  {
    id: "barite",
    name: "Bulk barite tanks",
    area: "circulating",
    aka: "P-tanks",
    summary: "Pressurised silos holding powdered barite and bentonite for weighting and building mud.",
    how: [
      "Barite (barium sulfate, density about 4.2 g/cc) is the standard weighting material. It is blown by air from the bulk tanks to a surge tank above the hopper.",
      "Keeping enough barite on site to weight the whole system up by about 1 ppg is a standard well-control requirement.",
    ],
    specs: [["Capacity", "about 1,000 to 2,000 ft³ each"], ["Barite SG", "4.1 to 4.2"]],
    here: "The reservoir needs about 11.6 to 12.1 ppg mud: that weight comes from barite.",
    related: ["hopper", "mud"],
  },
  {
    id: "chemicals",
    name: "Mud chemicals & sack store",
    area: "circulating",
    summary: "Pallets of polymers, bentonite, caustic, lime, lost-circulation material and other additives.",
    how: [
      "The mud engineer tests the mud at least twice per tour (density, viscosity, gels, fluid loss, pH, chlorides, solids) and adjusts the recipe. Typical products: bentonite and xanthan for viscosity, PAC and starch for fluid loss, KCl and glycols for shale inhibition, caustic and lime for pH, calcium carbonate, fibre and graphite as LCM.",
    ],
    related: ["hopper", "mud", "lcm"],
  },
  {
    id: "mud",
    name: "Drilling fluid (mud)",
    area: "circulating",
    summary: "The fluid circulated through the well: it controls pressure, carries cuttings, cools the bit and protects the hole.",
    how: [
      "Hydrostatic pressure from the mud column, 0.052 × mud weight (ppg) × TVD (ft), holds back formation fluids. It must stay above pore pressure and below fracture pressure, and that window narrows with depth.",
      "Water-based muds are cheaper. Oil- or synthetic-based muds give better lubricity and shale stability. The filter cake the mud lays on permeable walls limits fluid loss and differential sticking.",
    ],
    specs: [["Hydrostatic", "0.052 × MW × TVD"], ["ECD", "MW + annular friction ÷ (0.052 × TVD)"]],
    here: "Mud weight is the main well-control lever in the console. Watch the pore and fracture lines on the window chart.",
    watch: ["Too light: kick. Too heavy: losses and differential sticking.", "High ECD while drilling can fracture the shoe."],
    related: ["mudtanks", "barite", "kick"],
  },
  {
    id: "flowline",
    name: "Flow line & bell nipple",
    area: "circulating",
    summary: "The large pipe carrying returns from the top of the BOP to the shakers.",
    how: [
      "The bell nipple on top of the annular catches mud coming up the annulus. It drains by gravity down the inclined flow line to the possum belly on the shakers.",
      "A paddle or Coriolis flow-out sensor in the flow line is the fastest kick detector on the rig.",
    ],
    here: "Flow out is shown against flow in. Flow out above flow in with the pumps steady means the well is flowing.",
    related: ["shaker", "gastrap", "bop"],
  },
  {
    id: "triptank",
    name: "Trip tank",
    area: "circulating",
    summary: "A small, tall, calibrated tank used to keep the hole full and measure displacement while tripping.",
    how: [
      "When pipe comes out, the hole needs mud to replace the steel volume. The trip tank pump circulates across the bell nipple, and the small cross-section makes a few barrels show clearly on the gauge.",
      "The trip sheet compares what the hole took with what it should take. Taking too little on a trip out means swabbing, so the well may be flowing.",
    ],
    specs: [["Volume", "about 20 to 40 bbl"], ["Resolution", "fractions of a barrel"]],
    watch: ["Hole not taking the right fill: stop, flow check, run back to bottom if needed."],
    related: ["mudtanks", "kick"],
  },
  {
    id: "watertanks",
    name: "Water tanks",
    area: "circulating",
    summary: "Storage for drill water used to build mud, wash down and for cement mix water.",
    how: ["Water quality matters. Hardness and chlorides change how mud chemicals and cement behave, so the mud and cement labs test it."],
    envs: LAND,
    related: ["mud", "cementunit"],
  },

  /* ---------------------------- solids control ---------------------------- */
  {
    id: "shaker",
    name: "Shale shakers",
    area: "solids",
    summary: "Vibrating screens that take the cuttings out of the returning mud: the first and most important solids control.",
    how: [
      "Returns spread over fine mesh screens vibrating in a linear motion at several g. Liquid falls through to the tank and cuttings walk off the end into the cuttings chute.",
      "Screen API size is a trade-off: finer screens remove more solids but can't take full flow. The mud logger takes cuttings samples here.",
    ],
    specs: [["Screens", "API 140 to 230 typical"], ["Acceleration", "about 6 to 8 g"]],
    here: "Cuttings rate on the console is what comes over these screens. Cavings that are large and splintery mean the hole is unstable.",
    watch: ["Mud running off the end: screens blinded or flow too high.", "Large angular cavings: wellbore instability."],
    related: ["sample", "degasser", "desander", "cuttings"],
  },
  {
    id: "degasser",
    name: "Vacuum degasser",
    area: "solids",
    summary: "Removes entrained gas from the mud so the pumps don't gas-lock and the mud weight stays true.",
    how: [
      "Gas-cut mud is drawn into a vacuum vessel and spread thin over baffles. The low pressure lets the bubbles break out, and they are vented to a safe area.",
      "Gas cut lowers the density of the mud. Pumping it back down would reduce the hydrostatic pressure and could cause a kick.",
    ],
    here: "Works after background gas rises in the overpressured shale.",
    related: ["mgs", "shaker", "gastrap"],
  },
  {
    id: "desander",
    name: "Desander & desilter",
    area: "solids",
    aka: "Hydrocyclones",
    summary: "Banks of cones that spin finer sand and silt out of the mud after the shakers.",
    how: [
      "A centrifugal pump feeds mud tangentially into each cone. The spin throws heavy particles to the wall and out of the bottom (underflow). Clean mud leaves through the top (overflow).",
      "Desanders (10 to 12 in cones) cut at about 45 to 75 microns. Desilters (4 in cones) cut at about 15 to 35 microns. In weighted mud they would also throw away barite, which is why a mud cleaner is used there.",
    ],
    specs: [["Desander cut point", "about 45 to 75 µm"], ["Desilter cut point", "about 15 to 35 µm"]],
    related: ["mudcleaner", "centrifuge", "shaker"],
  },
  {
    id: "mudcleaner",
    name: "Mud cleaner",
    area: "solids",
    summary: "A desilter cone bank mounted over a fine shaker screen, so barite is kept and drilled solids are dumped.",
    how: ["The cone underflow lands on a very fine screen. Barite-sized particles pass through back to the system and coarser drilled solids are discarded. It is used once the mud is weighted."],
    related: ["desander", "centrifuge"],
  },
  {
    id: "centrifuge",
    name: "Decanter centrifuge",
    area: "solids",
    summary: "A high-speed spinning bowl that strips the finest solids, or recovers barite, from the mud.",
    how: [
      "The bowl spins at about 1,800 to 3,200 rpm. A scroll turning slightly slower conveys the settled solids out of one end while liquid leaves the other.",
      "Run at low speed on weighted mud it recovers barite and dumps the fine liquid. Run at high speed on unweighted mud it removes colloidal drilled solids that would otherwise raise viscosity.",
    ],
    specs: [["Bowl speed", "1,800 to 3,200 rpm"], ["G-force", "about 700 to 2,000 g"], ["Cut point", "down to about 2 to 5 µm"]],
    related: ["mudcleaner", "mud"],
  },
  {
    id: "cuttings",
    name: "Cuttings bins & handling",
    area: "solids",
    summary: "Skips and dryers that collect cuttings for transport, treatment or disposal.",
    how: [
      "Cuttings from the shakers and solids-control equipment are conveyed or dropped into bins. With oil-based mud, a vertical cuttings dryer reduces oil on cuttings before disposal.",
      "Waste is tracked for environmental compliance. Onshore it often goes to a lined pit or a treatment facility. Offshore it is skipped and shipped in, or re-injected.",
    ],
    envs: LAND,
    related: ["shaker"],
  },

  /* ---------------------------- mud logging ---------------------------- */
  {
    id: "mudlog",
    name: "Mud-logging unit",
    area: "mudlog",
    summary: "The cabin where geologists watch gas, cuttings and drilling data in real time to describe the rocks and spot hazards.",
    how: [
      "The unit gathers sensor data (depth, ROP, WOB, RPM, torque, SPP, pit volumes, flow, mud density and temperature) and runs the gas detection system. Logging geologists describe cuttings under a microscope and build the mud log: lithology, gas and shows against depth.",
      "Cuttings take time to travel up the annulus (lag time). The unit lags every sample back to the depth it was drilled, using pump strokes.",
    ],
    specs: [["Gas detection", "total gas (FID) plus C1 to C5 chromatograph"], ["Sampling interval", "every 10 to 30 ft"]],
    here: "The lithology strip and gas readings in your log come from this unit.",
    watch: ["Rising connection gas and background gas: approaching overpressure.", "A drilling break with a gas show at the top of the reservoir."],
    related: ["gastrap", "sample", "shaker", "doghouse"],
  },
  {
    id: "gastrap",
    name: "Gas trap",
    area: "mudlog",
    summary: "An agitator in the possum belly that knocks gas out of the returning mud and sends it to the logging unit.",
    how: [
      "The trap stirs a constant volume of returns. Released gas is sucked through a sample line to the unit's total-gas detector and chromatograph, which split it into methane through pentane.",
      "Gas ratios (for example wetness and balance) help tell gas from oil zones, and trip and connection gas peaks show how close the mud weight is to pore pressure.",
    ],
    related: ["mudlog", "flowline", "degasser"],
  },
  {
    id: "sample",
    name: "Cuttings samples",
    area: "mudlog",
    summary: "Washed and dried rock chips caught at the shakers at fixed intervals.",
    how: [
      "The sample catcher takes cuttings from below the shaker screens, washes off the mud and splits them into wet, dried and geochemistry sets. The geologist checks them under UV light for oil fluorescence and with acid for carbonates.",
    ],
    related: ["mudlog", "shaker"],
  },

  /* ---------------------------- well control ---------------------------- */
  {
    id: "bop",
    name: "BOP stack",
    area: "wellcontrol",
    aka: "Blowout preventer",
    summary: "The stack of valves on the wellhead that can seal the well under full pressure, with or without pipe in the hole.",
    how: [
      "From the top down: an annular preventer (a rubber element that closes on any shape), pipe rams sized for the drill pipe, blind or blind-shear rams that cut the pipe and seal the open hole, and the drilling spool with choke and kill outlets.",
      "The stack is pressure-tested when it is installed and at regular intervals, and function-tested every week. It is closed by hydraulic fluid from the accumulator.",
    ],
    specs: [["Working pressure (this well)", "5,000 psi"], ["Bore", "13-5/8 in"], ["Closing time", "under 30 s for rams"]],
    here: "Nippled up during rig-up. On a kick you shut it in, read SIDPP and SICP, and kill the well through the choke.",
    watch: ["Shut in fast: every barrel of influx raises the casing pressure.", "Space out so no tool joint sits across the rams."],
    envs: LAND,
    related: ["accumulator", "choke", "mgs", "kick"],
  },
  {
    id: "accumulator",
    name: "Accumulator unit",
    area: "wellcontrol",
    aka: "Koomey unit",
    summary: "Banks of nitrogen-charged bottles that store hydraulic energy to close the BOP even with rig power lost.",
    how: [
      "Electric and air pumps charge the bottles to about 3,000 psi. Opening a valve on the panel sends that stored fluid to the chosen preventer.",
      "The bank must hold enough usable fluid to close and open every preventer and still have pressure left over, without recharging.",
    ],
    specs: [["Operating pressure", "3,000 psi"], ["Pre-charge", "about 1,000 psi nitrogen"]],
    related: ["bop"],
  },
  {
    id: "choke",
    name: "Choke manifold",
    area: "wellcontrol",
    summary: "Valves and adjustable chokes used to hold back-pressure on the well while a kick is circulated out.",
    how: [
      "During a kill, returns leave the BOP through the choke line. The choke operator opens and closes the adjustable choke to keep bottom-hole pressure constant: drill-pipe pressure follows the kill schedule while kill mud goes down and the influx comes up.",
      "Methods: Driller's (circulate the kick out first, then kill) or Wait-and-Weight (mix kill mud first, then circulate once).",
    ],
    specs: [["Rating", "matches the BOP (5,000 psi)"], ["Chokes", "one remote hydraulic, one manual"]],
    here: "The Kill task uses this manifold.",
    watch: ["Gas expanding near surface: casing pressure rises fast, so hold drill-pipe pressure, not casing pressure.", "Never exceed MAASP at the shoe."],
    related: ["bop", "mgs", "kick"],
  },
  {
    id: "mgs",
    name: "Mud-gas separator",
    area: "wellcontrol",
    aka: "Poor boy degasser, gas buster",
    summary: "A tall open vessel after the choke that separates free gas from the mud during a kill and vents it high and safe.",
    how: [
      "Returns from the choke hit a baffle inside the vessel. Gas rises up the vent line (to the flare or above the mast) and mud drains through a liquid seal (U-tube) to the shakers.",
      "Its size limits how fast gas can be handled. If the liquid seal is blown, gas enters the mud tanks.",
    ],
    related: ["choke", "degasser", "flarepit"],
  },
  {
    id: "flarepit",
    name: "Burn pit / flare",
    area: "wellcontrol",
    summary: "A lined pit and flare line where gas from well tests and kills is burned away from the rig.",
    how: ["Gas from the separator or a test is piped well away from the rig and lit by a pilot. Burning it is far safer than venting a gas cloud on location."],
    here: "Lights up during the well test (Flow test) and gas kills.",
    envs: LAND,
    related: ["mgs", "welltest"],
  },
  {
    id: "kick",
    name: "Kick & well control",
    area: "wellcontrol",
    summary: "An unplanned flow of formation fluid into the well because the mud pressure fell below pore pressure.",
    how: [
      "Signs: drilling break (sudden ROP increase), flow-out up, pit gain, well flowing with pumps off, pump pressure dropping, gas-cut mud. Response: pick up off bottom, stop the pumps, flow check, shut in.",
      "Kill mud weight = current MW + SIDPP ÷ (0.052 × TVD). The kill circulates that mud down while the choke holds bottom-hole pressure constant.",
    ],
    specs: [["Kill MW", "MW + SIDPP / (0.052 × TVD)"], ["MAASP", "(FG − MW) × 0.052 × shoe TVD"]],
    here: "The Kick scenario puts you through shut-in and kill.",
    related: ["bop", "choke", "mud", "triptank"],
  },
  {
    id: "diverter",
    name: "Diverter",
    area: "wellcontrol",
    summary: "A low-pressure annular and large vent lines used before the BOP is installed, to steer shallow gas away from the rig.",
    how: ["In top hole the formations are too weak to shut in. If shallow gas flows, the diverter closes and sends it overboard, downwind, instead of trying to contain it."],
    envs: SEA,
    related: ["bop", "conductor"],
  },

  /* ---------------------------- cementing ---------------------------- */
  {
    id: "cementunit",
    name: "Cementing unit",
    area: "cementing",
    summary: "A skid with high-pressure pumps and a recirculating mixer that mixes cement slurry and pumps it down the casing.",
    how: [
      "Dry cement blend from the silos is mixed with water in a recirculating mixer, and an inline densitometer controls the slurry density. Triplex pumps then send it down through the cement head at up to about 10,000 psi.",
      "A typical job: pressure-test the lines, pump spacer, drop the bottom plug, pump lead and tail slurry, drop the top plug and displace it with mud until it bumps on the float collar.",
    ],
    specs: [["Pressure", "up to 10,000 to 15,000 psi"], ["Mix rate", "up to about 8 bbl/min"], ["Slurry density", "12 to 16.4 ppg"]],
    here: "Cementing is the last step of each casing task: the string is run, then cemented to isolate the section.",
    watch: ["Losses while cementing mean the top of cement ends up low.", "A bumped plug with no float holding means flow back up the casing."],
    envs: LAND,
    related: ["silos", "batchmixer", "cementhead", "float"],
  },
  {
    id: "silos",
    name: "Bulk cement silos",
    area: "cementing",
    summary: "Upright pressurised silos holding dry cement and blended additives on location.",
    how: ["Class G or H cement is blended with additives (retarders, fluid-loss agents, extenders, silica for hot wells) and blown to the unit by air. The volume on site has to cover the slurry plus excess for washouts."],
    specs: [["Capacity", "about 1,000 to 1,500 ft³ each"], ["Cement", "API Class G / H"]],
    envs: LAND,
    related: ["cementunit"],
  },
  {
    id: "batchmixer",
    name: "Batch mixer",
    area: "cementing",
    summary: "Agitated tanks where a whole slurry or spacer volume is mixed and checked before pumping.",
    how: ["Batch mixing gives a very even density for critical jobs such as plugs, squeezes and small tail volumes. It is also used to pre-mix spacers and mud-removal fluids."],
    envs: LAND,
    related: ["cementunit"],
  },
  {
    id: "cementhead",
    name: "Cement head & plugs",
    area: "cementing",
    summary: "A plug container screwed onto the casing that releases the wiper plugs on cue.",
    how: [
      "The bottom plug wipes mud off the casing wall ahead of the cement and ruptures when it lands on the float collar. The top plug follows the cement and seals when it bumps, so a pressure rise at the expected volume confirms displacement.",
    ],
    related: ["float", "cementunit"],
  },
  {
    id: "cement",
    name: "Primary cement job",
    area: "cementing",
    summary: "Cement placed between the casing and the hole to support the pipe and seal off zones from each other.",
    how: [
      "Good isolation needs centralised casing, clean hole, mud removed by spacers and turbulent flow, and slurry with the right thickening time. The top of cement is planned to cover every permeable zone and overlap the previous shoe where needed.",
      "After waiting on cement, the shoe is drilled out and a leak-off or formation integrity test proves the new shoe strength.",
    ],
    specs: [["Wait on cement", "about 8 to 12 h before drilling out"], ["Check", "LOT / FIT after drill-out"]],
    related: ["cementunit", "centralizer", "float", "casing"],
  },

  /* ---------------------------- casing ---------------------------- */
  {
    id: "casing",
    name: "Casing strings",
    area: "casing",
    summary: "Steel pipe run and cemented in the hole section by section to protect it and give a pressure barrier.",
    how: [
      "Each string is designed for burst (inside pressure), collapse (outside pressure) and tension (its own weight). The design uses the pore and fracture gradients, with safety factors. Grade (for example K-55, L-80, P-110) and weight per foot set the strength.",
      "Here: 30\" conductor, 13-3/8\" surface casing to 1,500 ft, 9-5/8\" intermediate to 7,250 ft and 7\" production casing to TD. Each shoe is placed in competent rock to stand the mud weight of the next section.",
    ],
    specs: [["Surface", "13-3/8\" in 17-1/2\" hole"], ["Intermediate", "9-5/8\" in 12-1/4\" hole"], ["Production", "7\" in 8-1/2\" hole"]],
    here: "Run casing tasks appear when each section reaches its planned depth.",
    watch: ["Running too fast surges the formation and causes losses.", "Fill the casing as it runs unless it has auto-fill floats."],
    related: ["casingtong", "centralizer", "float", "cement", "wellhead"],
  },
  {
    id: "casingtong",
    name: "Casing tong & power unit",
    area: "casing",
    summary: "A hydraulic power tong that spins and torques each casing connection, with its own hydraulic power unit (HPU).",
    how: [
      "Casing connections must be made up to a precise torque, and premium connections need a torque-turn graph to prove the shoulder seal. A computer on the tong records every connection.",
      "Many rigs now use a casing running tool on the top drive, which grips the casing so it can be rotated and circulated while running.",
    ],
    envs: LAND,
    related: ["casing", "tongs"],
  },
  {
    id: "centralizer",
    name: "Centralizers & float equipment",
    area: "casing",
    summary: "Bow-spring or rigid collars that hold the casing in the middle of the hole so cement surrounds it evenly.",
    how: ["Casing lying on the low side leaves a mud channel that cement can't displace. Centralizers, with a standoff of 70% or more, are spaced by software from the hole survey."],
    envs: LAND,
    related: ["casing", "float", "cement"],
  },
  {
    id: "float",
    name: "Float shoe & float collar",
    area: "casing",
    summary: "Check valves at the bottom of the casing that stop cement flowing back up inside once pumping stops.",
    how: ["The guide shoe has a rounded nose to steer the casing past ledges. The float collar, one or two joints up, catches the plugs. The cement left between them (the shoe track) keeps a good-quality seal at the shoe."],
    related: ["casing", "cementhead"],
  },
  {
    id: "wellhead",
    name: "Wellhead",
    area: "casing",
    summary: "The spools on top of the surface casing that hang each casing string and give a seal and connection point for the BOP and the tree.",
    how: ["The casing head is welded or threaded onto the surface casing. Each later string hangs in a casing hanger inside a spool, with annulus outlets and seals. The tubing head on top finally carries the completion and the Christmas tree."],
    related: ["casing", "bop", "tree"],
  },
  {
    id: "cellar",
    name: "Cellar & conductor slots",
    area: "casing",
    summary: "The concrete-lined pit under the rig that gives room for the wellheads, with four conductor slots on this pad.",
    how: ["Conductor pipe (20 to 30 in) is driven or augered in before the rig arrives. It stops the loose surface soil caving and gives the first flow path back to the pits. A long cellar lets several wells share one location and one rig move."],
    here: "Four slots: each well you drill uses the next one, and the rig walks between them.",
    envs: LAND,
    related: ["substructure", "wellhead"],
  },

  /* ---------------------------- fishing ---------------------------- */
  {
    id: "fishing",
    name: "Fishing tool basket",
    area: "fishing",
    summary: "The rack of recovery tools kept on location for anything lost or stuck in the hole.",
    how: [
      "Fishing means getting back a fish, anything left downhole: a parted string, a dropped tool or junk such as bit cones. The fishing supervisor measures every tool on surface, so the depth of the fish top and how it is caught are known exactly.",
      "The choice depends on the fish: overshot or spear for tubulars, washover pipe if it is stuck, magnet, junk basket or mill for junk. If fishing costs more than it saves, the hole is plugged back and sidetracked.",
    ],
    here: "Twist-off and junk scenarios let you pick each of these tools.",
    envs: LAND,
    related: ["overshot", "spear", "jars", "basket", "magnet", "mill", "washover", "whipstock"],
  },
  {
    id: "overshot",
    name: "Overshot",
    area: "fishing",
    summary: "A tool that slides over the outside of a fish and grips it with a basket or spiral grapple.",
    how: ["The guide shoe is turned over the fish top. Right-hand rotation and set-down weight let the grapple swallow it, and a straight pull sets the wicker grip. A packoff seals around the fish so you can circulate through it, and a release is possible by right-hand rotation while slacking off."],
    specs: [["Catch range", "sized to the fish OD ±1/16 in"]],
    here: "The overshot task tries to latch the top of the parted string.",
    related: ["fishing", "jars", "dress"],
  },
  {
    id: "spear",
    name: "Spear",
    area: "fishing",
    summary: "A tool that goes inside a fish (pipe or casing) and grips it from the inside.",
    how: ["Used when the fish top is too big for an overshot to cover, or is flared. A releasing spear can be let go by rotation if the fish won't come free."],
    related: ["overshot", "fishing"],
  },
  {
    id: "jars",
    name: "Fishing / drilling jars",
    area: "fishing",
    summary: "A tool that stores stretch in the string and releases it as a sharp hammer blow to free stuck pipe.",
    how: [
      "Pull (or slack off) to load the string. A hydraulic or mechanical latch holds until the set load, then releases, and the mandrel slams into its anvil. An accelerator above it boosts the impact.",
      "Jar up for a string stuck by pack-off below. Jar down for differential sticking or when the stuck point is above.",
    ],
    specs: [["Up-jar impact", "several hundred thousand lbf"]],
    here: "Free stuck pipe and jarring on the fish both use jars. Each blow shows as a shock up the string.",
    related: ["fishing", "overshot"],
  },
  {
    id: "basket",
    name: "Junk basket",
    area: "fishing",
    summary: "Catches small junk such as bit cones, inserts and hand tools from the bottom of the hole.",
    how: ["A reverse-circulating junk basket jets fluid down and back up through the tool, sweeping junk into a barrel where fingers trap it. A core-type basket cuts a short core of rock with junk on top."],
    related: ["magnet", "mill", "fishing"],
  },
  {
    id: "magnet",
    name: "Fishing magnet",
    area: "fishing",
    summary: "A permanent magnet run on pipe or wireline to pick up small steel junk.",
    how: ["A strong magnet in a non-magnetic sleeve sits on the junk while mud circulates to clean the bottom, then is pulled. It is used for small steel pieces that the bit would otherwise grind on."],
    related: ["basket", "fishing"],
  },
  {
    id: "mill",
    name: "Junk mill",
    area: "fishing",
    summary: "A flat-bottomed tool dressed with tungsten carbide that grinds junk or a fish into cuttings.",
    how: ["When junk can't be picked up, the mill cuts it into small swarf that the mud carries to surface. A ditch magnet in the flow line catches the steel. Milling is slow, but it can always make progress."],
    related: ["basket", "dress", "fishing"],
  },
  {
    id: "dress",
    name: "Dress mill",
    area: "fishing",
    summary: "Mills a ragged fish top so an overshot can catch it.",
    how: ["A twisted-off joint often leaves a torn, flared top. A dress or skirted mill trims it round and smooth so the grapple seats properly."],
    related: ["overshot", "mill"],
  },
  {
    id: "washover",
    name: "Washover pipe",
    area: "fishing",
    summary: "Large-diameter pipe with a cutting shoe that drills over a stuck fish to free it.",
    how: ["The washpipe swallows the fish and cuts away the rock, cuttings or cement holding it, a few joints at a time. Then the fish can be caught with an overshot or spear. It needs clearance between fish and hole."],
    related: ["overshot", "fishing"],
  },
  {
    id: "whipstock",
    name: "Whipstock & sidetrack",
    area: "fishing",
    summary: "A wedge set in the hole (or a cement plug) to kick the bit off sideways and drill a new hole around a lost fish.",
    how: [
      "Open-hole sidetracks set a cement plug above the fish and time-drill off it. In cased hole a whipstock is anchored and a window mill cuts through the casing. The new hole then follows its own path to the target.",
    ],
    here: "Plug back and sidetrack is the fallback when fishing fails or takes too long.",
    related: ["fishing", "mill"],
  },

  /* ---------------------------- downhole ---------------------------- */
  {
    id: "bit",
    name: "Drill bit",
    area: "downhole",
    summary: "Cuts the rock. PDC bits shear it with diamond cutters, roller-cone bits crush and gouge it.",
    how: [
      "PDC (polycrystalline diamond compact) bits have fixed blades and no moving parts. They are fast in shale and sand. Roller-cone (tricone) bits suit hard, broken rock and limestone. Nozzles set how hydraulic energy cleans the face.",
      "Wear is graded with the IADC dull grading system. A worn bit drills slowly and must be tripped out.",
    ],
    specs: [["Sizes here", "17-1/2\", 12-1/4\", 8-1/2\""], ["Typical WOB", "15 to 45 klbf"]],
    here: "Bit wear builds as you drill. Trip for a new bit when ROP falls.",
    related: ["bha", "motor", "mwd"],
  },
  {
    id: "bha",
    name: "Bottom-hole assembly",
    area: "downhole",
    aka: "BHA",
    summary: "The heavy lower part of the string: bit, motor or rotary steerable, stabilisers, MWD and drill collars.",
    how: [
      "Drill collars and heavy-weight pipe provide weight on bit, so the drill pipe above stays in tension. Stabilisers set how the BHA builds, drops or holds angle.",
      "Directional BHAs use a bent-housing motor or a rotary steerable system to steer the well along the plan.",
    ],
    related: ["bit", "motor", "mwd", "drillpipe"],
  },
  {
    id: "motor",
    name: "Mud motor / RSS",
    area: "downhole",
    summary: "A downhole motor driven by mud flow (or a rotary steerable tool) that turns and steers the bit.",
    how: [
      "A positive-displacement motor has a lobed rotor in a rubber stator: mud flow turns it. A small bend in the housing points the bit. Sliding without string rotation steers. Rotating drills straight.",
      "A rotary steerable system (RSS) steers while the whole string rotates, giving a smoother hole and better cleaning.",
    ],
    related: ["bha", "mwd"],
  },
  {
    id: "mwd",
    name: "MWD / LWD",
    area: "downhole",
    summary: "Sensors behind the bit that send inclination, azimuth and formation logs to surface while drilling.",
    how: [
      "Measurement-while-drilling surveys the hole direction. Logging-while-drilling adds gamma ray, resistivity, density and neutron. Data goes to surface by mud-pulse telemetry, pressure pulses in the mud column decoded at the standpipe.",
    ],
    here: "The gamma and resistivity tracks in your log come from LWD.",
    related: ["bha", "wireline"],
  },
  {
    id: "drillpipe",
    name: "Drill pipe",
    area: "downhole",
    summary: "The long, light tubes that connect the surface to the BHA, carry mud and transmit torque.",
    how: ["Each joint (range 2, about 31 ft) has heavy tool joints at each end with rotary shouldered threads. Grade S-135 is common. Inspection classes it by remaining wall."],
    specs: [["Size here", "5\" 19.5 lb/ft S-135"], ["Joint length", "about 31 ft"]],
    watch: ["Fatigue from rotating in doglegs.", "A washout through the wall becomes a twist-off."],
    related: ["bha", "piperack"],
  },
  {
    id: "wireline",
    name: "Wireline logging",
    area: "downhole",
    summary: "Instruments lowered on an electric cable after drilling to measure the rock and fluid properties precisely.",
    how: [
      "A logging truck or unit runs a tool string such as gamma ray, resistivity, density, neutron and sonic. Then it runs pressure testers and sampling tools to prove fluid contacts and take reservoir fluid samples.",
      "Porosity and resistivity give water saturation (Archie). Pressure points give the fluid gradients and contacts.",
    ],
    here: "The Logs task runs the tools in and logs up from TD.",
    related: ["mwd", "welltest"],
  },
  {
    id: "welltest",
    name: "Well test",
    area: "downhole",
    summary: "Flowing the discovered zone at controlled rates to measure productivity and reservoir size.",
    how: ["Temporary surface equipment includes the test tree, choke manifold, test separator, tanks and burner. Flow and shut-in periods give pressure build-ups that show permeability, skin and boundaries."],
    here: "Flow test in the Evaluate phase. The flare burns the test gas.",
    related: ["wireline", "flarepit", "testsep"],
  },
  {
    id: "perforating",
    name: "Perforating guns",
    area: "downhole",
    summary: "Shaped explosive charges that punch holes through casing and cement into the reservoir.",
    how: ["Each charge fires a jet that tunnels deep into the rock. Shot density, phasing and penetration control how freely the well produces. Guns are run on wireline or on tubing (TCP)."],
    here: "Perforate task, after the completion is in.",
    related: ["completion"],
  },
  {
    id: "completion",
    name: "Completion & tubing",
    area: "downhole",
    summary: "The production tubing, packer and safety valve that carry oil to surface and protect the casing.",
    how: ["The packer seals the annulus above the reservoir. The tubing carries flow with a subsurface safety valve near the top. Gauges, sand control or an ESP can be part of the string."],
    here: "Brine, Run tubing, Perforate and Tree tasks build it.",
    related: ["tree", "esp", "perforating"],
  },
  {
    id: "esp",
    name: "Electric submersible pump",
    area: "downhole",
    summary: "A multi-stage centrifugal pump at the bottom of the tubing that lifts fluid when the reservoir can't push it up alone.",
    how: ["A motor at the bottom drives stacked impellers, powered by a cable from surface. A variable-speed drive tunes the rate. ESPs are used as water cut rises and reservoir pressure falls."],
    here: "Install the ESP when the well dies from water cut.",
    related: ["completion"],
  },

  /* ---------------------------- power & site ---------------------------- */
  {
    id: "gensets",
    name: "Generator sets",
    area: "power",
    summary: "Diesel or gas engines driving generators that power the whole rig.",
    how: ["Three to five sets of about 1,500 kW run in parallel on a common bus. The power management system starts and stops engines to match the load. Pumps, top drive and drawworks take the most."],
    specs: [["Units", "4 × about 1,500 kW"], ["Fuel", "about 25 to 40 bbl/day diesel"]],
    related: ["vfd", "fuel"],
  },
  {
    id: "vfd",
    name: "VFD house",
    area: "power",
    summary: "The electrical building that converts generator power into variable-speed drive for the AC motors.",
    how: ["Variable-frequency drives feed the drawworks, top drive and mud pumps, giving smooth speed control and regenerative braking. The motor control centre feeds everything else."],
    envs: LAND,
    related: ["gensets"],
  },
  {
    id: "fuel",
    name: "Fuel tanks",
    area: "power",
    summary: "Double-walled diesel storage for the engines and equipment.",
    how: ["Kept inside a bund (spill wall) away from the well. Usage is tracked daily, since fuel is one of the largest operating costs."],
    envs: LAND,
    related: ["gensets"],
  },
  {
    id: "camp",
    name: "Camp & offices",
    area: "power",
    summary: "Accommodation and offices for the crews, company man, toolpusher and service companies.",
    how: ["Two crews work 12-hour tours. The company man (operator's representative) and the toolpusher (contractor's rig manager) run the operation from the offices, and the morning report goes out from here daily."],
    envs: LAND,
  },
  {
    id: "lights",
    name: "Light towers",
    area: "power",
    summary: "Mast lights that keep the location lit for 24-hour operations.",
    how: ["Drilling never stops for the night. The location, walkways and stairs must be lit to standard, with explosion-proof fittings near the well."],
    envs: LAND,
  },

  /* ---------------------------- offshore rigs ---------------------------- */
  {
    id: "legs",
    name: "Jack-up legs & spud cans",
    area: "offshore",
    summary: "Three lattice legs with conical feet that lower to the seabed and lift the hull clear of the waves.",
    how: [
      "The rig is towed afloat with legs raised. On location, rack-and-pinion jacks drive the legs down until the spud cans penetrate the seabed. Then the hull is jacked up and preloaded with seawater to test the foundation.",
      "Punch-through, sudden penetration into a weak layer, is the main hazard, so a site survey checks the soil first.",
    ],
    specs: [["Water depth", "up to about 400 ft"], ["Air gap", "about 50 ft above waves"]],
    envs: JU,
    related: ["hull", "cantilever"],
  },
  {
    id: "hull",
    name: "Hull & preload",
    area: "offshore",
    summary: "The triangular buoyant hull holding the machinery, tanks and deck.",
    how: ["The hull floats the rig under tow. Once jacked up, it holds pumps, mud pits, bulk tanks and engines below the main deck."],
    envs: JU,
    related: ["legs"],
  },
  {
    id: "cantilever",
    name: "Cantilever",
    area: "offshore",
    summary: "The beam that slides the drill floor out over the stern so the rig can drill over a platform or open water.",
    how: ["The cantilever skids out and sideways, so one jack-up can reach many conductor slots on a platform."],
    envs: JU,
    related: ["legs", "conductor"],
  },
  {
    id: "conductor",
    name: "Conductor (offshore)",
    area: "offshore",
    summary: "The 30\" pipe from the seabed to the drill floor that gives the first returns path on a jack-up.",
    how: ["It is driven or drilled in. The diverter, then the surface BOP, sits on top of it at the floor."],
    envs: JU,
    related: ["diverter", "cantilever"],
  },
  {
    id: "quarters",
    name: "Living quarters",
    area: "offshore",
    summary: "The accommodation block for up to 120 or more people, with the radio room and the muster stations.",
    how: ["It is built as a temporary safe refuge: fire-rated walls, its own air supply and lifeboats close by."],
    envs: SEA,
    related: ["lifeboat", "helideck"],
  },
  {
    id: "helideck",
    name: "Helideck",
    area: "offshore",
    summary: "The landing pad for crew-change helicopters.",
    how: ["Sized for the largest helicopter used, with firefighting foam monitors, a perimeter net and status lights. Crew changes typically follow a 14/14 or 21/21 rotation."],
    envs: SEA,
    related: ["quarters"],
  },
  {
    id: "cranes",
    name: "Pedestal cranes",
    area: "offshore",
    summary: "Lift casing, containers and bulk hoses between the deck and supply vessels.",
    how: ["Offshore lifts are planned for the sea state. Dynamic loads from the vessel heave can exceed the static weight."],
    envs: SEA,
  },
  {
    id: "lifeboat",
    name: "Lifeboats",
    area: "offshore",
    summary: "Enclosed, fire-protected lifeboats for evacuating the installation.",
    how: ["There is capacity for everyone on board on each side. Drills are run weekly so every person knows their muster station."],
    envs: SEA,
  },
  {
    id: "boomflare",
    name: "Burner booms",
    area: "offshore",
    summary: "Long booms over the side that carry burners for well-test oil and gas.",
    how: ["Water curtains cool the hull while the burners atomise and burn test crude, so nothing is spilled to sea."],
    envs: SEA,
    related: ["welltest"],
  },
  {
    id: "mudmodule",
    name: "Mud module",
    area: "offshore",
    summary: "The enclosed mud system offshore: pits, pumps, shakers and mixing, packed into the hull or deck.",
    how: ["The same functions as on land, but in a compact, ventilated area with gas detection. Cuttings are shipped ashore or re-injected."],
    envs: SEA,
    related: ["mudtanks", "shaker", "mudpump"],
  },
  {
    id: "pontoons",
    name: "Pontoons & columns",
    area: "offshore",
    summary: "The submerged pontoons and tall columns that make a semi-submersible stable in big seas.",
    how: ["Ballasting down puts the pontoons deep below the waves, so the rig's motion is small. The column area at the waterline is small, which gives a long natural period, out of tune with most waves."],
    envs: SS,
    related: ["moorings"],
  },
  {
    id: "moorings",
    name: "Mooring system",
    area: "offshore",
    summary: "Eight chain and wire lines to anchors on the seabed that hold the semi-sub over the well.",
    how: ["Anchor handling vessels lay and pretension the anchors. Winches on the columns adjust the line tension to keep the rig within a few percent of water depth of the well. Dynamically positioned rigs use thrusters instead."],
    envs: SS,
    related: ["pontoons", "riser"],
  },
  {
    id: "riser",
    name: "Marine riser",
    area: "offshore",
    summary: "The large pipe connecting the subsea BOP to the rig, bringing mud returns back to surface.",
    how: ["Joints with buoyancy modules hang from tensioners that follow the rig's heave. A telescopic joint takes up the stroke. Choke, kill and booster lines run along the outside."],
    specs: [["OD", "21 in"], ["Buoyancy", "syntactic foam modules"]],
    envs: SS,
    related: ["subseabop", "moorings"],
  },
  {
    id: "subseabop",
    name: "Subsea BOP",
    area: "offshore",
    summary: "The BOP stack on the seabed wellhead, controlled by multiplexed electro-hydraulic pods.",
    how: [
      "Two redundant control pods take signals from surface and fire valves using hydraulic fluid stored in subsea accumulators. Blind-shear rams can cut the pipe and seal. An emergency disconnect (EDS) unlatches the riser if the rig drifts off.",
      "An ROV can operate key functions directly as a back-up.",
    ],
    specs: [["Working pressure", "10,000 to 15,000 psi"], ["Bore", "18-3/4 in"]],
    envs: SS,
    related: ["riser", "bop", "rov"],
  },
  {
    id: "rov",
    name: "ROV",
    area: "offshore",
    summary: "A remotely operated vehicle that inspects and works on subsea equipment.",
    how: ["It is controlled from the surface through an umbilical, with cameras, sonar and manipulator arms. It can turn valves, install trees, check the BOP and watch the riser."],
    envs: SS,
    related: ["subseabop", "subseatree"],
  },

  /* ---------------------------- production ---------------------------- */
  {
    id: "tree",
    name: "Christmas tree",
    area: "production",
    summary: "The valve assembly on the wellhead that controls and shuts in the producing well.",
    how: [
      "Master valves (one hydraulically actuated, failing closed) hold the well. The wing valve leads to the production choke and flowline. The swab valve on top gives vertical access for wireline.",
      "The surface safety valve closes automatically on high or low pressure, fire or emergency shutdown.",
    ],
    specs: [["Rating", "5,000 psi"], ["Valves", "upper/lower master, wing, swab, choke"]],
    here: "Installed in the Tree task. The production choke on the console sets its rate.",
    related: ["wellhead", "manifold", "completion"],
  },
  {
    id: "flowlineprod",
    name: "Production flowline",
    area: "production",
    summary: "Pipe carrying the well's oil, gas and water from the trees to the facility.",
    how: ["Sized for the full-field rate, with pigging facilities. Pressure drop along it is part of the system (nodal) analysis."],
    related: ["tree", "manifold"],
  },
  {
    id: "manifold",
    name: "Inlet manifold",
    area: "production",
    summary: "The valve header where each well's flowline joins, routing wells to production or to test.",
    how: ["Each well can be switched to the production header or the test header. This is how each well is measured in turn without stopping the others."],
    envs: LAND,
    related: ["separator", "testsep"],
  },
  {
    id: "separator",
    name: "3-phase separator",
    area: "production",
    summary: "A horizontal pressure vessel that splits the well stream into gas, oil and water by gravity.",
    how: [
      "Flow hits an inlet diverter, then settles. Gas rises out through a mist extractor, and water sinks below the oil. A weir keeps the oil layer, and level controllers dump oil and water separately.",
      "Retention time (a few minutes) and operating pressure are the key design numbers.",
    ],
    specs: [["Operating pressure", "about 100 to 250 psi"], ["Retention", "3 to 5 min"]],
    here: "Its oil, gas and water rates show on the production console.",
    envs: LAND,
    related: ["heater", "scrubber", "skim"],
  },
  {
    id: "testsep",
    name: "Test separator",
    area: "production",
    summary: "A smaller separator with meters on every outlet, used to measure one well at a time.",
    how: ["Periodic well tests measure oil, gas and water rates per well, to allocate production and spot rising water cut or falling productivity."],
    envs: LAND,
    related: ["manifold", "separator"],
  },
  {
    id: "heater",
    name: "Heater treater",
    area: "production",
    summary: "A heated vessel that breaks oil-water emulsion so the crude meets the sales spec.",
    how: ["A fire tube heats the emulsion and demulsifier chemicals help the droplets join and drop out. Treated crude leaves with under 0.5% basic sediment and water (BS&W)."],
    specs: [["Sales spec", "BS&W under 0.5%"]],
    envs: LAND,
    related: ["separator", "chemskid"],
  },
  {
    id: "scrubber",
    name: "Gas scrubber",
    area: "production",
    summary: "A vertical vessel that removes liquid droplets from the gas before it goes to fuel or the flare.",
    how: ["Mist pads catch droplets so the engines and the flare get dry gas."],
    envs: LAND,
    related: ["separator", "flare", "gasengines"],
  },
  {
    id: "skim",
    name: "Produced-water tank",
    area: "production",
    summary: "A skim tank that holds separated water and lets the last oil float off before it is injected.",
    how: ["Produced water is treated to remove oil and solids, then pumped back into the reservoir for pressure support or to a disposal well."],
    envs: LAND,
    related: ["injpumps"],
  },
  {
    id: "tanks",
    name: "Crude storage tanks",
    area: "production",
    summary: "Tanks inside a bund that store stabilised crude until it is trucked or piped out.",
    how: ["Gauged daily. The bund is sized to hold the largest tank's contents plus rainfall if one fails."],
    here: "The tank level on the console fills until trucks offload it.",
    envs: LAND,
    related: ["lact", "trucks"],
  },
  {
    id: "lact",
    name: "LACT unit",
    area: "production",
    summary: "Lease automatic custody transfer: the meter skid that measures crude sold and checks its quality.",
    how: ["A positive-displacement or Coriolis meter, a sampler and a BS&W probe. Off-spec crude is automatically diverted back for treatment. This is the cash register of the field."],
    envs: LAND,
    related: ["tanks", "trucks"],
  },
  {
    id: "trucks",
    name: "Truck loading bay",
    area: "production",
    summary: "Where road tankers load crude for export from an early production facility.",
    how: ["Loading arms with vapour return fill each tanker. Each load is ticketed through the meter."],
    envs: LAND,
    related: ["tanks", "lact"],
  },
  {
    id: "flare",
    name: "Production flare",
    area: "production",
    summary: "The stack or boom that safely burns gas that cannot be used, with a knock-out drum to catch liquid first.",
    how: ["The knock-out drum catches any liquid so burning rain doesn't fall around the stack. Pilots stay lit permanently. Routine flaring is minimised: gas goes to fuel or export where possible."],
    related: ["scrubber"],
  },
  {
    id: "gasengines",
    name: "Gas engines & pumps",
    area: "production",
    summary: "Engines running on produced gas to power the facility, with water injection pumps beside them.",
    how: ["Using associated gas for power cuts flaring and diesel. The injection pumps push treated water into injector wells."],
    envs: LAND,
    related: ["injpumps", "scrubber"],
  },
  {
    id: "injpumps",
    name: "Water injection pumps",
    area: "production",
    summary: "High-pressure pumps that inject water into the reservoir to keep its pressure up and sweep oil to producers.",
    how: ["The injection rate is balanced against production (voidage replacement). Too much injection can fracture the rock or cause early water breakthrough."],
    envs: LAND,
    related: ["skim", "gasengines"],
  },
  {
    id: "chemskid",
    name: "Chemical injection skid",
    area: "production",
    summary: "Dosing pumps that add demulsifier, corrosion and scale inhibitors and biocide to the process.",
    how: ["Small, accurate pumps inject at the manifold or downhole. Getting the dose right protects equipment and helps meet the crude spec."],
    envs: LAND,
    related: ["heater"],
  },
  {
    id: "firewater",
    name: "Firewater system",
    area: "production",
    summary: "A water tank and diesel fire pumps feeding the hydrant ring and deluge sprays.",
    how: ["Gas or fire detection starts the pumps automatically. The tank holds enough water to fight the largest credible fire for the design time."],
    envs: LAND,
  },
  {
    id: "control",
    name: "Control room",
    area: "production",
    summary: "Where operators run the facility through the control and emergency shutdown systems.",
    how: ["The control system runs the valves and pumps. A separate safety system trips the plant on unsafe conditions. Alarms are prioritised so the critical ones stand out."],
    envs: LAND,
  },
  {
    id: "epf",
    name: "Early production facility",
    area: "production",
    summary: "A compact, skid-mounted plant that starts producing and selling oil before a permanent facility is built.",
    how: ["An EPF gets cash flowing early and gathers real reservoir data, which reduces the risk on the full development."],
    here: "Commissioned in the Production phase.",
    envs: LAND,
    related: ["separator", "heater", "tanks"],
  },
  {
    id: "fpso",
    name: "FPSO",
    area: "production",
    summary: "A floating production, storage and offloading vessel: a ship-shaped plant that processes and stores crude at sea.",
    how: [
      "Topside modules separate, treat and compress, much like the EPF but larger. Stabilised crude goes into cargo tanks in the hull until a shuttle tanker takes it away.",
      "It is moored on a turret so it can weathervane around it, always facing into the weather.",
    ],
    specs: [["Storage", "about 1 to 2 million bbl"], ["Processing", "up to about 100,000 bopd"]],
    envs: SEA,
    related: ["turret", "shuttle", "subseatree"],
  },
  {
    id: "turret",
    name: "Turret & swivel",
    area: "production",
    summary: "The mooring point in the bow of the FPSO that lets the ship rotate while risers stay connected.",
    how: ["Mooring lines and risers attach to the turret, which sits in bearings. A fluid swivel passes oil, gas and water across the rotating joint."],
    envs: SEA,
    related: ["fpso", "prodriser"],
  },
  {
    id: "prodriser",
    name: "Flexible risers",
    area: "production",
    summary: "Flexible pipes from the seabed flowline up to the FPSO, shaped into a lazy wave to absorb its motion.",
    how: ["Buoyancy modules partway up form the wave shape, so vessel heave doesn't pull directly on the seabed touchdown."],
    envs: SEA,
    related: ["turret", "flowlineprod"],
  },
  {
    id: "shuttle",
    name: "Shuttle tanker",
    area: "production",
    summary: "A tanker that moors in tandem behind the FPSO, loads crude and carries it to market.",
    how: ["It holds station behind the FPSO with a hawser and dynamic positioning, then connects a floating hose. Offloading a full cargo takes about a day."],
    envs: SEA,
    related: ["fpso"],
  },
  {
    id: "subseatree",
    name: "Subsea trees & template",
    area: "production",
    summary: "Christmas trees on the seabed, set on a template that ties several wells into one manifold.",
    how: ["They are controlled by an umbilical carrying hydraulics, power and chemicals. They are installed by the rig or a vessel, with ROV help."],
    envs: SS,
    related: ["rov", "prodriser", "tree"],
  },
  {
    id: "platform",
    name: "Wellhead platform",
    area: "production",
    summary: "A small steel jacket in shallow water carrying the dry trees, with flow sent to the FPSO.",
    how: ["Dry trees on a platform are cheaper to work over than subsea trees: a jack-up can come back to the same slots."],
    envs: JU,
    related: ["tree", "fpso"],
  },

  /* ---------------------------- seismic ---------------------------- */
  {
    id: "vibroseis",
    name: "Vibroseis trucks",
    area: "seismic",
    summary: "Trucks with a vibrating baseplate that sweep sound frequencies into the ground.",
    how: ["Several trucks vibrate in sync through a sweep of about 6 to 100 Hz. Correlating the recorded signal with the sweep turns it into a sharp pulse."],
    envs: LAND,
    related: ["geophones"],
  },
  {
    id: "geophones",
    name: "Geophone lines",
    area: "seismic",
    summary: "Ground sensors laid in lines that record the echoes from rock layers.",
    how: ["Each geophone measures ground velocity. Thousands of channels in a grid record a 3D volume. Processing then stacks and migrates the data into an image of the subsurface."],
    envs: LAND,
    related: ["vibroseis"],
  },
  {
    id: "seisvessel",
    name: "Seismic vessel",
    area: "seismic",
    summary: "A ship towing air-gun arrays and kilometres of hydrophone streamers.",
    how: ["Air guns release compressed air pulses every few seconds. The streamers, held at a set depth, record the echoes while the vessel sails survey lines."],
    envs: SEA,
  },
];

/* ---------------------------- formations ---------------------------- */

const LITH: Record<string, { rock: string; drill: string; hazard: string }> = {
  clay: {
    rock: "Soft, poorly consolidated clays and sands at the top of the section, often with water-bearing gravel.",
    drill: "Drills very fast, so ROP is limited by hole cleaning. Big flow rates and sweeps are needed to lift the volume of cuttings.",
    hazard: "Unconsolidated sand can wash out or cave. Shallow gas or shallow water flow are possible. Weak fracture gradient means losses if the mud gets too heavy.",
  },
  shale: {
    rock: "Fine-grained, laminated mudstone. Low permeability, so it is a seal, but it reacts with water-based mud.",
    drill: "Moderate ROP with a PDC bit. Inhibitive mud (KCl, glycol or oil-based) keeps it from swelling and sloughing.",
    hazard: "Reactive clays swell and ball the bit. Overpressure builds where water could not escape as it was buried. Splintery cavings mean the mud weight is too low for hole stability.",
  },
  sand: {
    rock: "Porous, permeable sandstone. The grains hold water, oil or gas in the pore space.",
    drill: "Fast and abrasive. A filter cake forms on the wall where mud filtrate invades.",
    hazard: "Differential sticking where mud pressure pins the pipe against the cake. Losses if the mud overbalance is high. Kicks if it holds fluid above the mud pressure.",
  },
  lime: {
    rock: "Hard, dense carbonate rock with fractures and occasional vugs.",
    drill: "Slow drilling, hard on PDC cutters. Roller-cone or impact-resistant PDC bits are used.",
    hazard: "Natural fractures can take total losses. Hard stringers cause bit bounce and vibration.",
  },
};

function formationEntries(): Equip[] {
  return FORMATIONS.map((f) => {
    const l = LITH[f.lith];
    const res = f.id === "reservoir";
    const how = [
      `${l.rock} Here from ${f.top.toLocaleString("en-US")} to ${f.base.toLocaleString("en-US")} ft true vertical depth.`,
      `${l.drill} ${l.hazard}`,
    ];
    if (f.id === "seal")
      how.push("This shale is the seal over the reservoir. Pore pressure ramps up through it, the transition zone. Watch for rising connection gas, ROP increasing and splintery cavings, and weight up before you drill into the sand.");
    if (res)
      how.push(
        `The trap holds a gas cap over an oil leg: gas-oil contact at ${RESERVOIR.goc.toLocaleString("en-US")} ft and oil-water contact at ${RESERVOIR.owc.toLocaleString("en-US")} ft. Low gamma ray with high resistivity marks the hydrocarbon zone.`,
      );
    if (f.id === "aquifer") how.push("The low resistivity is salt water in the pores, which is why it reads differently from the reservoir sand below.");
    return {
      id: `fm-${f.id}`,
      name: f.name,
      area: "geology" as const,
      summary: `${f.lith === "clay" ? "Clay and sand" : f.lith === "lime" ? "Limestone" : f.lith === "sand" ? "Sandstone" : "Shale"} from ${f.top.toLocaleString("en-US")} to ${f.base.toLocaleString("en-US")} ft${res ? ": the target" : ""}.`,
      how,
      specs: [
        ["Depth", `${f.top.toLocaleString("en-US")} to ${f.base.toLocaleString("en-US")} ft TVD`],
        ["Pore pressure", f.pp[0] === f.pp[1] ? `${f.pp[0]} ppg` : `${f.pp[0]} to ${f.pp[1]} ppg`],
        ["Fracture gradient", `${f.fg[0]} to ${f.fg[1]} ppg`],
        ["Gamma ray", `about ${f.gr} API`],
        ["Resistivity", `about ${f.res} ohm·m`],
        ["Drillability", f.drill >= 1.2 ? "fast" : f.drill >= 0.8 ? "moderate" : "slow"],
        ["Permeable", f.permeable ? "yes" : "no"],
      ],
      watch: res ? ["Weight up to about 11.6 to 12.1 ppg before drilling in.", "Differential sticking risk in the sand: keep the string moving."] : undefined,
    };
  });
}

export const EQUIPMENT: Equip[] = [...LIST, ...formationEntries()];

const BY_ID = new Map(EQUIPMENT.map((e) => [e.id, e]));

export function equip(id: string): Equip | undefined {
  return BY_ID.get(id);
}

export function areaLabel(a: EquipArea) {
  return AREAS.find((x) => x.id === a)?.label ?? a;
}

/** Items that belong in a setting's guide. */
export function equipmentFor(env: Env) {
  return EQUIPMENT.filter((e) => !e.envs || e.envs.includes(env));
}
