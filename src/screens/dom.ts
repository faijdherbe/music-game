type Child = Node | string | null | false | undefined

type Props<K extends keyof HTMLElementTagNameMap> = {
  class?: string
  data?: Record<string, string>
  aria?: Record<string, string>
  on?: {[E in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[E]) => void}
} & Partial<Omit<HTMLElementTagNameMap[K], 'children' | 'style' | 'dataset'>>

/** Creates an element. Text always ends up as text, never as HTML. */
export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> = {}, ...children: Child[]): HTMLElementTagNameMap[K] => {
  const {class: className, data, aria, on, ...rest} = props
  const element = document.createElement(tag)
  if (className) element.className = className
  Object.assign(element, rest)
  Object.assign(element.dataset, data)
  for (const [name, value] of Object.entries(aria ?? {})) element.setAttribute(`aria-${name}`, value)
  for (const [name, handler] of Object.entries(on ?? {})) element.addEventListener(name, handler as EventListener)
  element.append(...children.filter(child => child !== null && child !== false && child !== undefined))
  return element
}

/** A screen that is on the page, with everything needed to clean it up. */
export type Screen = {
  element: HTMLElement
  destroy: () => void
}

/** Finds the largest font size at which the text fits its box. */
export const fitText = (element: HTMLElement, max: number, min = 24): void => {
  let low = min
  let high = Math.max(min, Math.round(max))
  const fits = (size: number): boolean => {
    element.style.fontSize = `${size}px`
    return element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight
  }
  if (fits(high)) return
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2)
    if (fits(middle)) low = middle
    else high = middle
  }
  fits(low)
}
