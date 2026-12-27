/** A self-certifying room id ends with the user id of the host. */
export const hostIdOf = (roomId: string): string | null => /^[^~]+~([0-9A-Za-z]{22})$/.exec(roomId)?.[1] ?? null
