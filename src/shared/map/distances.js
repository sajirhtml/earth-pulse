/**
 * How far every pixel of a square picture is from the outline of the shape in it, in pixels:
 * positive inside, negative outside, and never more than `reach`. `cover` says how much of each
 * pixel the shape covers, from 0 to 1, row by row.
 */
export function outlineDistances(cover, size, reach) {
  const distances = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inside = cover[y * size + x] > 0.5
      let nearest = reach
      for (let v = Math.max(0, y - reach); v <= Math.min(size - 1, y + reach); v++) {
        for (let u = Math.max(0, x - reach); u <= Math.min(size - 1, x + reach); u++) {
          // How much of that pixel is on our side of the outline. All of it: the outline is
          // further away. Half: it runs through the middle. Less: it's a bit closer by.
          const ours = inside ? cover[v * size + u] : 1 - cover[v * size + u]
          if (ours < 1) nearest = Math.min(nearest, Math.sqrt((u - x) ** 2 + (v - y) ** 2) + ours - 0.5)
        }
      }
      distances[y * size + x] = inside ? nearest : -nearest
    }
  }
  return distances
}
