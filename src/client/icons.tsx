import type { Mood } from '../shared/types'

interface IconProps {
  size?: number
  className?: string
}

const base = (size = 16) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true
})

export const IconPage = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" />
    <path d="M14 2v5h5" />
    <path d="M9 13h6M9 17h4" />
  </svg>
)

export const IconSmile = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 14.5a5 5 0 0 0 8 0M9 9.5h.01M15 9.5h.01" />
  </svg>
)

export const IconCalendar = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
)

export const IconSearch = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
)

export const IconTemplate = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18M9 21V9" />
  </svg>
)

export const IconHistory = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l3 2" />
  </svg>
)

export const IconBackup = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 19h14" />
  </svg>
)

export const IconBold = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7z" />
    <path d="M7 12h7a3.5 3.5 0 0 1 0 7H7z" />
  </svg>
)

export const IconItalic = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M19 4h-9M14 20H5M15 4 9 20" />
  </svg>
)

export const IconHeading = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M6 5v14M18 5v14M6 12h12" />
  </svg>
)

export const IconList = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M9 6h11M9 12h11M9 18h11" />
    <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
  </svg>
)

export const IconCheckList = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="m3.5 6.5 1.5 1.5 3-3M11 6.5h9M3.5 12.5 5 14l3-3M11 12.5h9M3.5 18.5 5 20l3-3M11 18.5h9" />
  </svg>
)

export const IconQuote = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M10 11H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6a4 4 0 0 1-4 4" />
    <path d="M20 11h-4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6a4 4 0 0 1-4 4" />
  </svg>
)

export const IconPhoto = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="8.5" cy="9.5" r="1.5" />
    <path d="m21 15-5-5-4 4-3-3-6 6" />
  </svg>
)

export const IconTrash = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14" />
  </svg>
)

export const IconPlus = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const IconChevronLeft = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="m15 18-6-6 6-6" />
  </svg>
)

export const IconChevronRight = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="m9 18 6-6-6-6" />
  </svg>
)

export const IconCopy = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
)

export const IconClose = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
)

export const IconMood = ({ mood, size = 18 }: { mood: Mood; size?: number }) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="9" cy="10" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="15" cy="10" r="0.9" fill="currentColor" stroke="none" />
    {mood === 'great' && <path d="M7.5 14c1 2.2 2.6 3.2 4.5 3.2s3.5-1 4.5-3.2z" />}
    {mood === 'good' && <path d="M8.2 14.5c1 1.6 2.3 2.3 3.8 2.3s2.8-.7 3.8-2.3" />}
    {mood === 'okay' && <path d="M8.5 15h7" />}
    {mood === 'low' && <path d="M8.5 16c1-1.3 2.2-1.8 3.5-1.8s2.5.5 3.5 1.8" />}
    {mood === 'rough' && <path d="M7.5 16.5c1.1-1.8 2.6-2.5 4.5-2.5s3.4.7 4.5 2.5" />}
  </svg>
)

export const IconPen = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5z" />
    <path d="M14.5 6l3 3" />
  </svg>
)

export const IconMic = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <rect x="9" y="2.5" width="6" height="12" rx="3" />
    <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22" />
  </svg>
)

export const IconSticker = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M20 13V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h7z" />
    <path d="M13 20v-4a3 3 0 0 1 3-3h4M8 9h.01M14 9h.01M8 13c.8.8 1.800 1 3 1" />
  </svg>
)

export const IconBrush = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M20.500 3.500c-4 1.500-8.500 5.500-10.500 9l2 2c3.500-2 7.500-6.500 8.500-11z" />
    <path d="M9 14c-3 0-3.500 2-3.500 3.500S4.500 20 3 20c1.500 1.300 7 1.500 8-3" />
  </svg>
)

export const IconThemes = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M12 3a9 9 0 1 0 0 18c1.700 0 2-1.200 1.500-2.300-.6-1.400.2-2.700 1.800-2.700H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10z" />
    <path d="M7.500 11h.01M10.500 7h.01M15 7.500h.01" />
  </svg>
)

export const IconGoals = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </svg>
)

export const IconCheck = ({ size, className }: IconProps) => (
  <svg {...base(size)} className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)
