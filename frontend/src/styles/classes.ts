export interface ClassToken {
  toString(): string
}

export function joinClasses(...tokens: ClassToken[]): string {
  return tokens.map((token) => String(token)).join(' ')
}
