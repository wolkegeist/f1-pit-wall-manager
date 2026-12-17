// 2027 grid, shared with the Pit Wall manager (index.html at repo root).
// car = overall car rating (0-100), derived from the manager's car stats.
// st = driver [pace, racecraft, consistency, experience, wet, tyre].
export const TEAMS = [
  { id: "mer", name: "Mercedes", col: "#27f4d2", col2: "#101418", car: 92 },
  { id: "fer", name: "Ferrari", col: "#e8002d", col2: "#f2f2f2", car: 89 },
  { id: "rbr", name: "Red Bull", col: "#3671c6", col2: "#16203a", car: 88 },
  { id: "mcl", name: "McLaren", col: "#ff8000", col2: "#1d1d1d", car: 89 },
  { id: "rb", name: "Racing Bulls", col: "#6692ff", col2: "#f4f4f4", car: 81 },
  { id: "alp", name: "Alpine", col: "#00a1e8", col2: "#f45ad2", car: 80 },
  { id: "has", name: "Haas", col: "#dee1e2", col2: "#c8102e", car: 77 },
  { id: "aud", name: "Audi", col: "#ff2d00", col2: "#9aa0a6", car: 76 },
  { id: "wil", name: "Williams", col: "#1868db", col2: "#0b1c3d", car: 77 },
  { id: "amr", name: "Aston Martin", col: "#229971", col2: "#cedc00", car: 72 },
  { id: "cad", name: "Cadillac", col: "#aaaaad", col2: "#111111", car: 72 },
];

export const DRIVERS = [
  ["ver", "Max Verstappen", "VER", 3, "rbr", [97, 97, 94, 90, 98, 92]],
  ["had", "Isack Hadjar", "HAD", 6, "rbr", [86, 82, 80, 56, 78, 79]],
  ["ant", "Kimi Antonelli", "ANT", 12, "mer", [93, 87, 86, 64, 85, 85]],
  ["rus", "George Russell", "RUS", 63, "mer", [91, 88, 89, 80, 86, 86]],
  ["nor", "Lando Norris", "NOR", 1, "mcl", [92, 88, 86, 79, 87, 88]],
  ["pia", "Oscar Piastri", "PIA", 81, "mcl", [90, 86, 85, 68, 80, 87]],
  ["ham", "Lewis Hamilton", "HAM", 44, "fer", [91, 93, 88, 99, 93, 90]],
  ["lec", "Charles Leclerc", "LEC", 16, "fer", [95, 88, 84, 83, 86, 83]],
  ["law", "Liam Lawson", "LAW", 30, "rb", [82, 82, 76, 56, 76, 78]],
  ["lin", "Arvid Lindblad", "LIN", 41, "rb", [81, 77, 72, 42, 74, 74]],
  ["gas", "Pierre Gasly", "GAS", 10, "alp", [82, 82, 82, 78, 82, 80]],
  ["col", "Franco Colapinto", "COL", 43, "alp", [79, 78, 72, 48, 73, 74]],
  ["bea", "Oliver Bearman", "BEA", 87, "has", [83, 80, 76, 50, 77, 77]],
  ["cam", "Rafael Câmara", "CAM", 0, "has", [77, 72, 72, 30, 70, 72]],
  ["hul", "Nico Hülkenberg", "HUL", 27, "aud", [81, 81, 83, 90, 80, 80]],
  ["bor", "Gabriel Bortoleto", "BOR", 5, "aud", [81, 78, 78, 48, 76, 77]],
  ["sai", "Carlos Sainz", "SAI", 55, "wil", [86, 86, 87, 84, 85, 88]],
  ["alb", "Alexander Albon", "ALB", 23, "wil", [84, 82, 83, 76, 80, 83]],
  ["alo", "Fernando Alonso", "ALO", 14, "amr", [87, 94, 88, 100, 90, 89]],
  ["str", "Lance Stroll", "STR", 18, "amr", [77, 76, 72, 78, 80, 74]],
  ["per", "Sergio Pérez", "PER", 11, "cad", [82, 84, 77, 92, 79, 92]],
  ["bot", "Valtteri Bottas", "BOT", 77, "cad", [82, 78, 85, 92, 78, 81]],
].map(([id, name, code, num, team, st]) => ({ id, name, code, num, team, st }));

