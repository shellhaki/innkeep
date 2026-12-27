const paths = {
  Overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  Services: "M12 2 2 7l10 5 10-5z M2 12l10 5 10-5 M2 17l10 5 10-5",
  Machines: "M4 3h16a1 1 0 0 1 1 1v6H3V4a1 1 0 0 1 1-1z M3 14h18v7H3z M7 6.5h1 M7 17.5h1",
  Templates: "M3 4h18v16H3z M3 9h18 M10 9v11",
  Activity: "M2 12h5l3-8 4 16 3-8h5",
  Settings: "M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z",
  plus: "M12 5v14M5 12h14",
  right: "m9 6 6 6-6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  close: "M6 6l12 12M18 6 6 18",
  search: "M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  menu: "M3 6h18M3 12h18M3 18h18",
  upgrade: "M12 20V4m-7 7 7-7 7 7",
  check: "m4 12 5 5 11-11",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2",
  moon: "M21 14A9 9 0 0 1 10 3 9 9 0 1 0 21 14",
  arrow: "M5 19 19 5M6 5h13v13",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
}
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
