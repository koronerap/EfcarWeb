// What things cost in the shops of the town. `prices` is shops.json.
const PLAIN = ['none', 'stock']; // Taking something off costs nothing.
const keyOf = (slot, variant) => `${slot} ${variant}`;

// Parts a car wore once belong to it.
export const partPrice = (prices, car, slot, variant) =>
  PLAIN.includes(variant) || car.parts[slot] === variant || car.bought?.includes(keyOf(slot, variant)) ? 0 : prices.parts[slot];

// A colour, finish or pattern. `worn` is the one the car has.
export const lookPrice = (prices, name, value, worn) => (value === 'none' || value === worn ? 0 : prices.looks[name]);

// What the dealer pays for a car: a share of its price and of the parts bought for
// it. The first part of every slot is the one the car came with.
export function sellPrice(prices, { vehicle, bought = [] }) {
  const paid = bought.filter((key, i) => {
    const [slot, variant] = key.split(' ');
    return prices.parts[slot] && !PLAIN.includes(variant) && bought.findIndex((other) => other.startsWith(`${slot} `)) < i;
  });
  return Math.round(prices.sellShare * paid.reduce((sum, key) => sum + prices.parts[key.split(' ')[0]], prices.vehicles[vehicle]));
}

// The list of parts that belong to the car after it wears another one.
export const partsOwned = (car, slot, variant) => [...new Set([...(car.bought ?? []), keyOf(slot, car.parts[slot]), keyOf(slot, variant)])];
