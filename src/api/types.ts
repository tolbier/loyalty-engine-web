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

/** The points to earn or redeem in one program's currency. */
export type Movement = {
  currency: string
  amount: number
  externalReference?: string
}

/** One double-entry posting of a transaction. */
export type Entry = {
  account: string
  amount: number
  currency: string
}

/** A ledger transaction, with the balances of the member accounts it touched. */
export type Transaction = {
  id: string
  kind: 'earn' | 'redeem' | 'reversal'
  externalReference: string | null
  reason: string | null
  insertedAt: string
  entries: Entry[]
  accounts: Account[]
}
