/**
 * An example of a file to import (API D68), in JSON Lines: a customer, and then
 * an earn and a redemption of theirs, in the currency of one of the partner's
 * programs.
 */
export function importExample(currency: string): string {
  const customerReference = 'example-customer'
  const records = [
    { record: 'customer', customerReference, name: 'Example Customer', email: 'customer@example.com' },
    { record: 'operation', customerReference, operationId: 'example-1', type: 'earn', currency, amount: 100 },
    {
      record: 'operation',
      customerReference,
      operationId: 'example-2',
      type: 'redeem',
      currency,
      amount: 30,
    },
  ]
  return records.map((record) => `${JSON.stringify(record)}\n`).join('')
}
