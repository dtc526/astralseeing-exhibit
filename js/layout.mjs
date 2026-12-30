// Art positions use equal-width wall segments and are centered within each one.
// Normalized coordinates are shared by the prints, light fixtures, and wall wash.
export function wallCenters(artworks, wall) {
  const works = artworks.filter(a => a.wall === wall).sort((a, b) => a.position - b.position);
  return new Map(works.map((a, i) => [a.position, (i + .5) / works.length]));
}
