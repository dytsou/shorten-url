export function isReadMethod(method: string): boolean {
  switch (method) {
    case 'GET':
    case 'HEAD':
      return true
    default:
      return false
  }
}
