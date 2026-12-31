import { describe, expect, it } from 'vitest';
import { salesChartGeometry } from './salesChartGeometry';

describe('salesChartGeometry', () => {
  it('uses the labelled axis ceiling for values between tick multiples', () => {
    const chart = salesChartGeometry([0, 3, 5]);
    expect(chart.ticks).toEqual([8, 6, 4, 2, 0]);
    expect(chart.points.map((point) => point.percent)).toEqual([0, 37.5, 62.5]);
    for (const point of chart.points) {
      expect((1 - point.y / 176) * chart.ceiling).toBeCloseTo(point.value);
    }
  });
  it('keeps a useful integer axis for empty and zero series', () => {
    expect(salesChartGeometry([])).toEqual({
      ceiling: 4,
      ticks: [4, 3, 2, 1, 0],
      points: [],
      line: '',
      area: '',
    });
    expect(salesChartGeometry([0, 0]).points.map((point) => point.y)).toEqual([176, 176]);
  });
  it('uses a tighter whole-vehicle scale for months with one or two sales', () => {
    const one = salesChartGeometry([0, 1]);
    expect(one.ticks).toEqual([2, 1, 0]);
    expect(one.points.map((point) => point.percent)).toEqual([0, 50]);
    expect(salesChartGeometry([1, 2]).ticks).toEqual([3, 2, 1, 0]);
  });
  it('shows a single month with the same baseline as a flat series', () => {
    const single = salesChartGeometry([3]);
    expect(single.points[0]).toEqual({ value: 3, x: 500, y: 44, percent: 75 });
    expect(single.area).toBe('');
    expect(salesChartGeometry([3, 3, 3]).points.map((point) => point.y)).toEqual([44, 44, 44]);
  });
  it('places the exact axis maximum at the top without clipping', () => {
    const chart = salesChartGeometry([12, 0, 24]);
    expect(chart.ceiling).toBe(24);
    expect(chart.points.map((point) => point.y)).toEqual([88, 176, 0]);
  });
  it('passes through the observed values without overshooting a trough', () => {
    const chart = salesChartGeometry([4, 0, 2]);
    expect(chart.line).toBe(
      'M166.67,0.00 C277.78,58.67 388.89,176.00 500.00,176.00 C611.11,176.00 722.22,117.33 833.33,88.00',
    );
    expect(chart.area).toBe(`${chart.line} L833.33,176 L166.67,176 Z`);
  });
});
describe('zoom from month to day',()=>{
  it('keeps every measured knot and an interpolable curve for each time scale',()=>{
    for(const n of [1,2,6,12,28,29,30,31]){
      const values=Array.from({length:n},(_,i)=>[-52,110,7,0,85,32][i%6]!);
      const chart=salesChartGeometry(values,[],60);
      expect(chart.line.match(/C/g)).toHaveLength(60);
      expect(chart.points).toEqual(salesChartGeometry(values).points);
      for(const {x,y} of chart.points) expect(chart.line).toContain(x.toFixed(2)+','+y.toFixed(2));
      expect(chart.line).not.toContain('NaN');
    }
  });
});
