# Security Notes – stock'O

## Applied in this package

### Email verification
- New accounts are created with `email_verified=false`.
- A verification link (48h expiry) is emailed on registration.
- Login is blocked until the email is verified.
- `POST /auth/verify-email` and `POST /auth/resend-verification` are available.
- Bootstrap admin (`/setup-admin`) and seed demo users are auto-verified.
- Configure `SMTP_*` and `FRONTEND_URL` in `.env` for real delivery.



1. **No secrets in the archive**  
   Real `.env` files are excluded. Always start from `.env.example`.

2. **JWT hygiene**  
   - Access tokens expire in 30 minutes.  
   - Refresh tokens last 7 days.  
   - Dedicated `POST /api/v1/auth/refresh` endpoint.  
   - Frontend automatically refreshes on 401.

3. **Password policy**  
   Minimum 8 characters, at least one uppercase, one lowercase, one digit, and one special character.

4. **Rate limiting** (in-memory)  
   - Login: 8 attempts / 5 minutes per IP  
   - Forgot password: 3 attempts / 10 minutes per IP  
   Replace with Redis for multi-worker production.

5. **HTTP security headers**  
   `X-Content-Type-Options: nosniff`  
   `X-Frame-Options: DENY`  
   `Referrer-Policy: strict-origin-when-cross-origin`  
   HSTS when `APP_ENV=production`

6. **CORS**  
   Explicit origins, methods, and headers only.

7. **Admin bootstrap**  
   `/auth/setup-admin` is disabled once any superadmin exists.

## Production checklist

- [ ] Generate a strong `SECRET_KEY` (≥ 32 random bytes)
- [ ] Set `APP_ENV=production`
- [ ] Use HTTPS termination
- [ ] Restrict `CORS_ORIGINS` to your real domains
- [ ] Configure real SMTP credentials
- [ ] Rotate any demo passwords
- [ ] Move rate limiting to Redis / SlowAPI
- [ ] Prefer Alembic migrations over `create_all`
- [ ] Consider httpOnly secure cookies instead of localStorage for tokens
- [ ] Enable database backups and monitoring
- [ ] Review and remove Swagger in production (already disabled when APP_ENV=production)

## Reporting issues

If you discover a vulnerability, please contact the project maintainers privately before public disclosure.
