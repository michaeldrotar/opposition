/** Everybody is a colour and an animal. The website checks names against these lists, so nobody can write their own on somebody else's screen. */
export const COLORS: Record<string, string> = {
  Amber: '#ffc061', Blue: '#6ba8ff', Coral: '#ff8a73', Golden: '#ffe07a', Green: '#5fe08a', Lime: '#c2f15c',
  Orange: '#ff9d3d', Pink: '#ff8fce', Purple: '#b98aff', Red: '#ff6464', Silver: '#cfd8ea', Teal: '#4fe0d0',
}
export const ANIMALS = [
  'Badger', 'Beaver', 'Buffalo', 'Camel', 'Cheetah', 'Dolphin', 'Falcon', 'Ferret', 'Flamingo', 'Gecko', 'Giraffe', 'Hedgehog',
  'Hippopotamus', 'Iguana', 'Jaguar', 'Koala', 'Lemur', 'Llama', 'Lobster', 'Moose', 'Narwhal', 'Octopus', 'Otter', 'Panda',
  'Pelican', 'Penguin', 'Rabbit', 'Raccoon', 'Rhino', 'Salamander', 'Tortoise', 'Walrus', 'Wombat', 'Zebra',
]

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
export const randomName = () => `${pick(Object.keys(COLORS))} ${pick(ANIMALS)}`
export const isName = (name: unknown): name is string => {
  if (typeof name !== 'string') return false
  const [color, animal, ...rest] = name.split(' ')
  return !rest.length && Object.keys(COLORS).includes(color) && ANIMALS.includes(animal)
}
export const colorOf = (name: string) => COLORS[name.split(' ')[0]]
