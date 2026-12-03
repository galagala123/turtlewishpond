/**
 * 祝福卡文案库。免费随机抽取，没有等级、没有稀有度，不可付费重抽。
 * 文案保持世俗化，不使用宗教表述。
 */
export interface Blessing {
  title: string
  text: string
}

export const BLESSINGS: Blessing[] = [
  { title: 'Take your time', text: "Going slowly is fine. You're still moving forward." },
  { title: 'Good news ahead', text: "The good news you're waiting for is already on its way." },
  { title: 'Wish come true', text: 'Saying your wish out loud is the first step.' },
  { title: 'Clear skies', text: "The breeze is gentle today. Do one small thing that makes you smile." },
  { title: 'All in good time', text: "Everything you've prepared will be useful at just the right moment." },
  { title: 'Little joys', text: 'Notice the small, lovely things around you. There are more than you think.' },
  { title: 'Sweet dreams', text: "Go to bed a little early tonight. Tomorrow you'll feel brighter." },
  { title: 'In bloom', text: "Every flower blooms in its own season. Yours is coming soon." },
  { title: 'Steady', text: 'No rush, no panic. Steady is more than enough.' },
  { title: 'Treat yourself', text: 'Remember to eat well and look after yourself.' },
  { title: 'Ripples', text: "One small kindness today can ripple out a long way." },
  { title: 'Fair winds', text: "The road ahead will be smoother than you expect." },
  { title: 'Golden hour', text: 'The evening light is just right, and so are you.' },
  { title: 'Kindred spirits', text: 'Somewhere not far away, someone is wishing for the same thing.' },
  { title: 'Courage', text: "That thing you've wanted to try? Today is a good day to start." },
  { title: 'Safe travels', text: 'May your way be easy and the lights be warm when you get home.' },
  { title: 'Breathe', text: 'Set your worries down for a moment. Rest, then carry on.' },
  { title: 'Learning', text: "Page by page, step by step. Progress is hiding in there." },
  { title: 'Good work', text: 'Every problem has an answer, and every busy week has an end.' },
  { title: 'Healthy days', text: 'Drink some water, take a walk. Your body will thank you.' },
  { title: 'Together', text: "The people you miss are missing you too." },
  { title: 'Fresh start', text: 'Every day can be a new beginning.' },
  { title: 'Morning dew', text: 'Even a small wish deserves to be taken seriously.' },
  { title: 'Little turtle', text: "The little turtle says: fast or slow, you'll get there." },
]

/** 从通用文案和当前主题的专属文案里一起抽 */
export function drawBlessing(extra: Blessing[] = [], rand: () => number = Math.random): Blessing {
  const pool = [...BLESSINGS, ...extra]
  return pool[Math.floor(rand() * pool.length)]
}
