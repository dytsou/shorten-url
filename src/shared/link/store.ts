export interface LinkPage {
  names: string[]
  cursor: string
}

export interface LinkListOptions {
  limit: number
  cursor?: string
  prefix?: string
}

export interface LinkStore {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
  list(options: LinkListOptions): Promise<LinkPage>
}

export class KvLinkStore implements LinkStore {
  readonly kv: KVNamespace

  constructor(kv: KVNamespace) {
    this.kv = kv
  }

  get(key: string): Promise<string | null> {
    return this.kv.get(key)
  }

  async put(key: string, value: string): Promise<void> {
    await this.kv.put(key, value)
  }

  async delete(key: string): Promise<void> {
    await this.kv.delete(key)
  }

  async list(options: LinkListOptions): Promise<LinkPage> {
    const listed = await this.kv.list({
      limit: options.limit,
      cursor: options.cursor || undefined,
      prefix: options.prefix || undefined,
    })
    return {
      names: listed.keys.map((item) => item.name),
      cursor: listed.list_complete ? '' : (listed.cursor ?? ''),
    }
  }
}
