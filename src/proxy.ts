import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { getAllowedUserByEmail } from '@/lib/auth/allowlist';

const PUBLIC_PATHS = [
  '/login',
  '/forbidden',
  '/api/auth',
  '/_next',
  '/favicon.ico',
  '/robots.txt',
  '/sitemap.xml',
];

// ВАЖНО: В Next.js 16 функция должна называться именно `proxy`
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Пропускаем публичные пути и статические файлы
  if (PUBLIC_PATHS.some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.next();
  }

  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const email =
    typeof token?.email === 'string' ? token.email.trim().toLowerCase() : null;

  // 1. Если нет email (не авторизован)
  if (!email) {
    // ДЛЯ API возвращаем JSON 401 (чтобы фронтенд не падал от HTML-редиректа)
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // ДЛЯ СТРАНИЦ делаем редирект на логин
    const url = new URL('/login', req.url);
    url.searchParams.set('callbackUrl', `${req.nextUrl.pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  // 2. Если есть email, но его нет в allowlist
  const access = getAllowedUserByEmail(email);
  if (!access) {
    // ДЛЯ API возвращаем JSON 403
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    // ДЛЯ СТРАНИЦ делаем редирект на forbidden
    return NextResponse.redirect(new URL('/forbidden', req.url));
  }

  // 3. Всё ок, пропускаем запрос
  return NextResponse.next();
}

// Конфигурация матчера (какие пути перехватывать)
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/auth).*)'],
};