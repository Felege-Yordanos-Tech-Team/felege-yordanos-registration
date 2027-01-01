import { NextResponse } from 'next/server';

export default function proxy(request: Request) {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/admin') && !request.headers.get('cookie')?.match(/(?:^|;\s*)gubae_session=/)) {
    const loginUrl = new URL('/auth/sign-in', request.url);
    loginUrl.searchParams.set('next', `${url.pathname}${url.search}`);
    return NextResponse.redirect(loginUrl);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