export const team = (id) => TEAMS.find((t) => t.id === id);
export const driver = (id) => DRIVERS.find((d) => d.id === id);

// Tyre compounds: grip multiplier, wear per km (fraction), ideal temperature (C).
export const COMPOUNDS = {
  S: { name: "Soft", col: "#ff3b3b", grip: 1.0, wear: 0.0105, ideal: 95 },
  M: { name: "Medium", col: "#ffd400", grip: 0.975, wear: 0.0065, ideal: 100 },
  H: { name: "Hard", col: "#f2f2f2", grip: 0.95, wear: 0.0042, ideal: 105 },
  I: { name: "Intermediate", col: "#3fc35a", grip: 0.86, wear: 0.012, ideal: 70 },
  W: { name: "Wet", col: "#2e8cff", grip: 0.8, wear: 0.01, ideal: 60 },
};

// Car setup ranges. Every slider maps to a physics effect in physics.js.
// t = garage tab, part = highlighted part of the car drawing, u = unit shown with the value.
export const SETUP_TABS = [
  ["aero", "Aerodynamics"], ["trans", "Transmission"], ["susp", "Suspension"], ["brakes", "Brakes"], ["tyres", "Tyres & fuel"],
];
export const SETUP_FIELDS = [
  { k: "frontWing", t: "aero", part: "fw", n: "Front wing", min: 1, max: 50, step: 1, d: 26, hint: "More angle gives the front tyres more bite on turn-in, at the cost of a little drag." },
  { k: "rearWing", t: "aero", part: "rw", n: "Rear wing", min: 1, max: 50, step: 1, d: 24, hint: "More angle plants the rear in fast corners but costs top speed." },
  { k: "diffOn", t: "trans", part: "gearbox", n: "Differential on throttle", min: 10, max: 100, step: 5, d: 55, u: "%", hint: "Higher locking puts power down better out of slow corners but pushes the nose wide." },
  { k: "diffOff", t: "trans", part: "gearbox", n: "Differential off throttle", min: 10, max: 100, step: 5, d: 50, u: "%", hint: "Higher locking keeps the car calm on entry; lower lets it rotate into the apex." },
  { k: "finalDrive", t: "trans", part: "gearbox", n: "Gear ratio", min: 1, max: 11, step: 1, d: 6, hint: "Longer gears raise top speed and soften acceleration out of corners." },
  { k: "suspF", t: "susp", part: "suspF", n: "Front suspension", min: 1, max: 41, step: 1, d: 21, hint: "A stiffer front sharpens response but gives up grip over bumps and kerbs." },
  { k: "suspR", t: "susp", part: "suspR", n: "Rear suspension", min: 1, max: 41, step: 1, d: 18, hint: "A stiffer rear helps the car rotate but costs traction on exit." },
  { k: "arbF", t: "susp", part: "suspF", n: "Front anti-roll bar", min: 1, max: 21, step: 1, d: 10, hint: "A stiffer front bar reduces roll and calms turn-in, adding understeer." },
  { k: "arbR", t: "susp", part: "suspR", n: "Rear anti-roll bar", min: 1, max: 21, step: 1, d: 10, hint: "A stiffer rear bar helps the car turn but makes the rear livelier." },
  { k: "rideF", t: "susp", part: "floor", n: "Front ride height", min: 15, max: 50, step: 1, d: 26, u: " mm", hint: "Lower makes more downforce; too low and the floor bottoms out at speed." },
  { k: "rideR", t: "susp", part: "floor", n: "Rear ride height", min: 40, max: 80, step: 1, d: 58, u: " mm", hint: "More rake adds front downforce and agility but less stability." },
  { k: "camberF", t: "susp", part: "wheelF", n: "Front camber", min: -3.5, max: -2.5, step: 0.05, d: -3.0, u: "°", hint: "More negative camber adds cornering grip, costs braking grip and wears the tyre." },
  { k: "camberR", t: "susp", part: "wheelR", n: "Rear camber", min: -2.0, max: -1.0, step: 0.05, d: -1.5, u: "°", hint: "More negative camber adds rear grip in corners and heats the tyre." },
  { k: "toeF", t: "susp", part: "wheelF", n: "Front toe-out", min: 0.0, max: 0.5, step: 0.01, d: 0.05, u: "°", hint: "More toe-out sharpens the first part of turn-in and wears the fronts." },
  { k: "toeR", t: "susp", part: "wheelR", n: "Rear toe-in", min: 0.1, max: 0.5, step: 0.01, d: 0.2, u: "°", hint: "More toe-in steadies the rear at the cost of a little straight-line speed." },
  { k: "brakeBias", t: "brakes", part: "brakes", n: "Brake balance", min: 50, max: 70, step: 0.5, d: 57, u: "% front", hint: "Move braking forward for stability, at the risk of locking the fronts." },
  { k: "brakePressure", t: "brakes", part: "brakes", n: "Brake pressure", min: 80, max: 100, step: 1, d: 100, u: "%", hint: "More pressure stops the car harder and makes lock-ups easier." },
  { k: "pressF", t: "tyres", part: "wheelF", n: "Front tyre pressure", min: 21, max: 25, step: 0.1, d: 23, u: " psi", hint: "Lower pressure gives more grip and more wear; higher runs cooler and freer." },
  { k: "pressR", t: "tyres", part: "wheelR", n: "Rear tyre pressure", min: 19, max: 23, step: 0.1, d: 21, u: " psi", hint: "Lower pressure gives more traction and more wear." },
  { k: "fuel", t: "tyres", part: "fuel", n: "Fuel load", min: 5, max: 70, step: 1, d: 30, u: " kg", hint: "About 1.5 kg a lap. Each extra 10 kg costs roughly 0.3 s a lap." },
];

