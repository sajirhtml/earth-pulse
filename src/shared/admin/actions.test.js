import { test } from 'node:test'
import assert from 'node:assert/strict'
import { actionsFor } from './actions.js'

const offered = (account) => actionsFor({ role: 'USER', suspended: false, ...account }).map((action) => action.label)

test('an ordinary account can be made an admin, suspended or deleted', () => {
  assert.deepEqual(offered({}), ['Make admin', 'Give a temporary password', 'Suspend', 'Delete account'])
})

test('a suspended account has to be reactivated before it can become an admin', () => {
  assert.deepEqual(offered({ suspended: true }), ['Reactivate', 'Give a temporary password', 'Delete account'])
})

test('another admin can only lose their admin rights', () => {
  assert.deepEqual(offered({ role: 'ADMIN' }), ['Take away admin rights'])
})

test('every action says what it does and asks a question first', () => {
  const all = [...actionsFor({ role: 'ADMIN' }), ...actionsFor({ suspended: true }), ...actionsFor({ suspended: false })]
  for (const { label, about, question } of all) {
    assert.ok(about.endsWith('.'), label)
    assert.match(question('Ana'), /Ana.*\?$/, label)
  }
})
