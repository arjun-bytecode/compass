// Implements: FR-HLTH-08, FR-HLTH-09, FR-HLTH-10, NFR-HLTH-04
// Deterministic built-in food catalog. Each entry's nutrients are per one unit
// of the food (one apple, one cup of milk), so a food log entry stores the
// per-unit breakdown and totals are quantity x per-unit.

export const FOOD_CATALOG = [
  { name: 'Apple', nutrients: { calories: 95, protein: 0.5, carbs: 25, fat: 0.3, fiber: 4.4, iron: 0.5, calcium: 6, vitaminD: 0, sodium: 1, potassium: 2.4 } },
  { name: 'Banana', nutrients: { calories: 105, protein: 1.3, carbs: 27, fat: 0.4, fiber: 3.1, iron: 0.3, calcium: 6, vitaminD: 0, sodium: 1, potassium: 9.6 } },
  { name: 'Bread', nutrients: { calories: 80, protein: 3, carbs: 15, fat: 1, fiber: 2, iron: 1.5, calcium: 20, vitaminD: 0, sodium: 1, potassium: 60 } },
  { name: 'Rice', nutrients: { calories: 200, protein: 4.3, carbs: 45, fat: 0.7, fiber: 1.8, iron: 2.8, calcium: 10, vitaminD: 0, sodium: 1, potassium: 0 } },
  { name: 'Milk', nutrients: { calories: 120, protein: 8, carbs: 12, fat: 5, fiber: 0, iron: 0.1, calcium: 120, vitaminD: 0, sodium: 0.1, potassium: 150 } },
  { name: 'Chicken breast', nutrients: { calories: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0, iron: 0.9, calcium: 10, vitaminD: 0, sodium: 0.9, potassium: 0 } },
  { name: 'Egg', nutrients: { calories: 70, protein: 6.3, carbs: 0.4, fat: 4.8, fiber: 0, iron: 0.4, calcium: 50, vitaminD: 0, sodium: 0.1, potassium: 0 } },
  { name: 'Orange', nutrients: { calories: 62, protein: 1.2, carbs: 15, fat: 0.2, fiber: 3.1, iron: 0.2, calcium: 40, vitaminD: 0, sodium: 0, potassium: 139 } },
  { name: 'Potato', nutrients: { calories: 160, protein: 4, carbs: 37, fat: 0.2, fiber: 3.8, iron: 2, calcium: 30, vitaminD: 0, sodium: 1, potassium: 429 } },
  { name: 'Tomato', nutrients: { calories: 22, protein: 1.1, carbs: 4.8, fat: 0.2, fiber: 1.5, iron: 0.7, calcium: 13, vitaminD: 0, sodium: 0, potassium: 11 } },
  { name: 'Salad', nutrients: { calories: 15, protein: 1, carbs: 2, fat: 0.2, fiber: 2, iron: 0.5, calcium: 20, vitaminD: 0, sodium: 0, potassium: 200 } },
  { name: 'Pasta', nutrients: { calories: 220, protein: 8, carbs: 43, fat: 1.3, fiber: 3.1, iron: 3, calcium: 60, vitaminD: 0, sodium: 1, potassium: 0 } },
  { name: 'Coffee', nutrients: { calories: 2, protein: 0.3, carbs: 0, fat: 0, fiber: 0, iron: 0, calcium: 4, vitaminD: 0, sodium: 0, potassium: 0 } },
  { name: 'Yoghurt', nutrients: { calories: 150, protein: 8, carbs: 17, fat: 0.5, fiber: 0, iron: 0.7, calcium: 150, vitaminD: 0, sodium: 0, potassium: 0 } },
];

export function lookupFood(name) {
  const needle = String(name || '').trim().toLowerCase();
  if (!needle) return null;
  let entry = FOOD_CATALOG.find((item) => item.name.toLowerCase() === needle);
  if (entry) return entry;
  const first = needle.split(' ')[0];
  entry = FOOD_CATALOG.find((item) => item.name.toLowerCase().split(' ')[0] === first);
  if (entry) return entry;
  const singular = first.replace(/s$/, '');
  entry = FOOD_CATALOG.find((item) => item.name.toLowerCase().split(' ')[0] === singular);
  return entry || null;
}

export function knownFoods() {
  return FOOD_CATALOG.map((item) => item.name);
}
