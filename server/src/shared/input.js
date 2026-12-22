// Small helpers for what the browser sends, for every controller.

export const isText = (value) => typeof value === 'string'

/** The :id in the URL, or null if it isn't a whole number. */
export const idFromUrl = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : null)

/**
 * Which part of a long list to send. `wanted` is ?page=… from the URL. A page that isn't there,
 * for example because rows were deleted meanwhile, becomes the nearest one that is.
 */
export function pageOf(wanted, total, perPage) {
  const pages = Math.max(1, Math.ceil(total / perPage))
  const page = Math.min(Math.max(1, Number.parseInt(wanted, 10) || 1), pages)
  return { page, pages, skip: (page - 1) * perPage, take: perPage }
}

// Makes a text fit. An emoji counts as two characters; if only its first half fits, that is
// dropped too, because the database can't store half an emoji.
export const cutText = (text, max) => String(text).slice(0, max).replace(/[\uD800-\uDBFF]$/, '')
