import { NavLink } from 'react-router-dom'

const linkClass = ({ isActive }) =>
  [
    'inline-flex items-center gap-2 font-display-sub text-[11px] tracking-[0.1em] text-[#111111] uppercase transition-opacity',
    isActive ? 'opacity-100' : 'opacity-55 hover:opacity-100',
  ].join(' ')

function IconSearch() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <circle cx="6" cy="6" r="4.25" stroke="currentColor" strokeWidth="1" />
      <path d="M9.2 9.2L12.5 12.5" stroke="currentColor" strokeWidth="1" />
    </svg>
  )
}

function IconLayers() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M1 9.5L7 12.5L13 9.5" stroke="currentColor" strokeWidth="1" />
      <path d="M1 7L7 10L13 7" stroke="currentColor" strokeWidth="1" />
      <path d="M1 4.5L7 7.5L13 4.5L7 1.5L1 4.5Z" stroke="currentColor" strokeWidth="1" />
    </svg>
  )
}

function IconAvatar() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <circle cx="7" cy="4.5" r="2.25" stroke="currentColor" strokeWidth="1" />
      <path d="M2.5 12.2C3.2 9.6 4.8 8.4 7 8.4C9.2 8.4 10.8 9.6 11.5 12.2" stroke="currentColor" strokeWidth="1" />
    </svg>
  )
}

function IconMenu() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M2 3.5H12" stroke="currentColor" strokeWidth="1" />
      <path d="M2 7H12" stroke="currentColor" strokeWidth="1" />
      <path d="M2 10.5H12" stroke="currentColor" strokeWidth="1" />
    </svg>
  )
}

export default function TopNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-ink bg-white">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-5 md:px-8">
        <NavLink to="/" className="group flex items-center gap-3 no-underline">
          <span
            className="grid h-7 w-7 place-items-center border border-ink"
            aria-hidden
          >
            <span className="flex h-3.5 w-3.5 overflow-hidden">
              <span className="h-full w-1/2 bg-[#FF2E2E]" />
              <span className="h-full w-1/2 bg-[#2563EB]" />
            </span>
          </span>
          <span className="font-display text-[15px] tracking-[0.14em] text-[#111111]">
            STRATA
          </span>
        </NavLink>

        <nav className="flex items-center gap-5 md:gap-7" aria-label="Primary">
          <NavLink to="/" className={linkClass} end>
            <IconSearch />
            <span className="hidden sm:inline">Archive</span>
          </NavLink>
          <NavLink to="/neural" className={linkClass}>
            <IconLayers />
            <span className="hidden sm:inline">Neural Map</span>
          </NavLink>
          <NavLink to="/cabinet" className={linkClass}>
            <IconMenu />
            <span className="hidden sm:inline">Cabinet</span>
          </NavLink>
          <NavLink to="/avatar" className={linkClass}>
            <IconAvatar />
            <span className="hidden sm:inline">Avatar</span>
          </NavLink>
        </nav>
      </div>
    </header>
  )
}
