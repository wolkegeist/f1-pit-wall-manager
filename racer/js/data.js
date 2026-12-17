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
export const SETUP_FIELDS = [
  { k: "frontWing", g: "Aero", n: "Front wing", min: 1, max: 50, step: 1, d: 26, hint: "More = sharper turn-in, more drag" },
  { k: "rearWing", g: "Aero", n: "Rear wing", min: 1, max: 50, step: 1, d: 24, hint: "More = rear stability, lower top speed" },
  { k: "diffOn", g: "Transmission", n: "Diff on-throttle", min: 10, max: 100, step: 5, d: 55, hint: "Higher = better traction, more understeer on exit" },
  { k: "diffOff", g: "Transmission", n: "Diff off-throttle", min: 10, max: 100, step: 5, d: 50, hint: "Higher = stable under braking, less rotation" },
  { k: "finalDrive", g: "Transmission", n: "Gear ratio (top speed)", min: 1, max: 11, step: 1, d: 6, hint: "Higher = longer gears, more top speed, slower acceleration" },
  { k: "camberF", g: "Geometry", n: "Front camber", min: -3.5, max: -2.5, step: 0.05, d: -3.0, hint: "More negative = more cornering grip, more wear" },
  { k: "camberR", g: "Geometry", n: "Rear camber", min: -2.0, max: -1.0, step: 0.05, d: -1.5, hint: "More negative = more rear grip in corners" },
  { k: "toeF", g: "Geometry", n: "Front toe-out", min: 0.0, max: 0.5, step: 0.01, d: 0.05, hint: "More = sharper turn-in, more wear" },
  { k: "toeR", g: "Geometry", n: "Rear toe-in", min: 0.1, max: 0.5, step: 0.01, d: 0.2, hint: "More = stable rear, slower on straights" },
  { k: "suspF", g: "Suspension", n: "Front suspension", min: 1, max: 41, step: 1, d: 21, hint: "Stiffer = sharper but less front grip on bumps" },
  { k: "suspR", g: "Suspension", n: "Rear suspension", min: 1, max: 41, step: 1, d: 18, hint: "Stiffer = more rotation, less traction" },
  { k: "arbF", g: "Suspension", n: "Front anti-roll bar", min: 1, max: 21, step: 1, d: 10, hint: "Stiffer = more understeer" },
  { k: "arbR", g: "Suspension", n: "Rear anti-roll bar", min: 1, max: 21, step: 1, d: 10, hint: "Stiffer = more oversteer" },
  { k: "rideF", g: "Suspension", n: "Front ride height", min: 15, max: 50, step: 1, d: 26, hint: "Lower = more downforce, risk of bottoming" },
  { k: "rideR", g: "Suspension", n: "Rear ride height", min: 40, max: 80, step: 1, d: 58, hint: "Higher rake = more front downforce, less stable" },
  { k: "brakeBias", g: "Brakes", n: "Brake bias (front %)", min: 50, max: 70, step: 0.5, d: 57, hint: "Too high = front lock, too low = rear lock" },
  { k: "brakePressure", g: "Brakes", n: "Brake pressure", min: 80, max: 100, step: 1, d: 100, hint: "Lower = easier to modulate, longer stops" },
  { k: "pressF", g: "Tyres", n: "Front tyre pressure (psi)", min: 21, max: 25, step: 0.1, d: 23, hint: "Lower = more grip and wear, higher = less drag" },
  { k: "pressR", g: "Tyres", n: "Rear tyre pressure (psi)", min: 19, max: 23, step: 0.1, d: 21, hint: "Lower = more traction and wear" },
  { k: "fuel", g: "Strategy", n: "Fuel load (kg)", min: 5, max: 70, step: 1, d: 30, hint: "Each 10 kg costs about 0.3 s a lap" },
];

export function defaultSetup() {
  const s = { compound: "S" };
  for (const f of SETUP_FIELDS) s[f.k] = f.d;
  return s;
}
