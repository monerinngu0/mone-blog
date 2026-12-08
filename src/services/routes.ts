import registry from '../../content/url-registry.json';
import { getRepository } from './content';
import { validateRoutes } from './routing';

export async function getSiteContent() {
    const { site, menu, spaces } = await getRepository();
    const routes = spaces.flatMap((space) => {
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
    const redirects = validateRoutes(
        routes.map((r) => r.href),
        site.defaultSpace,
        registry,
    );
    return { routes, redirects };
}
