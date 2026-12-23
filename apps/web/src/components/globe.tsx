/** The globe with flight routes behind the middle of the board. */
export function Globe({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 400 400" fill="none" className={className}>
      <circle cx="200" cy="200" r="180" fill="var(--color-globe)" />
      <g stroke="var(--color-text)" strokeOpacity="0.14">
        <circle cx="200" cy="200" r="180" />
        <ellipse cx="200" cy="200" rx="125" ry="180" />
        <ellipse cx="200" cy="200" rx="62" ry="180" />
        <path d="M200 20v360M20 200h360M44 110q156 44 312 0M44 290q156-44 312 0M92 57q108 28 216 0M92 343q108-28 216 0" />
      </g>
      <g stroke="var(--color-accent)" strokeWidth="1.5" strokeDasharray="5 6" strokeOpacity="0.35">
        <path d="M95 150Q190 40 300 120M300 120Q350 200 275 285M95 150Q90 260 170 300M170 300Q230 330 275 285" />
      </g>
      <g fill="var(--color-accent)" fillOpacity="0.5">
        <circle cx="95" cy="150" r="4" />
        <circle cx="300" cy="120" r="4" />
        <circle cx="275" cy="285" r="4" />
        <circle cx="170" cy="300" r="4" />
      </g>
    </svg>
  );
}
