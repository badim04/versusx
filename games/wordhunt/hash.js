// Word Hunt answers, scrambled. The server sends the browser a number for each word on the grid, so a swipe gets
// its "right" or "not a word" at once, without waiting for the network; the words themselves can't be read from it.
// The server still checks every word and keeps the score.
export function wordKey(salt, word) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < word.length; i++) { h ^= word.charCodeAt(i); h = Math.imul(h, 16777619); h ^= h >>> 13; }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
