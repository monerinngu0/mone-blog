import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { key, slug } from './core/identity';
import { articleFolders } from './loaders/articles';

const base = './content/spaces';
const text = z.string().trim().min(1);
const id = text.regex(slug);
const ref = text.refine((value) => {
    const parts = value.split(':');
    return parts.length <= 2 && parts.every((part) => slug.test(part));
}, 'Expected article or space:article');
const prerequisites = z
    .array(
        z.union([
            text.transform((text) => ({ text })),
            z.strictObject({ text }),
            z.strictObject({ article: ref }),
        ]),
    )
    .default([]);
const draft = z.boolean().default(false);
const named = { name: text, description: text };
const titled = { title: text, description: text };
const site = defineCollection({
    loader: glob({ base: './content', pattern: 'site.yaml' }),
    schema: z.strictObject({ ...named, defaultSpace: id, spaces: z.array(id).min(1) }),
});
const spaces = defineCollection({
    loader: glob({
        base,
        pattern: '*/space.yaml',
        generateId: ({ entry }) => id.parse(entry.split('/')[0]),
    }),
    schema: z.strictObject({
        ...named,
        icon: text.optional(),
        labels: z.record(text, text).default({}),
        navigation: z.array(text).default(['home', 'articles', 'series', 'topics']),
    }),
});
function metadata(folder: string) {
    return glob({
        base,
        pattern: `*/${folder}/*.yaml`,
        generateId: ({ entry }) => {
            const [space, , file] = entry.split('/');
            return key(space, file.slice(0, -5));
        },
    });
}
const articles = defineCollection({
    loader: articleFolders(),
    schema: z.object({
        ...titled,
        publishedAt: z.coerce.date(),
        updatedAt: z.coerce.date().optional(),
        topics: z.array(id).default([]),
        prerequisites,
        related: z.array(ref).default([]),
        draft,
    }),
});
const series = defineCollection({
    loader: metadata('series'),
    schema: z.strictObject({
        ...titled,
        articles: z.array(id).min(1),
        prerequisites,
        featured: z.boolean().default(false),
        draft,
    }),
});
const topics = defineCollection({
    loader: metadata('topics'),
    schema: z.strictObject({ ...named, group: id.optional() }),
});
const topicGroups = defineCollection({
    loader: metadata('topic-groups'),
    schema: z.strictObject(named),
});
const pages = defineCollection({
    loader: glob({
        base,
        pattern: '*/pages/*/index.mdx',
        generateId: ({ entry }) => {
            const [space, , page] = entry.split('/');
            return key(space, page);
        },
    }),
    schema: z.object({ ...titled, draft }),
});
export const collections = { site, spaces, articles, series, topics, topicGroups, pages };
