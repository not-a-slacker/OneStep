"use client"

import type { CSSProperties } from "react"
import { useTheme } from "@/components/providers/ThemeProvider"

type MotifKind = "flower5" | "flower4" | "dot" | "ring" | "sparkle" | "diamond"

interface FloatingElement {
  id: string
  kind: MotifKind
  left: string
  top: string
  size: number
  tone: "pink" | "purple" | "lavender" | "rose"
  motion: "bg-float-1" | "bg-float-2" | "bg-float-3"
  dur: string
  delay: string
  opacityLight: number
  opacityDark: number
}

const ELEMENTS: FloatingElement[] = [
  // Delicate flowers
  { id: "f1", kind: "flower5", left: "7%", top: "14%", size: 38, tone: "pink", motion: "bg-float-1", dur: "21s", delay: "-3s", opacityLight: 0.42, opacityDark: 0.16 },
  { id: "f2", kind: "flower4", left: "86%", top: "12%", size: 34, tone: "purple", motion: "bg-float-2", dur: "24s", delay: "-7s", opacityLight: 0.38, opacityDark: 0.16 },
  { id: "f3", kind: "flower5", left: "78%", top: "68%", size: 44, tone: "rose", motion: "bg-float-3", dur: "27s", delay: "-11s", opacityLight: 0.36, opacityDark: 0.15 },
  { id: "f4", kind: "flower4", left: "14%", top: "76%", size: 32, tone: "lavender", motion: "bg-float-2", dur: "22s", delay: "-5s", opacityLight: 0.42, opacityDark: 0.16 },
  { id: "f5", kind: "flower5", left: "52%", top: "86%", size: 28, tone: "pink", motion: "bg-float-1", dur: "25s", delay: "-14s", opacityLight: 0.34, opacityDark: 0.13 },
  { id: "f6", kind: "flower4", left: "44%", top: "10%", size: 24, tone: "lavender", motion: "bg-float-3", dur: "23s", delay: "-9s", opacityLight: 0.32, opacityDark: 0.13 },

  // Rings & soft geometric shapes
  { id: "r1", kind: "ring", left: "24%", top: "24%", size: 22, tone: "purple", motion: "bg-float-2", dur: "19s", delay: "-2s", opacityLight: 0.34, opacityDark: 0.16 },
  { id: "r2", kind: "ring", left: "91%", top: "46%", size: 28, tone: "pink", motion: "bg-float-1", dur: "26s", delay: "-8s", opacityLight: 0.32, opacityDark: 0.14 },
  { id: "s1", kind: "sparkle", left: "66%", top: "22%", size: 18, tone: "rose", motion: "bg-float-3", dur: "18s", delay: "-4s", opacityLight: 0.44, opacityDark: 0.2 },
  { id: "s2", kind: "sparkle", left: "32%", top: "62%", size: 16, tone: "purple", motion: "bg-float-1", dur: "20s", delay: "-12s", opacityLight: 0.38, opacityDark: 0.18 },
  { id: "d1", kind: "diamond", left: "6%", top: "48%", size: 16, tone: "lavender", motion: "bg-float-2", dur: "23s", delay: "-6s", opacityLight: 0.36, opacityDark: 0.16 },
  { id: "d2", kind: "diamond", left: "62%", top: "54%", size: 14, tone: "pink", motion: "bg-float-3", dur: "25s", delay: "-15s", opacityLight: 0.3, opacityDark: 0.14 },

  // Soft moving dots
  { id: "p1", kind: "dot", left: "18%", top: "38%", size: 9, tone: "pink", motion: "bg-float-1", dur: "16s", delay: "-1s", opacityLight: 0.45, opacityDark: 0.22 },
  { id: "p2", kind: "dot", left: "72%", top: "36%", size: 11, tone: "purple", motion: "bg-float-2", dur: "19s", delay: "-9s", opacityLight: 0.42, opacityDark: 0.2 },
  { id: "p3", kind: "dot", left: "38%", top: "82%", size: 8, tone: "rose", motion: "bg-float-3", dur: "17s", delay: "-5s", opacityLight: 0.44, opacityDark: 0.2 },
  { id: "p4", kind: "dot", left: "82%", top: "86%", size: 10, tone: "lavender", motion: "bg-float-1", dur: "21s", delay: "-13s", opacityLight: 0.46, opacityDark: 0.22 },
  { id: "p5", kind: "dot", left: "58%", top: "16%", size: 7, tone: "pink", motion: "bg-float-2", dur: "15s", delay: "-6s", opacityLight: 0.45, opacityDark: 0.22 },
  { id: "p6", kind: "dot", left: "26%", top: "8%", size: 10, tone: "purple", motion: "bg-float-3", dur: "22s", delay: "-10s", opacityLight: 0.4, opacityDark: 0.18 },
  { id: "p7", kind: "dot", left: "93%", top: "28%", size: 8, tone: "rose", motion: "bg-float-1", dur: "18s", delay: "-4s", opacityLight: 0.44, opacityDark: 0.2 },
  { id: "p8", kind: "dot", left: "11%", top: "62%", size: 12, tone: "pink", motion: "bg-float-2", dur: "24s", delay: "-16s", opacityLight: 0.35, opacityDark: 0.16 },
]

