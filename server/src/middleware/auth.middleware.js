// DB-bypass mode: auth is skipped — attach a synthetic guest user so controllers
// that read req.user.id still work without hitting Supabase Auth.
export async function authMiddleware(req, _res, next) {
  req.user = req.user || { id: 'guest', email: 'guest@local' };
  req.accessToken = null;
  next();
}
