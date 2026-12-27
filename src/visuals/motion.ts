type Query = Pick<MediaQueryList, 'matches' | 'addEventListener'>
type Choice = {read: () => boolean | null; write: (calm: boolean) => void}

/**
 * Whether this device shows still images instead of animations.
 * Follows the system setting for reduced motion, until someone makes their own choice in the app.
 */
export class MotionSetting {
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly system: Query,
    private readonly choice: Choice
  ) {
    system.addEventListener('change', () => this.emit())
  }

  get calm(): boolean {
    return this.choice.read() ?? this.system.matches
  }

  set(calm: boolean): void {
    this.choice.write(calm)
    this.emit()
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}

let setting: MotionSetting | null = null

/** The setting for this device. The styles follow it through the data-calm attribute. */
export const useMotion = (choice: Choice): MotionSetting => {
  const created = new MotionSetting(window.matchMedia('(prefers-reduced-motion: reduce)'), choice)
  const apply = (): void => void document.documentElement.toggleAttribute('data-calm', created.calm)
  created.onChange(apply)
  setting = created
  apply()
  return created
}

export const motion = (): MotionSetting => {
  if (!setting) throw new Error('Call useMotion first')
  return setting
}