const TONE_COLORS: Record<FloatingElement["tone"], { light: string; dark: string }> = {
  pink: { light: "#ec4899", dark: "#f472b6" },
  purple: { light: "#9333ea", dark: "#a855f7" },
  lavender: { light: "#a855f7", dark: "#818cf8" },
  rose: { light: "#f43f5e", dark: "#fb7185" },
}

export default function DynamicBackground() {
  const { theme, animatedBg } = useTheme()
  const isLight = theme === "light"

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Ambient soft pastel gradient orbs */}
      <div
        className={`absolute -left-24 -top-24 h-[28rem] w-[28rem] rounded-full blur-3xl transition-colors duration-500 ${
          animatedBg ? "bg-orb-drift" : ""
        }`}
        style={
          {
            "--dur": "24s",
            "--delay": "0s",
            background: isLight
              ? "radial-gradient(circle, rgba(244,114,182,0.28) 0%, rgba(244,114,182,0) 70%)"
              : "radial-gradient(circle, rgba(168,85,247,0.12) 0%, rgba(168,85,247,0) 70%)",
          } as CSSProperties
        }
      />
      <div
        className={`absolute -right-24 top-1/4 h-[32rem] w-[32rem] rounded-full blur-3xl transition-colors duration-500 ${
          animatedBg ? "bg-orb-drift" : ""
        }`}
        style={
          {
            "--dur": "28s",
            "--delay": "-8s",
            background: isLight
              ? "radial-gradient(circle, rgba(192,132,252,0.28) 0%, rgba(192,132,252,0) 70%)"
              : "radial-gradient(circle, rgba(59,130,246,0.10) 0%, rgba(59,130,246,0) 70%)",
          } as CSSProperties
        }
      />
      <div
        className={`absolute -bottom-28 left-1/3 h-[26rem] w-[26rem] rounded-full blur-3xl transition-colors duration-500 ${
          animatedBg ? "bg-orb-drift" : ""
        }`}
        style={
          {
            "--dur": "32s",
            "--delay": "-14s",
            background: isLight
              ? "radial-gradient(circle, rgba(251,182,206,0.30) 0%, rgba(251,182,206,0) 70%)"
              : "radial-gradient(circle, rgba(236,72,153,0.08) 0%, rgba(236,72,153,0) 70%)",
          } as CSSProperties
        }
      />

      {/* Drifting minimalist flowers, geometric shapes & dots */}
      {ELEMENTS.map((item) => {
        const color = isLight ? TONE_COLORS[item.tone].light : TONE_COLORS[item.tone].dark
        const opacity = isLight ? item.opacityLight : item.opacityDark

        return (
          <div
            key={item.id}
            className={`absolute will-change-transform ${animatedBg ? item.motion : ""}`}
            style={
              {
                left: item.left,
                top: item.top,
                opacity,
                color,
                "--dur": item.dur,
                "--delay": item.delay,
              } as CSSProperties
            }
          >
            <Motif kind={item.kind} size={item.size} />
          </div>
        )
      })}
    </div>
  )
}

function Motif({ kind, size }: { kind: MotifKind; size: number }) {
  if (kind === "dot") {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
        <circle cx="8" cy="8" r="6" />
      </svg>
    )
  }

  if (kind === "ring") {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <circle cx="16" cy="16" r="12" stroke="currentColor" strokeWidth="2.2" />
      </svg>
    )
  }

  if (kind === "diamond") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
        <rect x="12" y="2" width="14" height="14" rx="3.5" transform="rotate(45 12 2)" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    )
  }

  if (kind === "sparkle") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2C12.8 7.5 16.5 11.2 22 12C16.5 12.8 12.8 16.5 12 22C11.2 16.5 7.5 12.8 2 12C7.5 11.2 11.2 7.5 12 2Z" />
      </svg>
    )
  }

  if (kind === "flower4") {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <g fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.2">
          <ellipse cx="20" cy="11" rx="5.5" ry="8.5" />
          <ellipse cx="20" cy="29" rx="5.5" ry="8.5" />
          <ellipse cx="11" cy="20" rx="8.5" ry="5.5" />
          <ellipse cx="29" cy="20" rx="8.5" ry="5.5" />
        </g>
        <circle cx="20" cy="20" r="3.4" fill="currentColor" fillOpacity="0.65" />
      </svg>
    )
  }

  // 5-petal blossom
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <g fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.2">
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse
            key={angle}
            cx="24"
            cy="12.5"
            rx="5.5"
            ry="9.5"
            transform={`rotate(${angle} 24 24)`}
          />
        ))}
      </g>
      <circle cx="24" cy="24" r="3.8" fill="currentColor" fillOpacity="0.65" />
    </svg>
  )
}
