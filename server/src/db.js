// One database connection, shared by every part of the server.
import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient()
