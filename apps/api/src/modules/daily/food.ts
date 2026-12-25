// ============================================
// Food — everyday portions and their calories
// Rough figures for home cooking. Anything not listed is asked for, never guessed.
// ============================================

interface Food {
  names: string[];
  unit: string;
  /** Grams in one unit, when "100 g of it" makes sense */
  grams?: number;
  kcal: number;
}

export const FOODS: Food[] = [
  { names: ['roti', 'chapati', 'chapatti', 'phulka'], unit: 'piece', grams: 40, kcal: 110 },
  { names: ['paratha', 'plain paratha'], unit: 'piece', kcal: 180 },
  { names: ['aloo paratha', 'stuffed paratha'], unit: 'piece', kcal: 280 },
  { names: ['naan'], unit: 'piece', kcal: 260 },
  { names: ['puri', 'poori'], unit: 'piece', kcal: 100 },
  { names: ['bread', 'toast', 'bread slice'], unit: 'slice', kcal: 75 },
  { names: ['rice', 'white rice', 'plain rice', 'chawal'], unit: 'bowl', grams: 150, kcal: 195 },
  { names: ['brown rice'], unit: 'bowl', grams: 150, kcal: 170 },
  { names: ['khichdi'], unit: 'bowl', grams: 200, kcal: 220 },
  { names: ['pulao', 'veg pulao'], unit: 'bowl', grams: 150, kcal: 220 },
  { names: ['biryani', 'veg biryani', 'chicken biryani'], unit: 'plate', kcal: 450 },
  { names: ['dal', 'daal', 'dahl', 'lentils'], unit: 'bowl', grams: 150, kcal: 150 },
  { names: ['sambar', 'sambhar'], unit: 'bowl', grams: 150, kcal: 110 },
  { names: ['rajma'], unit: 'bowl', grams: 150, kcal: 200 },
  { names: ['chole', 'chana', 'chana masala'], unit: 'bowl', grams: 150, kcal: 220 },
  { names: ['sabzi', 'sabji', 'subzi', 'vegetable', 'veg curry', 'bhaji'], unit: 'bowl', grams: 150, kcal: 120 },
  { names: ['paneer', 'paneer curry', 'paneer sabzi'], unit: 'bowl', grams: 150, kcal: 300 },
  { names: ['chicken curry', 'chicken'], unit: 'bowl', grams: 150, kcal: 240 },
  { names: ['fish curry', 'fish'], unit: 'bowl', grams: 150, kcal: 200 },
  { names: ['egg', 'boiled egg'], unit: 'piece', kcal: 78 },
  { names: ['omelette', 'omelet'], unit: 'piece', kcal: 150 },
  { names: ['idli', 'idly'], unit: 'piece', kcal: 60 },
  { names: ['dosa', 'plain dosa'], unit: 'piece', kcal: 130 },
  { names: ['masala dosa'], unit: 'piece', kcal: 250 },
  { names: ['upma'], unit: 'bowl', kcal: 230 },
  { names: ['poha'], unit: 'bowl', kcal: 220 },
  { names: ['oats', 'oatmeal', 'porridge', 'daliya', 'dalia'], unit: 'bowl', kcal: 180 },
  { names: ['curd', 'dahi', 'yogurt', 'yoghurt'], unit: 'bowl', grams: 150, kcal: 95 },
  { names: ['raita'], unit: 'bowl', kcal: 80 },
  { names: ['salad', 'green salad'], unit: 'bowl', kcal: 40 },
  { names: ['soup', 'vegetable soup'], unit: 'bowl', kcal: 80 },
  { names: ['milk', 'doodh'], unit: 'glass', kcal: 150 },
  { names: ['buttermilk', 'chaas', 'chaach'], unit: 'glass', kcal: 50 },
  { names: ['lassi', 'sweet lassi'], unit: 'glass', kcal: 220 },
  { names: ['coconut water'], unit: 'glass', kcal: 45 },
  { names: ['tea', 'chai', 'milk tea'], unit: 'cup', kcal: 60 },
  { names: ['tea without sugar', 'chai without sugar'], unit: 'cup', kcal: 30 },
  { names: ['coffee', 'milk coffee'], unit: 'cup', kcal: 70 },
  { names: ['coffee without sugar'], unit: 'cup', kcal: 35 },
  { names: ['black tea', 'black coffee', 'green tea'], unit: 'cup', kcal: 3 },
  { names: ['juice', 'orange juice', 'fruit juice'], unit: 'glass', kcal: 120 },
  { names: ['biscuit', 'cookie'], unit: 'piece', kcal: 40 },
  { names: ['samosa'], unit: 'piece', kcal: 260 },
  { names: ['pakora', 'bhajiya'], unit: 'piece', kcal: 60 },
  { names: ['banana', 'kela'], unit: 'piece', grams: 120, kcal: 105 },
  { names: ['apple', 'seb'], unit: 'piece', grams: 180, kcal: 95 },
  { names: ['orange', 'santra'], unit: 'piece', grams: 130, kcal: 62 },
  { names: ['mango', 'aam'], unit: 'piece', grams: 200, kcal: 120 },
  { names: ['guava', 'amrud'], unit: 'piece', grams: 100, kcal: 68 },
  { names: ['papaya'], unit: 'bowl', grams: 150, kcal: 65 },
  { names: ['watermelon'], unit: 'bowl', grams: 150, kcal: 45 },
  { names: ['almond', 'badam'], unit: 'piece', kcal: 7 },
  { names: ['ghee'], unit: 'teaspoon', grams: 5, kcal: 45 },
  { names: ['sugar'], unit: 'teaspoon', grams: 4, kcal: 16 },
];

