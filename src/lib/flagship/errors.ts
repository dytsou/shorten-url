export class FlagshipUnavailableError extends Error {
  constructor(message = 'Flagship is not configured') {
    super(message)
    this.name = 'FlagshipUnavailableError'
  }
}

export class FlagshipManagementError extends Error {
  readonly status: number

  constructor(message: string, status = 502) {
    super(message)
    this.name = 'FlagshipManagementError'
    this.status = status
  }
}
