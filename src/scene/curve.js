/**
 * A smooth curve through points like [place, [value, value, …]], in the order of their places.
 * It never swings past a point, so that colors on it can't turn into others.
 */
export function curveThrough(points) {
  const climbs = points.slice(1).map(([at, values], i) => {
    const [before, from] = points[i];
    return values.map((value, n) => (value - from[n]) / (at - before));
  });
  const slopes = points.map(([at, values], i) => values.map((_, n) => {
    if (i === 0) return climbs[0][n];
    const into = climbs[i - 1][n];
    if (i === climbs.length) return into;
    const out = climbs[i][n];
    if (into * out <= 0) return 0;
    const left = at - points[i - 1][0];
    const right = points[i + 1][0] - at;
    return (3 * (left + right)) / ((left + 2 * right) / into + (2 * left + right) / out);
  }));

  return (at) => {
    let i = 0;
    while (i < points.length - 2 && at > points[i + 1][0]) i += 1;
    const [start, from] = points[i];
    const [end, to] = points[i + 1];
    const width = end - start;
    const t = Math.min(Math.max((at - start) / width, 0), 1);
    return from.map((value, n) => (
      value * (1 + 2 * t) * (1 - t) ** 2
      + slopes[i][n] * width * t * (1 - t) ** 2
      + to[n] * t ** 2 * (3 - 2 * t)
      + slopes[i + 1][n] * width * t ** 2 * (t - 1)
    ));
  };
}
