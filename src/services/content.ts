import { getCollection } from 'astro:content';
import { buildRepository, type RawContent } from './repository';

export type { Prerequisite } from './repository';

async function loadContent(): Promise<RawContent> {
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

    return {
        site: config.data,
        spaces: configs,
        articles: rawArticles,
        series: rawSeries,
        topics: rawTopics,
        topicGroups: rawGroups,
        pages: rawPages,
    };
}

export async function getRepository() {
    return buildRepository(await loadContent(), { includeDrafts: import.meta.env.DEV });
}

type Repository = Awaited<ReturnType<typeof getRepository>>;
export type Layout = Pick<Repository, 'site' | 'menu'> & { space: Repository['spaces'][number] };
export type Series = Layout['space']['series'][number];
