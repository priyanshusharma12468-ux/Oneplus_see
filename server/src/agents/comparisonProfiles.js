const profiles = [
  ['Smartphones', 'electronics', /\b(smartphones?|phones?|iphone|smart phones?|mobiles?|pixel|galaxy s[0-9]+)\b/i, ['Performance', 'Camera', 'Battery', 'Display', 'Price']],
  ['Laptops', 'electronics', /\b(laptops?|notebooks?|macbooks?|thinkpad)\b/i, ['CPU', 'GPU', 'RAM', 'Benchmarks', 'Battery']],
  ['Food', 'food', /\b(foods?|snacks?|nutrition|drinks?|meals?|beverages?)\b/i, ['Calories', 'Protein', 'Sugar', 'Ingredients']],
  ['Clothing', 'fashion', /\b(clothing|apparel|outfits?|garments?|shirts?|jeans|dresses|jackets?)\b/i, ['Colour', 'Style', 'Material', 'Outfit compatibility']],
  ['Skincare', 'product', /\b(skin[ -]?care|moisturi[sz]ers?|serums?|sunscreens?)\b/i, ['Ingredients', 'Skin suitability', 'Price']],
  ['Plants', 'plant', /\b(plants?|houseplants?)\b/i, ['Species', 'Maintenance', 'Sunlight', 'Watering']],
  ['Shoes', 'fashion', /\b(shoes?|footwear|sneakers?|boots?)\b/i, ['Material', 'Comfort', 'Design', 'Price']],
  ['Vehicles', 'vehicle', /\b(vehicles?|cars?|motorcycles?|automobiles?)\b/i, ['Specifications', 'Mileage', 'Safety', 'Price']],
  ['Books', 'book', /\b(books?|novels?|literature)\b/i, ['Author', 'Genre', 'Reviews', 'Difficulty']],
];

export const criteria = profiles.map(([type, , , fields]) => type + ' = ' + fields.join(', ')).join('\n');
const aliases = new Map(Object.entries({
  color: 'colour', processor: 'cpu', graphics: 'gpu', memory: 'ram',
  benchmark: 'benchmarks', 'battery life': 'battery', specs: 'specifications',
  'skin type': 'skin suitability', 'reading level': 'difficulty', 'fuel economy': 'mileage',
}));

function key(label) {
  const name = label.trim().toLowerCase();
  return aliases.get(name) ?? name;
}

function value(v) {
  const text = typeof v === 'string' ? v.trim() : Number.isFinite(v) ? String(v) : '';
  return !text || /^(?:unknown|not visible|not available|n\/?a|unverified|[-—])$/i.test(text) ? 'Unknown' : text;
}

export function adaptComparison(raw, category) {
  const type = typeof raw.comparisonType === 'string' ? raw.comparisonType.trim() : '';
  const identify = text => profiles.find(([, , pattern]) => pattern.test(text));
  const itemProfile = item => identify([item?.name, item?.subtitle].join(' '));
  const first = itemProfile(raw.itemA);
  const second = itemProfile(raw.itemB);
  const mixed = /^mixed/i.test(type) || (first && second && first !== second);
  const profile = mixed ? undefined : identify(type) ?? (first === second ? first : null) ?? identify(category);
  const indexed = new Map();
  for (const row of Array.isArray(raw.metrics) ? raw.metrics : []) {
    if (typeof row?.feature === 'string' && row.feature.trim()) indexed.set(key(row.feature), row);
  }
  const labels = profile?.[3] ?? [...indexed.values()].slice(0, 8).map(row => row.feature.trim());
  const metrics = labels.map(feature => {
    const row = indexed.get(key(feature));
    const itemA = value(row?.itemA);
    const itemB = value(row?.itemB);
    const canRank = itemA !== 'Unknown' && itemB !== 'Unknown' && itemA !== itemB;
    const winner = canRank && ['A', 'B'].includes(row?.winner) ? row.winner : 'tie';
    return { feature, itemA, itemB, winner };
  });
  const supported = metrics.some(row => row.itemA !== 'Unknown' && row.itemB !== 'Unknown' && row.itemA !== row.itemB);
  return {
    category: profile?.[1] ?? category,
    comparisonType: mixed ? 'Mixed' : profile?.[0] || type || 'Comparison',
    metrics,
    winnerSide: supported && ['A', 'B'].includes(raw.winnerSide) ? raw.winnerSide : 'tie',
  };
}
