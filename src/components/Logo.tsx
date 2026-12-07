/**
 * The app's logo (D25): a seal with a star, for loyalty, and the
 * "LoyaltyEngine" wordmark, on a transparent background. It draws with the
 * theme's colors, so it suits the light and the dark palettes alike.
 */
export function Logo() {
  return (
    <svg
      role="img"
      aria-label="Loyalty Engine"
      viewBox="0 0 260 48"
      height="40"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="24" cy="24" r="21" fill="none" stroke="var(--color-accent)" strokeWidth="3" />
      <path
        d="M24 11.5l3.67 7.44 8.21 1.19-5.94 5.79 1.4 8.18L24 30.24l-7.34 3.86 1.4-8.18-5.94-5.79 8.21-1.19z"
        fill="var(--color-accent)"
      />
      <text
        x="56"
        y="32"
        fontFamily="var(--font-sans)"
        fontSize="24"
        fontWeight="700"
        letterSpacing="-0.5"
        fill="var(--color-text)"
      >
        Loyalty<tspan fill="var(--color-accent)">Engine</tspan>
      </text>
    </svg>
  )
}
