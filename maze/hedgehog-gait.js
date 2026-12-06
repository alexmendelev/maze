const cycleDistance = 0.24;
const liftHeight = 0.031;

// Five steps of ground contact, then lift, swing and set the paw down.
const pawKeys = [
  [0.3125, 0], [0.1875, 0], [0.0625, 0], [-0.0625, 0],
  [-0.1875, 0], [-0.3125, 0], [-0.14, 0.80], [0.16, 0.91],
];

export function hedgehogPaw(distance, offset) {
  const phase = (distance / cycleDistance * pawKeys.length + offset) % pawKeys.length;
  const index = Math.floor(phase);
  const blend = phase - index;
  const [stride, lift] = pawKeys[index];
  const [nextStride, nextLift] = pawKeys[(index + 1) % pawKeys.length];
  return {
    stride: (stride + (nextStride - stride) * blend) * cycleDistance,
    lift: (lift + (nextLift - lift) * blend) * liftHeight,
  };
}
