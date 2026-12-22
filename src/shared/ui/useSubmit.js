import { useState } from 'react'

/**
 * For a form that saves something:
 *   const { busy, error, onSubmit } = useSubmit(async (fields, form) => { ... })
 * `fields` is { name: value } for every named input, so a new field only needs a new input.
 * If the function throws, `error` is the message to show; clearError() removes it.
 */
export default function useSubmit(action) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    setBusy(true)
    setError('')
    try {
      await action(fields, form)
    } catch (problem) {
      setError(problem.message)
    }
    setBusy(false)
  }

  return { busy, error, clearError: () => setError(''), onSubmit }
}
