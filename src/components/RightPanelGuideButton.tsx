import { useEffect, useId, useState } from 'react'
import type { ComponentPropsWithoutRef } from 'react'
import { createPortal } from 'react-dom'

type Anchor = {
  host: HTMLElement
  left: number
  top: number
  width: number
  above: boolean
}
type Props = ComponentPropsWithoutRef<'button'> & { guide?: string }

export function GuideButton({
  guide,
  children,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  onKeyDown,
  'aria-describedby': describedBy,
  ...props
}: Props) {
  const id = useId()
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const visible = Boolean(anchor && guide)

  function show(element: HTMLButtonElement) {
    if (
      !guide ||
      (window.matchMedia && !window.matchMedia('(hover: hover)').matches)
    )
      return
    const rect = element.getBoundingClientRect()
    const margin = 8
    const width = Math.max(0, Math.min(280, window.innerWidth - 2 * margin))
    const above = rect.bottom + 90 > window.innerHeight && rect.top > 90
    setAnchor({
      host: element.closest('dialog') ?? document.body,
      left: Math.max(
        margin,
        Math.min(rect.left, window.innerWidth - width - margin)
      ),
      top: above ? rect.top - margin : rect.bottom + margin,
      width,
      above,
    })
  }

  useEffect(() => {
    if (!visible) return
    const dismiss = () => setAnchor(null)
    window.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [visible])

  return (
    <>
      <button
        {...props}
        aria-describedby={
          visible ? [describedBy, id].filter(Boolean).join(' ') : describedBy
        }
        onMouseEnter={(event) => {
          onMouseEnter?.(event)
          show(event.currentTarget)
        }}
        onMouseLeave={(event) => {
          onMouseLeave?.(event)
          setAnchor(null)
        }}
        onFocus={(event) => {
          onFocus?.(event)
          show(event.currentTarget)
        }}
        onBlur={(event) => {
          onBlur?.(event)
          setAnchor(null)
        }}
        onKeyDown={(event) => {
          if (visible && event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setAnchor(null)
          }
          onKeyDown?.(event)
        }}
      >
        {children}
      </button>
      {anchor &&
        guide &&
        createPortal(
          <span
            id={id}
            role="tooltip"
            className="pointer-events-none fixed z-[100] rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium leading-snug text-white shadow"
            style={{
              left: anchor.left,
              top: anchor.top,
              maxWidth: anchor.width,
              transform: anchor.above ? 'translateY(-100%)' : undefined,
            }}
          >
            {guide}
          </span>,
          anchor.host
        )}
    </>
  )
}
