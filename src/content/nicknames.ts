const ADJECTIVES = [
  'Sunny', 'Sleepy', 'Lucky', 'Cozy', 'Gentle', 'Happy', 'Curious', 'Shiny', 'Calm', 'Brave', 'Breezy', 'Mellow',
  'Golden', 'Dreamy', 'Cheery', 'Little', 'Quiet', 'Snug', 'Bubbly', 'Merry',
]

const NOUNS = ['Turtle', 'Shell', 'Pebble', 'Lotus', 'Koi', 'Lantern', 'Petal', 'Sprout', 'Breeze', 'Ripple', 'Clover', 'Acorn']

export function randomNickname(rand: () => number = Math.random): string {
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)]
  return `${pick(ADJECTIVES)} ${pick(NOUNS)}`
}
