// The example programs, in the order the README and the playground show them.
// `detail` is the size in pixels below which a self-referring picture stops.
// `still` is the `time` at which a moving example is rendered for the README.

export const examples = [
  { name: 'spiral', title: 'Spiral', group: 'Start here' },
  { name: 'tree', title: 'Tree', group: 'Start here' },
  { name: 'sierpinski', title: 'Gasket', group: 'Start here' },
  { name: 'fern', title: 'Fern', group: 'Start here', detail: 5 },
  { name: 'autumn', title: 'Autumn', group: 'Start here', detail: 3 },
  { name: 'truchet', title: 'Truchet tiles', group: 'Start here' },
  { name: 'panes', title: 'Panes', group: 'Start here' },
  { name: 'rings', title: 'Rings', group: 'Start here' },

  { name: 'pythagoras', title: 'Pythagoras tree', group: 'Showcase', detail: 2 },
  { name: 'dragon', title: 'Dragon curve', group: 'Showcase', detail: 3 },
  { name: 'limit', title: 'Limit', group: 'Showcase', detail: 3 },
  { name: 'chair', title: 'Chair tiling', group: 'Showcase' },
  { name: 'koch', title: 'Snowflake', group: 'Showcase' },
  { name: 'hilbert', title: 'Hilbert curve', group: 'Showcase' },
  { name: 'bloom', title: 'Bloom', group: 'Showcase', detail: 6 },

  { name: 'turning', title: 'Turning', group: 'Moving', still: 3 },
  { name: 'wind', title: 'Wind', group: 'Moving', detail: 3, still: 1 },
  { name: 'unfold', title: 'Unfold', group: 'Moving', detail: 3, still: 3.6 },
];
