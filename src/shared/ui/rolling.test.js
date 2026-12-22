import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roll } from './rolling.js'

// The drums as they stand, left to right: where each digit has turned to, and the other characters.
const drums = ({ cells }) => cells.map(({ char, turn }) => turn ?? char)
const from = (...texts) => texts.reduce((state, text) => roll(state, text), null)

test('each digit gets a drum, and everything else stays a character', () => {
  assert.deepEqual(drums(from('2,949')), [2, ',', 9, 4, 9])
  assert.deepEqual(drums(from('23.810°')), [2, 3, '.', 8, 1, 0, '°'])
  assert.deepEqual(drums(from('—')), ['—'])
})

test('9 rolls on to 0 when the number goes up, and back again when it goes down', () => {
  assert.deepEqual(drums(from('19', '20')), [2, 10])
  assert.deepEqual(drums(from('20', '19')), [1, -1])
  assert.deepEqual(drums(from('19', '20', '19')), [1, 9])
})

test('a drum that shows the same digit stays still', () => {
  assert.deepEqual(drums(from('23.810', '23.811')), [2, 3, '.', 8, 1, 1])
})

test('no drum turns all the way round, however far the number jumps', () => {
  const before = from('2,949')
  const after = roll(before, '11,200')
  const turned = (place) => after.cells.find((cell) => cell.place === place).turn - before.cells.find((cell) => cell.place === place).turn
  assert.deepEqual([0, 1, 2, 4].map(turned), [1, 6, 3, 9])
})

test('digits keep their drum when the number gets longer or shorter', () => {
  const places = ({ cells }) => cells.map(({ place }) => place)
  const longer = from('999', '1,000')
  assert.deepEqual(places(longer), [4, 3, 2, 1, 0]) // counted from the right
  assert.deepEqual(drums(longer), [1, ',', 10, 10, 10])
  assert.deepEqual(drums(roll(longer, '999')), [9, 9, 9])
})

test('a number can come and go', () => {
  assert.deepEqual(drums(from('950', '—')), ['—'])
  assert.deepEqual(drums(from('—', '950')), [9, 5, 0])
})
