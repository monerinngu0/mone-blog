import type { CollectionEntry } from 'astro:content';
import { key, localId, referenceKey } from '../core/identity.ts';
import { spaceUrl, collectionUrl, contentUrl, type ContentKind } from './urls.ts';

type Kind = 'articles' | 'series' | 'topics' | 'topicGroups' | 'pages';
type Located<K extends Kind> = CollectionEntry<K> & { space: string; href: string };
export type RawContent = {
    site: CollectionEntry<'site'>['data'];
    spaces: CollectionEntry<'spaces'>[];
} & { [K in Kind]: CollectionEntry<K>[] };
type Options = { includeDrafts: boolean };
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

function validateSite({ site, spaces: configs }: RawContent) {
    const spacesById = index(configs);
    const enabled = new Set(site.spaces);
    if (enabled.size !== site.spaces.length || !enabled.has(site.defaultSpace))
        throw new Error('Expected unique spaces including defaultSpace.');
    for (const space of configs)
        if (!enabled.has(space.id)) throw new Error(`Unlisted Space: ${space.id}`);

    for (const space of enabled) required(spacesById, space, 'site.yaml');
    return { spacesById, enabled };
}

function partitionContent(raw: RawContent, enabled: Set<string>) {
    function partition<T extends { id: string }>(entries: T[], kind: ContentKind) {
        return groupBy(
            entries.map((entry) => {
                const space = entry.id.split(':')[0];
                if (!enabled.has(space)) throw new Error(`Unknown Space for ${entry.id}`);
                return { ...entry, space, href: contentUrl(space, kind, localId(entry)) };
            }),
            (entry) => [entry.space],
        );
    }
    return {
        articles: partition(raw.articles, 'articles'),
        series: partition(raw.series, 'series'),
        topics: partition(raw.topics, 'topics'),
        groups: partition(raw.topicGroups, 'topic-groups'),
        pages: partition(raw.pages, 'pages'),
    };
}

function buildNavigation(
    { id: space, data }: CollectionEntry<'spaces'>,
    allPages: Located<'pages'>[],
    visible: (page: Located<'pages'>) => boolean,
) {
    const links = {
        home: spaceUrl(space),
        articles: collectionUrl(space, 'articles'),
        series: collectionUrl(space, 'series'),
        topics: collectionUrl(space, 'topics'),
    };
    const byItem = new Map(allPages.map((page) => ['pages/' + localId(page), page]));
    const labels: Record<string, string> = {
        home: 'Home',
        articles: 'Articles',
        series: 'Series',
        topics: 'Topics',
        ...data.labels,
    };

    const navigation = data.navigation.flatMap((item) => {
        const page = byItem.get(item);
        if (page)
            return visible(page)
                ? [{ href: page.href, label: labels[item] ?? page.data.title }]
                : [];
        if (!Object.hasOwn(links, item)) throw new Error(`Invalid navigation in ${space}: ${item}`);
        return [{ href: links[item as keyof typeof links], label: labels[item] }];
    });
    return { links, labels, navigation, pages: allPages.filter(visible) };
}

function resolveTopics(
    space: string,
    entries: Located<'topics'>[],
    groups: Located<'topicGroups'>[],
) {
    const groupsById = index(groups);
    return entries
        .map((topic) => ({
            ...topic,
            group: topic.data.group
                ? required(groupsById, key(space, topic.data.group), topic.id)
                : undefined,
        }))
        .sort((a, b) => a.data.name.localeCompare(b.data.name, 'ja'));
}

function articleReferences(space: string, allArticles: Map<string, Located<'articles'>>) {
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

    return { articleLink, prerequisites };
}

function resolveArticles(
    space: string,
    entries: Located<'articles'>[],
    topics: ReturnType<typeof resolveTopics>,
    { articleLink, prerequisites }: ReturnType<typeof articleReferences>,
) {
    const topicsById = index(topics);
    return entries.map((article) => ({
        ...article,
        topics: [...new Set(article.data.topics)].map((id) =>
            required(topicsById, key(space, id), article.id),
        ),
        prerequisites: prerequisites(article.data.prerequisites, article.id, article.data.draft),
        related: [...new Set(article.data.related.map((ref) => referenceKey(space, ref)))].map(
            (ref) => articleLink(ref, article.id, article.data.draft),
        ),
    }));
}

function resolveSeries(
    space: string,
    entries: Located<'series'>[],
    resolved: ReturnType<typeof resolveArticles>,
    { prerequisites }: ReturnType<typeof articleReferences>,
) {
    const articlesById = index(resolved);
    return entries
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
        .sort((a, b) => a.data.title.localeCompare(b.data.title, 'ja'));
}

function selectFeatured(space: string, series: ReturnType<typeof resolveSeries>) {
    const featured = series.filter((s) => s.data.featured && !s.data.draft);
    if (featured.length > 1) throw new Error(`Multiple featured series in ${space}`);

    return featured[0] ?? series.find((s) => s.data.featured) ?? series[0];
}

function buildIndexes(
    articles: ReturnType<typeof resolveArticles>,
    series: ReturnType<typeof resolveSeries>,
    topics: ReturnType<typeof resolveTopics>,
) {
    return {
        seriesByArticle: groupBy(series, (s) => s.chapters.map((a) => a.id)),
        articlesByTopic: groupBy(articles, (a) => a.topics.map((t) => t.id)),
        topicsByGroup: groupBy(topics, (t) => (t.group ? [t.group.id] : [])),
    };
}

export function buildRepository(raw: RawContent, { includeDrafts }: Options) {
    const { site } = raw;
    const { spacesById, enabled } = validateSite(raw);
    const bySpace = partitionContent(raw, enabled);
    const allArticles = index([...bySpace.articles.values()].flat());
    const visible = ({ data }: { data: { draft: boolean } }) => includeDrafts || !data.draft;
    const spaces = site.spaces.map((space) => {
        const config = spacesById.get(space)!;
        const groups = bySpace.groups.get(space) ?? [];
        const topics = resolveTopics(space, bySpace.topics.get(space) ?? [], groups);
        const refs = articleReferences(space, allArticles);
        const resolved = resolveArticles(space, bySpace.articles.get(space) ?? [], topics, refs);
        const articles = resolved
            .filter(visible)
            .sort(
                (a, b) =>
                    b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf() ||
                    a.id.localeCompare(b.id),
            );

        const series = resolveSeries(space, bySpace.series.get(space) ?? [], resolved, refs).filter(
            visible,
        );
        return {
            id: space,
            data: config.data,
            groups,
            topics,
            articles,
            series,
            ...buildNavigation(config, bySpace.pages.get(space) ?? [], visible),
            featuredSeries: selectFeatured(space, series),
            ...buildIndexes(articles, series, topics),
        };
    });
    const menu = spaces.map((s) => ({ href: s.links.home, name: s.data.name, icon: s.data.icon }));
    return { site, menu, spaces };
}
