/**
 * The mark a settings search leaves on the setting it found (Settings' reveal), shaped to where it lands: inside a
 * row that has room round what's in it, with the row's own corners, or the corners of the card it's in where it
 * shares them (drawn square, the card's round corners cut it off); and a little outside a row that has none, as a
 * tick box's label, which it ran through the box of (the owner's word, 12 December).
 */
export function markFrames(row: HTMLElement): Keyframe[] {
  const style = getComputedStyle(row)
  const roomy = parseFloat(style.paddingLeft) >= 8 && parseFloat(style.paddingRight) >= 8
  // Corners of its own, as a segment of Light, Dark and System or a wallpaper's tile: inside them, room or none, as
  // outside it spilled over the next segment.
  const shaped = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius].some((radius) => parseFloat(radius) > 0)
  if (!roomy && !shaped) {
    const borderRadius = '8px'
    return [
      { backgroundColor: 'var(--color-item-active)', boxShadow: '0px 0px 0px 4px var(--color-item-active), 0px 0px 0px 6px var(--color-accent)', borderRadius },
      { backgroundColor: 'transparent', boxShadow: '0px 0px 0px 4px transparent, 0px 0px 0px 6px transparent', borderRadius },
    ]
  }
  const borderRadius = corners(row, style)
  return [
    { backgroundColor: 'var(--color-item-active)', boxShadow: 'inset 0 0 0 2px var(--color-accent)', borderRadius },
    { backgroundColor: 'transparent', boxShadow: 'inset 0 0 0 2px transparent', borderRadius },
  ]
}

/** The row's own corners, or, square, those of the card that holds it (and cuts off what's past them) where it meets them. */
function corners(row: HTMLElement, style: CSSStyleDeclaration): string {
  const own = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius]
  if (own.some((radius) => parseFloat(radius) > 0)) return style.borderRadius
  let card = row.parentElement
  while (card && getComputedStyle(card).overflow === 'visible') card = card.parentElement
  if (!card) return '0px'
  const held = getComputedStyle(card)
  const box = card.getBoundingClientRect()
  const inner = {
    top: box.top + parseFloat(held.borderTopWidth),
    right: box.right - parseFloat(held.borderRightWidth),
    bottom: box.bottom - parseFloat(held.borderBottomWidth),
    left: box.left + parseFloat(held.borderLeftWidth),
  }
  const at = row.getBoundingClientRect()
  const near = (a: number, b: number) => Math.abs(a - b) < 1
  const inside = (radius: string, border: string) => Math.max(0, parseFloat(radius) - parseFloat(border))
  const radii = [
    near(at.top, inner.top) && near(at.left, inner.left) ? inside(held.borderTopLeftRadius, held.borderTopWidth) : 0,
    near(at.top, inner.top) && near(at.right, inner.right) ? inside(held.borderTopRightRadius, held.borderTopWidth) : 0,
    near(at.bottom, inner.bottom) && near(at.right, inner.right) ? inside(held.borderBottomRightRadius, held.borderBottomWidth) : 0,
    near(at.bottom, inner.bottom) && near(at.left, inner.left) ? inside(held.borderBottomLeftRadius, held.borderBottomWidth) : 0,
  ]
  const [a, b, c, d] = radii.map((radius) => `${radius}px`)
  return a === b && b === c && c === d ? a : `${a} ${b} ${c} ${d}`
}
