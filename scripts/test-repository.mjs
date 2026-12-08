import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRepository } from '../src/services/repository.ts';
import { buildManifest } from '../src/services/manifest.ts';
import { validateRoutes } from '../src/services/routing.ts';
import { spaceUrl, collectionUrl, contentUrl } from '../src/services/urls.ts';

function fixture() {
    return {
        site: { spaces: ['lab'], defaultSpace: 'lab' },
        spaces: [
            {
                id: 'lab',
                data: {
                    navigation: ['home', 'pages/notes', 'articles'],
                    labels: { 'pages/notes': 'Notes' },
                },
            },
        ],
        topics: [],
        topicGroups: [],
        pages: [{ id: 'lab:notes', data: { title: 'Draft page', draft: true } }],
        articles: [
            {
                id: 'lab:intro',
                data: {
                    title: 'Draft article',
                    draft: true,
                    topics: [],
                    prerequisites: [],
                    related: [],
                },
            },
        ],
        series: [
            {
                id: 'lab:guide',
                data: {
                    title: 'Draft series',
                    draft: true,
                    articles: ['intro'],
                    prerequisites: [],
                },
            },
        ],
    };
}

test('navigation distinguishes unpublished pages from unresolvable items', () => {
    const raw = fixture();
    const space = (includeDrafts) => buildRepository(raw, { includeDrafts }).spaces[0];
    assert.deepEqual(
        space(false).navigation.map((item) => item.href),
        ['/lab/', '/lab/articles/'],
    );
    assert.equal(space(false).pages.length, 0);
    assert.deepEqual(space(true).navigation[1], { href: '/lab/pages/notes/', label: 'Notes' });
    raw.pages[0].data.draft = false;
    assert.deepEqual(space(false).navigation, space(true).navigation);
    raw.pages = [];
    for (const preview of [true, false])
        assert.throws(() => space(preview), /Invalid navigation in lab: pages\/notes/);
});

test('drafts are previewable but never valid redirect destinations', () => {
    const raw = fixture();
    const build = (includeDrafts) => buildManifest(buildRepository(raw, { includeDrafts }));
    const prod = build(false);
    const dev = build(true);
    const urls = (routes) => routes.map((r) => r.href);
    assert.deepEqual(urls(dev.publicRoutes), urls(prod.publicRoutes));
    assert.deepEqual(urls(prod.previewRoutes), urls(prod.publicRoutes));
    assert.deepEqual(dev.previewOnly.sort(), [
        '/lab/articles/intro/',
        '/lab/pages/notes/',
        '/lab/series/guide/',
    ]);
    for (const path of dev.previewOnly) {
        assert.ok(urls(dev.previewRoutes).includes(path));
        for (const manifest of [prod, dev]) {
            assert.throws(
                () =>
                    validateRoutes(
                        urls(manifest.publicRoutes),
                        'lab',
                        { version: 2, redirects: { '/old/': path } },
                        manifest.previewOnly,
                    ),
                /public URL/,
            );
        }
        assert.throws(
            () =>
                validateRoutes(
                    urls(dev.publicRoutes),
                    'lab',
                    { version: 2, redirects: { [path]: '/lab/' } },
                    dev.previewOnly,
                ),
            /collision/,
        );
    }
});

test('all content kinds use the same space prefix and trailing slash', () => {
    assert.equal(spaceUrl('main'), '/main/');
    assert.equal(collectionUrl('problems', 'series'), '/problems/series/');
    for (const kind of ['articles', 'series', 'topics', 'topic-groups', 'pages'])
        assert.equal(contentUrl('lab', kind, 'item'), `/lab/${kind}/item/`);
});
