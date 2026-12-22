import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leadsSomewhere, popupFor } from './notifications.js'

// Built from local time, so this works in any time zone.
const time = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const NOW = time(10, 14, 20)
const note = (id, at, read = false) => ({ id, at: new Date(at).toISOString(), read })

test('the pop-up shows the newest unread notification', () => {
  const list = [note(3, time(10, 14, 19), true), note(2, time(10, 14, 18)), note(1, time(10, 14, 15))]
  assert.equal(popupFor(list, NOW).id, 2)
})

test('nothing pops up once it has been read, or when it is old news', () => {
  assert.equal(popupFor([note(1, time(10, 14, 19), true)], NOW), null)
  assert.equal(popupFor([note(1, time(10, 14, 5))], NOW), null)
  assert.equal(popupFor([], NOW), null)
})

test('a message leads to its module, to a page, or nowhere', () => {
  assert.equal(leadsSomewhere({ module: 'air', target: '4ca2d1' }), true)
  assert.equal(leadsSomewhere({ module: 'water', target: null }), true)
  assert.equal(leadsSomewhere({ module: null, target: '/account' }), true)
  assert.equal(leadsSomewhere({ module: null, target: null }), false)
})
