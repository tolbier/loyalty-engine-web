/** One JSON:API error object, as the API returns it. */
export type ApiErrorObject = {
  status: number
  code: string
  title: string
  detail?: string
  /** JSON pointer to the request field at fault, such as `/data/attributes/email`. */
  pointer?: string
}

/** The API answered with a JSON:API error document. */
export class ApiError extends Error {
  override readonly name = 'ApiError'
  readonly status: number
  readonly errors: ApiErrorObject[]

  constructor(status: number, errors: ApiErrorObject[]) {
    super(`API error ${status}: ${errors.map((e) => e.code).join(', ')}`)
    this.status = status
    this.errors = errors
  }
}

/** No response arrived: the API is unreachable or CORS blocked the request. */
export class NetworkError extends Error {
  override readonly name = 'NetworkError'

  constructor(options?: { cause?: unknown }) {
    super('The API could not be reached', options)
  }
}

/** A response arrived, but not in the shape the client expects. */
export class ResponseFormatError extends Error {
  override readonly name = 'ResponseFormatError'
  readonly status: number

  constructor(status: number, message: string) {
    super(`Unexpected API response (${status}): ${message}`)
    this.status = status
  }
}