// Preset setups (partial: the rest comes from defaultSetup)
export const PRESETS = {
  balanced: { name: "Balanced", v: {} },
  maxdf: { name: "Max downforce", v: { frontWing: 46, rearWing: 48, rideF: 24, rideR: 62, finalDrive: 3, suspF: 16, suspR: 14 } },
  lowdrag: { name: "Low drag", v: { frontWing: 9, rearWing: 5, rideF: 25, rideR: 52, finalDrive: 11, toeR: 0.12, toeF: 0.02 } },
};

// A driver's own preset, from their ratings: aggressive, high-pace drivers run a pointier,
// lower-drag car; strong tyre managers run softer and kinder to the tyres.
export function driverPreset(d) {
  const [pace, craft, cons, , , tyre] = d.st;
  const sharp = (pace - 85) / 12; // -1..1
  const kind = (tyre - 82) / 10;
  const r = (x, lo, hi, st) => Math.max(lo, Math.min(hi, Math.round(x / st) * st));
  return {
    frontWing: r(26 + sharp * 6, 1, 50, 1),
    rearWing: r(24 - sharp * 8 + (cons - 82) * 0.2, 1, 50, 1),
    diffOn: r(55 + sharp * 10, 10, 100, 5),
    diffOff: r(50 - sharp * 8, 10, 100, 5),
    finalDrive: r(6 + sharp * 2, 1, 11, 1),
    arbF: r(10 - sharp * 3, 1, 21, 1),
    arbR: r(10 + sharp * 3, 1, 21, 1),
    suspF: r(21 - kind * 3, 1, 41, 1),
    suspR: r(18 - kind * 3, 1, 41, 1),
    camberF: r(-3.0 + kind * 0.15, -3.5, -2.5, 0.05),
    brakeBias: r(57 + (craft - 85) * 0.12, 50, 70, 0.5),
    pressF: r(23 + kind * 0.3, 21, 25, 0.1),
  };
}

export function defaultSetup() {
  const s = { compound: "S" };
  for (const f of SETUP_FIELDS) s[f.k] = f.d;
  return s;
}
