import { expect, it } from 'vitest';
import { similarVehicleSlugs } from './similarVehicles.js';

const source = {
  publicSlug: 'source',
  brand: 'BMW',
  model: 'One',
  year: 2020,
  fuel: 'DIESEL',
  publicSpecifications: { category: 'SUV', seats: 5, powerHp: 200 },
};
const other = { ...source, brand: 'Ford', publicSpecifications: {} };

it('prefers brand and model, then category, seats, year and fuel without scoring missing fields', () => {
  const candidates = [
    { ...other, publicSlug: 'brand', brand: 'BMW', model: 'Other' },
    { ...other, publicSlug: 'seat', publicSpecifications: { seats: 5 } },
    { ...other, publicSlug: 'category', publicSpecifications: { category: ' suv ' } },
    {
      ...other,
      publicSlug: 'both',
      year: 2014,
      publicSpecifications: { category: 'SUV', seats: 5 },
    },
    { ...other, publicSlug: 'model', brand: 'bmw', model: ' ONE ' },
  ];
  expect(similarVehicleSlugs(source, candidates)).toEqual([
    'model',
    'both',
    'category',
    'seat',
    'brand',
  ]);
});

it('uses brand and power only to compensate for incomplete category or seating data', () => {
  const specs = { category: 'Van', seats: 7 };
  const vehicles = [
    { ...other, publicSlug: 'year', publicSpecifications: specs },
    {
      ...other,
      publicSlug: 'brand',
      brand: 'BMW',
      model: 'Two',
      year: 2011,
      publicSpecifications: specs,
    },
  ];
  expect(similarVehicleSlugs(source, vehicles)).toEqual(['year', 'brand']);
  expect(similarVehicleSlugs({ ...source, publicSpecifications: { seats: 5 } }, vehicles)).toEqual([
    'brand',
    'year',
  ]);
});

it('uses year, fuel and stable slugs when technical data is missing, and allows fewer than five', () => {
  const candidates = [
    { ...other, publicSlug: 'a', year: 2018 },
    { ...other, publicSlug: 'b', year: 2019, fuel: 'GASOLINE' },
    { ...other, publicSlug: 'd', year: 2019 },
    { ...other, publicSlug: 'c', year: 2021 },
  ];
  const car = { ...source, publicSpecifications: null };
  expect(similarVehicleSlugs(car, candidates)).toEqual(['c', 'd', 'b', 'a']);
  expect(similarVehicleSlugs(car, candidates.reverse())).toEqual(['c', 'd', 'b', 'a']);
  expect(similarVehicleSlugs(car, [car])).toEqual([]);
});
