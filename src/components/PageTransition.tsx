import type { ReactNode } from "react";
import { motion } from "framer-motion";

export const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Directional Apple-style route page transition wrapper.
 * Uses compositor-only properties (transform + opacity) for 60fps settling.
 */
export function PageTransition({
  routeKey,
  direction = 1,
  children,
}: {
  routeKey: string;
  direction?: number;
  children: ReactNode;
}) {
  const offsetX = direction >= 0 ? 18 : -18;

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, x: offsetX, y: 6 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, x: -offsetX * 0.65, y: -4 }}
      transition={{
        duration: 0.26,
        ease: APPLE_EASE,
      }}
      className="will-change-transform"
    >
      {children}
    </motion.div>
  );
}

/**
 * Subtle staggered block reveal for dedicated page sections.
 */
export function MotionSection({
  delay = 0,
  className = "",
  children,
}: {
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        delay,
        ease: APPLE_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
