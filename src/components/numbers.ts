const numberFormat = new Intl.NumberFormat('en-US')

/** A number with its thousands separated, as the app's English text writes it: 5,345,357. */
export const formatNumber = (n: number): string => numberFormat.format(n)
