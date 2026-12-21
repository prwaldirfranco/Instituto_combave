export function BrandEmblem({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="36" height="36" stroke="currentColor" strokeWidth="1.5" />
      <path d="M20 9V31" stroke="#D1AE4E" strokeWidth="1.8" />
      <path d="M13 16H27" stroke="#D1AE4E" strokeWidth="1.8" />
      <path
        d="M9 28.5C12.5 26.8 16.5 26.8 20 28.5C23.5 26.8 27.5 26.8 31 28.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
