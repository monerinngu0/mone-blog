import { spaceUrl } from './urls.ts';
type Registry = { version: number; redirects: Record<string, string>; reserved?: string[] };

export function validateRoutes(
    paths: Iterable<string>,
    defaultSpace: string,
    registry: Registry,
    previewOnly: Iterable<string> = [],
) {
    const { version, redirects, reserved = [] } = registry;
    if (
        version !== 2 ||
        !redirects ||
        typeof redirects !== 'object' ||
        Array.isArray(redirects) ||
        !Array.isArray(reserved)
    )
        throw new Error('Expected URL registry v2 with redirects and optional reserved paths.');
    const occupied = new Set<string>();
    function claim(path: string) {
        if (typeof path !== 'string' || !/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$/.test(path))
            throw new Error(`Invalid URL: ${path}`);
        if (occupied.has(path)) throw new Error(`URL collision: ${path}`);
        occupied.add(path);
    }
    for (const path of paths) claim(path);
    const active = new Set(occupied);
    // Preview paths still occupy URLs but cannot be redirect destinations.
    for (const path of previewOnly) claim(path);
    for (const path of reserved) claim(path);
    const rules = [['/', spaceUrl(defaultSpace)], ...Object.entries(redirects)];
    for (const [from, to] of rules) {
        claim(from);
        if (!active.has(to))
            throw new Error(`Redirect must point directly to a public URL: ${from} → ${to}`);
    }
    return rules.map(([from, to]) => ({
        from,
        to,
        status: from === '/' ? (302 as const) : (301 as const),
    }));
}

export function cloudflareRules(rules: ReturnType<typeof validateRoutes>) {
    return rules
        .flatMap(({ from, to, status }) =>
            (from === '/' ? [from] : [from, from.slice(0, -1)]).map(
                (path) => `${path} ${to} ${status}\n`,
            ),
        )
        .join('');
}
