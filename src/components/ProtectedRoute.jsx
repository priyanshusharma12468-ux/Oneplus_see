// DB-bypass mode: all routes are open, no login required.
export function ProtectedRoute({ children }) {
  return children;
}
