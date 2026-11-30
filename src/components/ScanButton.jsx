import { motion, useReducedMotion } from 'framer-motion';
import { Loader2, ScanLine } from 'lucide-react';

export function ScanButton({
  children = 'Analyze Image',
  loading = false,
  disabled = false,
  onClick,
  variant = 'primary',
  icon: Icon = ScanLine,
  type = 'button',
  style = {},
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`btn btn-${variant}`}
      style={style}
      whileTap={prefersReducedMotion || disabled || loading ? undefined : { scale: 0.97 }}
      whileHover={prefersReducedMotion || disabled || loading ? undefined : { y: -1 }}
      transition={{ duration: 0.14 }}
    >
      {loading ? <Loader2 size={17} className="spin-icon" /> : <Icon size={17} />}
      <span>{children}</span>
    </motion.button>
  );
}
