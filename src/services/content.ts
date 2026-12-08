import { getCollection, type CollectionEntry } from 'astro:content';
import { key, localId, referenceKey } from '../core/identity';

export type Prerequisite = { text: string; href?: string };

function required<T>(map: Map<string, T>, id: string, owner: string) {
    const entry = map.get(id);
    if (!entry) throw new Error(`${owner} references missing "${id}".`);
    return entry;
}

function index<T extends { id: string }>(entries: T[]) {
    return new Map(entries.map((entry) => [entry.id, entry]));
}

function groupBy<T>(items: T[], keys: (item: T) => string[]) {
    const groups = new Map<string, T[]>();
    for (const item of items)
        for (const id of keys(item)) {
            if (!groups.has(id)) groups.set(id, []);
            groups.get(id)!.push(item);
        }
    return groups;
}

export async function getRepository() {
    const [[config], configs, rawArticles, rawSeries, rawTopics, rawGroups, rawPages] =
        await Promise.all([
            getCollection('site'),
            getCollection('spaces'),
            getCollection('articles'),
            getCollection('series'),
            getCollection('topics'),
            getCollection('topicGroups'),
            getCollection('pages'),
        ]);
    if (!config) throw new Error('Missing content/site.yaml');
    const site = config.data;
    const spacesById = index(configs);
    const enabled = new Set(site.spaces);
    if (enabled.size !== site.spaces.length || !enabled.has(site.defaultSpace))
        throw new Error('Expected unique spaces including defaultSpace.');
    for (const space of configs)
        if (!enabled.has(space.id)) throw new Error(`Unlisted Space: ${space.id}`);

    function partition<T extends { id: string }>(entries: T[], kind: string) {
        return groupBy(
            entries.map((entry) => {
                const space = entry.id.split(':')[0];
                if (!enabled.has(space)) throw new Error(`Unknown Space for ${entry.id}`);
                return { ...entry, space, href: `/${space}/${kind}/${localId(entry)}/` };
            }),
            (entry) => [entry.space],
        );
    }
    const bySpace = {
        articles: partition(rawArticles, 'articles'),
        series: partition(rawSeries, 'series'),
        topics: partition(rawTopics, 'topics'),
        groups: partition(rawGroups, 'topic-groups'),
        pages: partition(rawPages, 'pages'),
    };
    const allArticles = index([...bySpace.articles.values()].flat());
    const visible = ({ data }: { data: { draft: boolean } }) => import.meta.env.DEV || !data.draft;
    const spaces = site.spaces.map((space) => {
        const { data } = required(spacesById, space, 'site.yaml');
        const home = `/${space}/`;
        const links = {
            home,
            articles: home + 'articles/',
            series: home + 'series/',
            topics: home + 'topics/',
        };
        const pages = (bySpace.pages.get(space) ?? []).filter(visible);
        const labels: Record<string, string> = {
            home: 'Home',
            articles: 'Articles',
            series: 'Series',
            topics: 'Topics',
            ...data.labels,
        };
        const navigation = data.navigation.map((item) => {
            const page = pages.find((p) => item === 'pages/' + localId(p));
            if (page) return { href: page.href, label: labels[item] ?? page.data.title };
            if (!Object.hasOwn(links, item))
                throw new Error(`Invalid navigation in ${space}: ${item}`);
            return { href: links[item as keyof typeof links], label: labels[item] };
        });
        const groups = bySpace.groups.get(space) ?? [];
        const groupsById = index(groups);
        const topics = (bySpace.topics.get(space) ?? [])
            .map((topic) => ({
                ...topic,
                group: topic.data.group
                    ? required(groupsById, key(space, topic.data.group), topic.id)
                    : undefined,
            }))
            .sort((a, b) => a.data.name.localeCompare(b.data.name, 'ja'));
        const topicsById = index(topics);

        function articleLink(ref: string, owner: string, draft: boolean): Prerequisite {
            const target = required(allArticles, referenceKey(space, ref), owner);
            if (target.id === owner) throw new Error(`${owner} cannot reference itself.`);
            if (!draft && target.data.draft)
                throw new Error(`${owner} references draft article "${target.id}".`);
            return { text: target.data.title, href: target.href };
        }
        function prerequisites(
            items: CollectionEntry<'articles'>['data']['prerequisites'],
            owner: string,
            draft: boolean,
        ) {
            return items.map((item) =>
                'text' in item ? { text: item.text } : articleLink(item.article, owner, draft),
            );
        }
        const resolved = (bySpace.articles.get(space) ?? []).map((article) => ({
            ...article,
            topics: [...new Set(article.data.topics)].map((id) =>
                required(topicsById, key(space, id), article.id),
            ),
            prerequisites: prerequisites(
                article.data.prerequisites,
                article.id,
                article.data.draft,
            ),
            related: [...new Set(article.data.related.map((ref) => referenceKey(space, ref)))].map(
                (ref) => articleLink(ref, article.id, article.data.draft),
            ),
        }));
        const articlesById = index(resolved);
        const articles = resolved
            .filter(visible)
            .sort(
                (a, b) =>
                    b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf() ||
                    a.id.localeCompare(b.id),
            );
        const series = (bySpace.series.get(space) ?? [])
            .map((entry) => {
                const ids = entry.data.articles;
                if (new Set(ids).size !== ids.length)
                    throw new Error(`Duplicate chapter in ${entry.id}`);
                const chapters = ids.map((id) => {
                    const article = required(articlesById, key(space, id), entry.id);
                    if (!entry.data.draft && article.data.draft)
                        throw new Error(`${entry.id} references draft article "${article.id}".`);
                    return article;
                });
                return {
                    ...entry,
                    chapters,
                    prerequisites: prerequisites(
                        entry.data.prerequisites,
                        'Series ' + entry.id,
                        entry.data.draft,
                    ),
                };
            })
            .filter(visible)
            .sort((a, b) => a.data.title.localeCompare(b.data.title, 'ja'));
        const featured = series.filter((s) => s.data.featured && !s.data.draft);
        if (featured.length > 1) throw new Error(`Multiple featured series in ${space}`);
        return {
            id: space,
            data,
            links,
            labels,
            navigation,
            pages,
            groups,
            topics,
            articles,
            series,
            featuredSeries: featured[0] ?? series.find((s) => s.data.featured) ?? series[0],
            seriesByArticle: groupBy(series, (s) => s.chapters.map((a) => a.id)),
            articlesByTopic: groupBy(articles, (a) => a.topics.map((t) => t.id)),
            topicsByGroup: groupBy(topics, (t) => (t.group ? [t.group.id] : [])),
        };
    });
    const menu = spaces.map((s) => ({ href: s.links.home, name: s.data.name, icon: s.data.icon }));
    return { site, menu, spaces };
}

type Repository = Awaited<ReturnType<typeof getRepository>>;
export type Layout = Pick<Repository, 'site' | 'menu'> & { space: Repository['spaces'][number] };
export type Series = Layout['space']['series'][number];