const byName = new Map(FOODS.flatMap((f) => f.names.map((n) => [n, f] as const)));

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, half: 0.5, ek: 1, do: 2, teen: 3, char: 4, paanch: 5, aadha: 0.5, aadhi: 0.5,
};
const UNITS =
  /^(pieces?|slices?|bowls?|katoris?|plates?|glass(?:es)?|cups?|teaspoons?|tsp|spoons?|servings?)\s+(?:of\s+)?/;

export interface FoodItem {
  name: string;
  quantity: number;
  unit: string;
  kcal: number;
  estimated: boolean;
}

export const quantityOf = (word: string): number | null => {
  const half = word.match(/^(\d+)\/(\d+)$/);
  if (half) return Number(half[2]) ? Number(half[1]) / Number(half[2]) : null;
  if (/^\d+(\.\d+)?$/.test(word)) return Number(word);
  return Object.prototype.hasOwnProperty.call(NUMBERS, word) ? NUMBERS[word]! : null;
};

/** One thing on the plate, such as "2 bowls of rice". Null when it is not in the list. */
export function readFood(text: string): FoodItem | null {
  let rest = text.toLowerCase().trim();

  // The person knows better: "pizza 300 calories"
  const own = rest.match(/^(.*?)[\s,(]*\b(\d{1,4})\s*(?:k?cals?|calories?)\b[)\s]*$/);
  if (own?.[1]?.trim()) {
    return { name: own[1].trim().slice(0, 120), quantity: 1, unit: 'serving', kcal: Number(own[2]), estimated: false };
  }

  let quantity = 1;
  let grams: number | null = null;
  const weight = rest.match(/^(\d{1,4})\s*(?:g|gm|gms|grams?)\s+(?:of\s+)?/);
  if (weight) {
    grams = Number(weight[1]);
    rest = rest.slice(weight[0].length);
  } else {
    const [first = '', ...others] = rest.split(/\s+/);
    const n = quantityOf(first);
    if (n !== null) {
      quantity = n;
      rest = others.join(' ').replace(/^(a|an)\s+/, '');
    }
    rest = rest.replace(UNITS, '');
  }
  if (quantity <= 0 || quantity > 30) return null;

  const food = byName.get(rest) ?? byName.get(rest.replace(/ies$/, 'y')) ?? byName.get(rest.replace(/es$/, '')) ?? byName.get(rest.replace(/s$/, ''));
  if (!food) return null;
  if (grams !== null) {
    if (!food.grams) return null;
    return { name: food.names[0]!, quantity: grams, unit: 'g', kcal: Math.round((food.kcal * grams) / food.grams), estimated: true };
  }
  return { name: food.names[0]!, quantity, unit: food.unit, kcal: Math.round(food.kcal * quantity), estimated: true };
}

/** "2 rotis, dal and a cup of tea" → what was found, and what was not. */
export function readMeal(text: string): { items: FoodItem[]; unknown: string[] } {
  const items: FoodItem[] = [];
  const unknown: string[] = [];
  for (const part of text.split(/,|&|\+|\n|\band\b|\bwith\b|\baur\b/i)) {
    const clean = part.trim().replace(/[.!]+$/, '').replace(/^(some|then|also|plus|the)\s+/i, '').trim();
    if (!clean) continue;
    const item = readFood(clean);
    if (item) items.push(item);
    else unknown.push(clean);
  }
  return { items, unknown };
}
