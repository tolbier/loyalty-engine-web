/** Each figure of a `Stats` list as its label and value, in order. */
export function statsOf(list: HTMLElement): [string, string][] {
  return [...list.querySelectorAll('li')].map((item) => [
    item.querySelector('.stat__label')?.textContent ?? '',
    item.querySelector('.stat__value')?.textContent ?? '',
  ])
}
