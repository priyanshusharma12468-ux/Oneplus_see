import test from 'node:test';
import assert from 'node:assert/strict';
import { CompareAgent } from '../src/agents/compareAgent.js';
import { adaptComparison } from '../src/agents/comparisonProfiles.js';

const cases = {
  Smartphones: 'Performance,Camera,Battery,Display,Price',
  Laptops: 'CPU,GPU,RAM,Benchmarks,Battery',
  Food: 'Calories,Protein,Sugar,Ingredients',
  Clothing: 'Colour,Style,Material,Outfit compatibility',
  Skincare: 'Ingredients,Skin suitability,Price',
  Plants: 'Species,Maintenance,Sunlight,Watering',
  Shoes: 'Material,Comfort,Design,Price',
  Vehicles: 'Specifications,Mileage,Safety,Price',
  Books: 'Author,Genre,Reviews,Difficulty',
};
for (const [type, fields] of Object.entries(cases)) {
  test(type + ' uses matching criteria in either layout', async () => {
    for (const count of [1, 2]) {
      const image = { buffer: Buffer.from('test') };
      const { data } = await new CompareAgent().execute(
        { image, secondImage: count === 2 ? image : null },
        { generate: async ({ images, systemInstruction }) => {
          assert.equal(images.length, count);
          assert.ok(systemInstruction.includes(type + ' = ' + fields.split(',').join(', ')));
          return { parsedJson: { comparison: {
            comparisonType: type, winnerSide: 'A',
            metrics: [{ feature: fields.split(',')[0], itemA: 'Visible', winner: 'A' }],
          } } };
        } }
      );
      assert.deepEqual(data.comparison.metrics.map(r => r.feature), fields.split(','));
      assert.equal(data.comparison.metrics[0].itemB, 'Unknown');
      assert.equal(data.comparison.metrics[0].winner, 'tie');
      assert.equal(data.comparison.winnerSide, 'tie');
    }
  });
}
test('normalizes alternate labels and preserves shared criteria for mixed items', () => {
  const row = { feature: 'Processor', itemA: 'X', itemB: 'Y', winner: 'B' };
  const laptop = adaptComparison({ comparisonType: 'Laptop', metrics: [row] }, 'electronics');
  assert.deepEqual(laptop.metrics[0], { ...row, feature: 'CPU' });
  const mixed = adaptComparison({ comparisonType: 'Mixed', metrics: [{ ...row, feature: 'Size' }] }, 'food');
  assert.deepEqual(mixed.metrics.map(r => r.feature), ['Size']);
});

test('resolves broad electronics responses using both identified items', () => {
  const raw = { comparisonType: 'Electronics', itemA: { name: 'iPhone 15' }, itemB: { name: 'Pixel 8' } };
  assert.equal(adaptComparison(raw, 'electronics').comparisonType, 'Smartphones');
  assert.equal(adaptComparison({ ...raw, itemB: { name: 'Laptop' } }, 'electronics').comparisonType, 'Mixed');
});
