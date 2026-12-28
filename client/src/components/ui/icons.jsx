// Line icons drawn on a 24 × 24 grid. They sit beside a text label, so screen readers skip them.
const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  users:
    "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.500a3.5 3.5 0 010 6.500M18 14.300c2.1.8 3.5 2.8 3.5 5.7",
  user: "M12 11.500a4 4 0 100-8 4 4 0 000 8zM4.5 20.500c0-4 3.4-6.5 7.5-6.500s7.5 2.5 7.5 6.5",
  badge: "M12 3l7 3v5c0 4.5-2.9 8.3-7 10-4.1-1.7-7-5.5-7-10V6zM9 12l2 2 4-4.5",
  layers: "M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5",
  book: "M5 4.500h11a3 3 0 013 3V20H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11",
  clipboard: "M9 4h6v3H9zM9 5.500H6V21h12V5.500h-3M9 12h6M9 16h4",
  calendar: "M4 6h16v14H4zM4 10.500h16M8 3.500V8M16 3.500V8",
  history: "M4 5v5h5M4.6 10A8 8 0 1112 20a8 8 0 01-7.4-5M12 8v4.500l3 2",
  document: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  inbox: "M4 13l3-8h10l3 8v6H4zM4 13h5l1.5 2.500h3L15 13h5",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  money: "M3 6h18v12H3zM12 14.500a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM6 9.500v5M18 9.500v5",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 017 0v3",
  bell: "M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.500h4",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  logout: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.600L7 7M17 17l1.4 1.400M18.4 5.600L17 7M7 17l-1.4 1.4",
  moon: "M20 14.500A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.500z",
  left: "M14.5 6l-6 6 6 6",
  right: "M9.5 6l6 6-6 6",
  sort: "M8.5 10L12 6l3.5 4M8.5 14l3.5 4 3.5-4",
  up: "M7 14.500L12 9l5 5.5",
  down: "M7 9.500l5 5.5 5-5.5",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4.5 4.5",
  check: "M12 21a9 9 0 100-18 9 9 0 000 18zM8 12.500l2.8 2.800L16 9.5",
  alert: "M12 4l9.5 16h-19zM12 10v4.500M12 17v.5",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5.500M12 7.500V8",
  plus: "M12 5v14M5 12h14",
};

export default function Icon({ name, className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
