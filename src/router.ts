// Hash-based addresses (#/examples), so the static site works from any folder without rewrite rules.

export type Route = 'editor' | 'examples' | 'library' | 'settings';

export const ROUTES: Route[] = ['editor', 'examples', 'library', 'settings'];

export function routeFromHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0] ?? '';
  return (ROUTES as string[]).includes(name) ? (name as Route) : 'editor';
}

export function hrefOf(route: Route): string {
  return route === 'editor' ? '#/' : `#/${route}`;
}
