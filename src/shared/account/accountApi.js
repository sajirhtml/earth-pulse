// Requests to /api/account (server/src/shared/accountRoutes.js).
import { call } from '../api'

const URL = '/api/account'

// These two return the account as it is now.
export const saveProfile = async (fields) => (await call('PUT', URL, fields)).user
export const changePassword = async (fields) => (await call('PUT', `${URL}/password`, fields)).user

export const logoutOthers = () => call('POST', `${URL}/logout-others`)
export const deleteAccount = (fields) => call('POST', `${URL}/delete`, fields)
