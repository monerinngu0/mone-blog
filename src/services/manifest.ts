import type { buildRepository } from './repository.ts';
export function buildManifest({ site, menu, spaces }: ReturnType<typeof buildRepository>) {
    const previewRoutes = spaces.flatMap((space) => {
        const layout = { site, menu, space };
        return [
            { href: space.links.home, view: 'home', layout } as const,
            { href: space.links.articles, view: 'articles', layout } as const,
            { href: space.links.series, view: 'series', layout } as const,
            { href: space.links.topics, view: 'topics', layout } as const,
            ...space.articles.map(
                (article) => ({ href: article.href, view: 'article', article, layout }) as const,
            ),
            ...space.series.map(
                (series) => ({ href: series.href, view: 'seriesDetail', series, layout }) as const,
            ),
            ...space.pages.map(
                (page) => ({ href: page.href, view: 'page', page, layout }) as const,
            ),
            ...space.topics.map(
                (topic) => ({ href: topic.href, view: 'topic', topic, layout }) as const,
            ),
            ...space.groups.map(
                (group) => ({ href: group.href, view: 'group', group, layout }) as const,
            ),
        ];
    });

    const previewOnly: string[] = [];
    function isDraft(route: (typeof previewRoutes)[number]) {
        switch (route.view) {
            case 'article':
                return route.article.data.draft;
            case 'seriesDetail':
                return route.series.data.draft;
            case 'page':
                return route.page.data.draft;
            default:
                return false;
        }
    }
    const publicRoutes: typeof previewRoutes = [];
    for (const route of previewRoutes) {
        if (isDraft(route)) previewOnly.push(route.href);
        else publicRoutes.push(route);
    }
    return { publicRoutes, previewRoutes, previewOnly };
}
