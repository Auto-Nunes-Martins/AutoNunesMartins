/** The curve passes through each month and stays within adjacent values. */
export function salesChartGeometry(values: readonly number[], reference: readonly number[] = [], segmentBudget=0) {
  const maximum = Math.max(0, ...values, ...reference);
  const minimum = Math.min(0, ...values, ...reference);
  const span = maximum - minimum;
  const raw = span / 4;
  const unit = 10 ** Math.floor(Math.log10(raw || 1));
  const step =
    span && (span >= 100 || span < 1)
      ? ([1, 2, 2.5, 5, 7.5, 10].find((n) => n * unit >= raw) ?? 10) * unit
      : Math.max(1, Math.ceil(raw));
  const floor = Math.floor(minimum / step) * step;
  const intervals =
    minimum === 0 && (maximum === 1 || maximum === 2)
      ? maximum + 1
      : Math.max(span >= 100 ? 2 : 4, Math.ceil((maximum - floor) / step));
  const ceiling = floor + step * intervals;
  const baseline = (ceiling / (ceiling - floor)) * 176;
  const points = values.map((value, index) => ({
    value,
    // Month columns are centred, including when the series has a single month.
    x: ((index + 0.5) / values.length) * 1000,
    y: (1 - (value - floor) / (ceiling - floor)) * 176,
    percent: ((value - floor) / (ceiling - floor)) * 100,
  }));
  const first = points[0];
  const last = points[points.length - 1];
  const changes = points.slice(1).map((point, index) => point.y - points[index]!.y);
  const tangents = points.map((_, index) => {
    const before = changes[index - 1];
    const after = changes[index];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    // At a peak, trough or plateau, a horizontal tangent avoids overshooting.
    return before * after > 0 ? (2 * before * after) / (before + after) : 0;
  });
  const coordinate = (x: number, y: number) => `${x.toFixed(2)},${y.toFixed(2)}`;
  // Split each Hermite segment exactly, preserving the original data points.
  // Matching path command counts let browsers interpolate month ↔ day curves
  // (and reverse mid-transition) without restarting the whole drawing.
  const intervalsCount=points.length-1;
  const budget=Math.max(intervalsCount,segmentBudget);
  const segments=points.slice(1).flatMap((point,index)=>{
    const start=points[index]!;
    const count=Math.round((index+1)*budget/intervalsCount)-Math.round(index*budget/intervalsCount);
    const dx=(point.x-start.x)/count;
    const c=tangents[index]!;
    const b=3*(point.y-start.y)-2*c-tangents[index+1]!;
    const a=2*(start.y-point.y)+c+tangents[index+1]!;
    const y=(t:number)=>((a*t+b)*t+c)*t+start.y;
    const slope=(t:number)=>(3*a*t+2*b)*t+c;
    return Array.from({length:count},(_,i)=>{
      const left=i/count,right=(i+1)/count;
      const x=start.x+dx*i;
      const inPoint=coordinate(x+dx/3,y(left)+slope(left)/(3*count));
      const outPoint=coordinate(x+2*dx/3,y(right)-slope(right)/(3*count));
      return 'C'+inPoint+' '+outPoint+' '+coordinate(x+dx,y(right));
    });
  });
  if(first&&!intervalsCount && segmentBudget){
    const p=coordinate(first.x,first.y);
    segments.push(...Array<string>(segmentBudget).fill('C'+p+' '+p+' '+p));
  }
  const line = first ? [`M${coordinate(first.x, first.y)}`, ...segments].join(' ') : '';
  return {
    ceiling,
    ticks: Array.from({ length: intervals + 1 }, (_, index) => ceiling - step * index),
    points,
    line,
    area:
      first && last && points.length > 1
        ? `${line} L${last.x.toFixed(2)},${baseline} L${first.x.toFixed(2)},${baseline} Z`
        : '',
  };
}
