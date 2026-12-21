"use client"

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react"

export type Theme = "dark" | "light"

interface ThemeContextValue {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  animatedBg: boolean
  setAnimatedBg: (enabled: boolean) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
  animatedBg: true,
  setAnimatedBg: () => {},
})

const THEME_KEY = "onestep-theme"
const BG_KEY = "onestep-animated-bg"

const listeners = new Set<() => void>()

function emitChange() {
  listeners.forEach((listener) => listener())
}

function subscribe(callback: () => void) {
  listeners.add(callback)
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY || event.key === BG_KEY) callback()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(callback)
    window.removeEventListener("storage", onStorage)
  }
}

function getThemeSnapshot(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY)
    if (stored === "light" || stored === "dark") return stored
  } catch {
    // Ignore storage access errors.
  }
  return document.documentElement.classList.contains("light") ? "light" : "dark"
}

function getAnimatedBgSnapshot(): boolean {
  try {
    const stored = window.localStorage.getItem(BG_KEY)
    return stored === null ? true : stored === "true"
  } catch {
    return true
  }
}

function applyThemeToDom(theme: Theme) {
  const root = document.documentElement
  root.classList.remove("dark", "light")
  root.classList.add(theme)
  root.dataset.theme = theme
}

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore<Theme>(subscribe, getThemeSnapshot, () => "dark")
  const animatedBg = useSyncExternalStore<boolean>(subscribe, getAnimatedBgSnapshot, () => true)

  useEffect(() => {
    applyThemeToDom(theme)
  }, [theme])

  const setTheme = useCallback((next: Theme) => {
    applyThemeToDom(next)
    try {
      window.localStorage.setItem(THEME_KEY, next)
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
    emitChange()
  }, [])

  const toggleTheme = useCallback(() => {
    const next: Theme = getThemeSnapshot() === "dark" ? "light" : "dark"
    setTheme(next)
  }, [setTheme])

  const setAnimatedBg = useCallback((enabled: boolean) => {
    try {
      window.localStorage.setItem(BG_KEY, String(enabled))
    } catch {
      // Ignore storage errors.
    }
    emitChange()
  }, [])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, animatedBg, setAnimatedBg }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
