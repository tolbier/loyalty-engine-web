/** A moment of the API, an ISO 8601 string, in the user's locale and time zone. */
export const formatTime = (iso: string) => new Date(iso).toLocaleString()
