/** The curve passes through each month and stays within adjacent values. */
export function salesChartGeometry(values: readonly number[], reference: readonly number[] = []) {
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
  const segments = points.slice(1).map((point, index) => {
    const previous = points[index]!;
    const dx = (point.x - previous.x) / 3;
    const startControl = coordinate(previous.x + dx, previous.y + tangents[index]! / 3);
    const endControl = coordinate(point.x - dx, point.y - tangents[index + 1]! / 3);
    return `C${startControl} ${endControl} ${coordinate(point.x, point.y)}`;
  });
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
