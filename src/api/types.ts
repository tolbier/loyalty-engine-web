/** The balance of a wallet in one program's currency. */
export type Account = {
  currency: string
  balance: number
}

export type Wallet = {
  id: string
  memberId: string
  accounts: Account[]
}

export type Member = {
  id: string
  name: string
  email: string
  wallets: Wallet[]
}

export type NewMember = {
  name: string
  email: string
}

export type Page = {
  number: number
  size: number
}

export type Collection<T> = {
  items: T[]
  total: number
  pages: {
    first: Page | null
    prev: Page | null
    next: Page | null
    last: Page | null
  }
}

export type Health = {
  status: string
}
