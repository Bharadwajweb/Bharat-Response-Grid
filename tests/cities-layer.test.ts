import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CITY_TIER_LABELS, formatCityPopulation, getAllIndiaCities } from '../src/data/indiaCities';

test('curated cities carry Census 2011 population figures', () => {
  const curated = getAllIndiaCities().filter((city) => city.tier !== 'district');
  assert.ok(curated.length >= 75, `expected at least 75 curated cities, found ${curated.length}`);
  assert.ok(curated.every((city) => city.tier in CITY_TIER_LABELS));
  for (const city of curated) {
    assert.ok(typeof city.population === 'number' && city.population > 0, `${city.name} is missing a population`);
  }

  const byName = new Map(curated.map((city) => [city.name, city]));
  assert.equal(byName.get('Mumbai')?.population, 18_414_288);
  assert.equal(byName.get('Kochi')?.population, 2_119_724);
  assert.equal(byName.get('Leh')?.population, 30_870);
  assert.equal(byName.get('Dispur')?.population, byName.get('Guwahati')?.population);
});

test('district headquarters reference points do not fabricate city populations', () => {
  const districtCities = getAllIndiaCities().filter((city) => city.tier === 'district');
  assert.ok(districtCities.length > 0);
  assert.ok(districtCities.every((city) => city.population === undefined));
});

test('map population labels use compact Indian lakh and crore notation', () => {
  assert.equal(formatCityPopulation(18_414_288), '1.84 Cr');
  assert.equal(formatCityPopulation(8_499_399), '85 L');
  assert.equal(formatCityPopulation(1_694_254), '16.9 L');
  assert.equal(formatCityPopulation(100_286), '1 L');
  assert.equal(formatCityPopulation(99_039), '99 K');
  assert.equal(formatCityPopulation(30_870), '30.9 K');
  assert.equal(formatCityPopulation(999), '999');
  assert.equal(formatCityPopulation(0), '');
  assert.equal(formatCityPopulation(Number.NaN), '');
});
