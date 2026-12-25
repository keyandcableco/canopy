// Canopy — js/grow/arenas.js: the places one can fight in. All of them are the round jungle of js/grow/index.js with its three routes and their gaps; an arena only changes the land and the planting.
// `jungle` changes nothing: it grows exactly as it did before there were others (tools/test-grow.mjs holds it to that).
//   flood  the land is let down until water stands between the trees     gorge  metres of rock between the ways           big  how thick the giants are     gap  metres between them
//   relief how hilly     few  so many of the smaller trees     under, vines  undergrowth and lianas, times the usual     air  whose air it has (js/render/lights.js), light: when one fights there
export const ARENAS = {
  jungle: { name: 'The jungle', note: 'Where you learned to fly, on a bright morning', light: 'morning' },
  flooded: { name: 'Flooded wood', note: 'Big trunks in still, dark water, by moonlight. Water ends a flight', light: 'moon', air: 'flooded', flood: 1, relief: 1.05, big: 1.2, gap: 13, few: 0.5, under: 1.2, vines: 1.3 },
  gorge: { name: 'The gorge', note: 'Rock walls along the stream, in a storm', light: 'storm', air: 'gorge', gorge: 13, relief: 0.7, big: 1, gap: 13, few: 0.9, under: 1.2, vines: 1.4 },
  hall: { name: 'Hall of giants', note: 'Enormous trunks, little else in the way, in the last sun', light: 'gold', air: 'court', relief: 0.5, big: 1.75, gap: 16, few: 0.12, under: 0.6, vines: 0.6 }
};
export const PICKS = Object.entries(ARENAS).map(([id, a]) => ({ id, name: a.name, note: a.note }));
