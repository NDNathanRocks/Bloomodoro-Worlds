// Friendly world names, so a list of worlds doesn't read "Nathan's garden" ten times.
const WORDS = {
  meadow: [['Sunny', 'Clover', 'Petal', 'Honey', 'Daisy', 'Willow', 'Peach'], ['Patch', 'Nook', 'Meadow', 'Glade', 'Garden', 'Hill', 'Corner']],
  frost: [['Snowy', 'Frosted', 'Cocoa', 'Starlit', 'Pine', 'Hush', 'Mitten'], ['Lodge', 'Hollow', 'Cabin', 'Ridge', 'Den', 'Peak', 'Grove']],
  dunes: [['Golden', 'Moonlit', 'Amber', 'Saffron', 'Mirage', 'Lantern'], ['Oasis', 'Dunes', 'Caravan', 'Camp', 'Canyon', 'Mesa']],
  tide: [['Salty', 'Coconut', 'Breezy', 'Seashell', 'Lagoon', 'Sunset'], ['Shore', 'Cove', 'Atoll', 'Pier', 'Bay', 'Hut']],
  neon: [['Midnight', 'Pixel', 'Chrome', 'Laser', 'Synth', 'Static', 'Glitch'], ['Circuit', 'Tower', 'District', 'Arcade', 'Grid', 'Rooftop', 'Lab']],
  reef: [['Coral', 'Bubble', 'Kelp', 'Pearl', 'Tidepool', 'Lantern'], ['Reef', 'Grotto', 'Lagoon', 'Trench', 'Shoal', 'Garden']],
  arcane: [['Moonlit', 'Candlelit', 'Starry', 'Hexed', 'Whispering', 'Velvet', 'Owl'], ['Library', 'Tower', 'Study', 'Coven', 'Observatory', 'Common Room']],
  ember: [['Ember', 'Cinder', 'Molten', 'Ashen', 'Blazing', 'Obsidian'], ['Forge', 'Peak', 'Caldera', 'Keep', 'Crater', 'Hearth']],
  beat: [['Late Night', 'Golden Hour', 'Bassline', 'Vinyl', 'Neon', 'Block Party'], ['Studio', 'Session', 'Cypher', 'Booth', 'Rooftop', 'Mixtape']],
  gym: [['Iron', 'Morning', 'Power', 'Steady', 'Sweat', 'Peak'], ['Club', 'Grind', 'Sets', 'Crew', 'Yard', 'Squad']],
  dragon: [['Ember', 'Sky', 'Thunder', 'Jade', 'Scale', 'Ancient'], ['Roost', 'Lair', 'Aerie', 'Spire', 'Nest', 'Keep']],
  drive: [['Turbo', 'Midnight', 'Chrome', 'Nitro', 'Sunset', 'Drift'], ['Garage', 'Circuit', 'Pit Stop', 'Raceway', 'Strip', 'Speedway']],
};
const FALLBACK = WORDS.meadow;

export function worldName(theme, rnd = Math.random) {
  const [a, b] = WORDS[theme] || FALLBACK;
  return `${a[Math.floor(rnd() * a.length)]} ${b[Math.floor(rnd() * b.length)]}`;
}
