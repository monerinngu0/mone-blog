import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
    cp,
    mkdir,
    mkdtemp,
    readFile,
    readdir,
    rename,
    rm,
    symlink,
    writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const project = fileURLToPath(new URL('../', import.meta.url));

test('build preserves article IDs, isolates spaces and validates references and folders', async () => {
    const fixture = await mkdtemp(join(tmpdir(), 'mone-article-folders-'));
    const at = (...parts) => join(fixture, ...parts);
    const article = (...parts) => at('content/spaces/main/articles', ...parts);
    const build = () =>
        execFileSync(
            process.execPath,
            [join(project, 'node_modules/astro/bin/astro.mjs'), 'build'],
            {
                cwd: fixture,
                encoding: 'utf8',
                stdio: 'pipe',
                env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
            },
        );
    const expectBuildFailure = (message) => {
        const result = spawnSync(
            process.execPath,
            [join(project, 'node_modules/astro/bin/astro.mjs'), 'build'],
            {
                cwd: fixture,
                encoding: 'utf8',
                env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
            },
        );
        assert.notEqual(result.status, 0, 'Invalid article folders must fail the build');
        assert.match(result.stdout + result.stderr, message);
    };
    const expectDuplicate = () => expectBuildFailure(/Duplicate article ID "vector-capacity"/);

    try {
        for (const [source, destination = source] of [
            ['src'],
            [
                'scripts/fixtures/content/articles/vector-introduction',
                'content/spaces/main/articles/vector-introduction',
            ],
            [
                'scripts/fixtures/content/articles/vector-capacity',
                'content/spaces/main/articles/vector-capacity',
            ],
            ['content/spaces/main/topics/cpp.yaml'],
            ['content/spaces/main/topics/web.yaml'],
            [
                'scripts/fixtures/content/series/vector.yaml',
                'content/spaces/main/series/vector.yaml',
            ],
            ['content/spaces/main/pages/about'],
            ['content/linked.json'],
            ['content/site.yaml'],
            ['content/spaces/main/space.yaml'],
            ['content/spaces/problems/space.yaml'],
            ['astro.config.mjs'],
            ['tsconfig.json'],
            ['package.json'],
        ]) {
            await mkdir(dirname(at(destination)), { recursive: true });
            await cp(join(project, source), at(destination), { recursive: true });
        }
        await symlink(join(project, 'node_modules'), at('node_modules'), 'dir');
        await writeFile(
            at('content/url-registry.json'),
            JSON.stringify({
                version: 2,
                redirects: { '/tutorials/vector/': '/main/series/vector/' },
            }),
        );
        const problems = at('content/spaces/problems');
        const put = async (path, body) => {
            const file = join(problems, path);
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, body);
        };
        await put(
            'topics/cpp.yaml',
            'name: Local CPP\ndescription: Local topic\ngroup: languages\n',
        );
        await put('topic-groups/languages.yaml', 'name: Languages\ndescription: Languages list\n');
        const problem = `---
title: Local problem
description: Example
publishedAt: 2026-10-01
topics: [cpp]
prerequisites:
  - article: main:vector-capacity
related: [main:vector-introduction]
---
Body
`;
        await put('articles/vector-introduction/index.mdx', problem);
        const collection =
            'title: Local series\ndescription: Example\narticles: [vector-introduction]\nfeatured: true\n';
        await put('series/vector.yaml', collection);
        await writeFile(
            at('content/spaces/main/series/second.yaml'),
            'title: Another series\ndescription: Second\narticles: [vector-capacity, vector-introduction]\n',
        );
        build();

        // Repeated grouping names are legal when each grouping folder is marked.
        const moved = article('_group/_vector-capacity/_group/vector-capacity');
        await mkdir(dirname(moved), { recursive: true });
        await rename(article('vector-capacity'), moved);
        // Malformed non-index MDX must never be parsed as an article.
        await writeFile(article('_group/notes.mdx'), '---\ninvalid: [\n---\n');
        // An article may itself contain another article folder.
        const child = join(moved, 'nested-article');
        await mkdir(join(child, 'img'), { recursive: true });
        await writeFile(
            join(child, 'index.mdx'),
            '---\ntitle: Nested\ndescription: Nested article\npublishedAt: 2026-10-06\n---\nNested body\n',
        );
        // Reuse the content cache to catch stale filePath values after a move.
        build();
        assert.deepEqual((await readdir(at('dist/main/articles'))).sort(), [
            'index.html',
            'nested-article',
            'vector-capacity',
            'vector-introduction',
        ]);
        const html = await readFile(at('dist/main/articles/vector-capacity/index.html'), 'utf8');
        assert.match(html, /class="katex"/);
        assert.match(html, /vector-size-capacity/);
        assert.match(html, /data-module=/);
        assert.match(html, /href="\/main\/articles\/vector-introduction\/"/);
        const series = await readFile(at('dist/main/series/vector/index.html'), 'utf8');
        assert.match(series, /href="\/main\/articles\/vector-capacity\/"/);

        const read = (path) => readFile(at('dist', path, 'index.html'), 'utf8');
        assert.match(html, /Another series/);
        assert.match(html, /所属シリーズの目次（2件）/);
        assert.doesNotMatch(html, /<details[^>]*\sopen(?:\s|=|>)/);
        assert.match(html, /rel="prev"/);
        assert.match(html, /rel="next"/);
        const local = await read('problems/articles/vector-introduction');
        assert.match(local, /Local problem/);
        assert.match(local, /Local series/);
        assert.match(local, /href="\/main\/articles\/vector-capacity\/"/);
        assert.match(local, /href="\/main\/articles\/vector-introduction\/"/);
        assert.match(local, /href="\/problems\/topics\/cpp\/"/);
        assert.doesNotMatch(local, /Another series/);
        assert.match(await read('problems/topic-groups/languages'), /Local CPP/);
        assert.doesNotMatch(await read('main/topics/cpp'), /Local problem/);
        assert.match(await read('tutorials/vector'), /href="\/main\/series\/vector\/"/);
        assert.match(
            await readFile(at('dist/_redirects'), 'utf8'),
            /\/tutorials\/vector\/ \/main\/series\/vector\/ 301/,
        );
        await put(
            'series/vector.yaml',
            collection.replace(
                '[vector-introduction]',
                '[vector-introduction, vector-introduction]',
            ),
        );
        expectBuildFailure(/Duplicate chapter/);
        await put(
            'series/vector.yaml',
            collection.replace('[vector-introduction]', '[vector-capacity]'),
        );
        expectBuildFailure(/missing "problems:vector-capacity"/);
        await put('series/vector.yaml', collection);
        await put(
            'articles/vector-introduction/index.mdx',
            problem.replace('main:vector-capacity', 'problems:vector-introduction'),
        );
        expectBuildFailure(/cannot reference itself/);
        await put('articles/vector-introduction/index.mdx', problem);

        // Same ID and byte-identical contents must fail, even with a warm cache.
        const duplicate = article('_other/vector-capacity');
        await mkdir(duplicate, { recursive: true });
        const body = await readFile(join(moved, 'index.mdx'), 'utf8');
        await writeFile(join(duplicate, 'index.mdx'), body);
        expectDuplicate();
        // Drafts also reserve their ID.
        await writeFile(join(duplicate, 'index.mdx'), body.replace('---\n', '---\ndraft: true\n'));
        expectDuplicate();
        await rm(duplicate, { recursive: true });

        // Grouping folders are visibly distinguished from article folders.
        const unmarkedGroup = article('group/example');
        await mkdir(unmarkedGroup, { recursive: true });
        await writeFile(
            join(unmarkedGroup, 'index.mdx'),
            '---\ntitle: Example\ndescription: Group check\npublishedAt: 2026-10-06\ndraft: true\n---\nBody\n',
        );
        expectBuildFailure(/Grouping folder "group" must start with an underscore/);
        await rm(article('group'), { recursive: true });

        const groupingArticle = article('_examples');
        await mkdir(groupingArticle);
        await writeFile(
            join(groupingArticle, 'index.mdx'),
            '---\ntitle: Example\ndescription: Group check\npublishedAt: 2026-10-06\ndraft: true\n---\nBody\n',
        );
        expectBuildFailure(/Grouping folder "_examples" cannot contain index\.mdx/);
        await rm(groupingArticle, { recursive: true });

        const invalidArticle = article('Invalid_ID');
        await mkdir(invalidArticle);
        await writeFile(
            join(invalidArticle, 'index.mdx'),
            '---\ntitle: Invalid\ndescription: ID check\npublishedAt: 2026-10-06\ndraft: true\n---\nBody\n',
        );
        expectBuildFailure(/Invalid article folder/);
        await rm(invalidArticle, { recursive: true });

        // Home limits public articles to five; the archive keeps every article.
        for (let i = 1; i <= 6; i++) {
            const folder = article(`latest-${i}`);
            await mkdir(folder);
            await writeFile(
                join(folder, 'index.mdx'),
                `---\ntitle: Latest ${i}\ndescription: Fixture\npublishedAt: 2027-01-0${i}\n---\nBody\n`,
            );
        }
        await mkdir(article('hidden-draft'));
        await writeFile(
            article('hidden-draft/index.mdx'),
            '---\ntitle: Hidden\ndescription: Draft\npublishedAt: 2028-01-01\ndraft: true\n---\nDraft\n',
        );
        await put(
            'articles/vector-introduction/index.mdx',
            problem.replace('main:vector-introduction', 'main:hidden-draft'),
        );
        expectBuildFailure(/references draft article/);
        await put('articles/vector-introduction/index.mdx', problem);
        build();
        const home = await readFile(at('dist/main/index.html'), 'utf8');
        const archive = await readFile(at('dist/main/articles/index.html'), 'utf8');
        assert.equal((home.match(/class="[^"]*article-card[^"]*"/g) ?? []).length, 5);
        assert.equal((archive.match(/class="[^"]*article-card[^"]*"/g) ?? []).length, 9);
        assert.match(archive, /id="standalone-only" type="checkbox"/);
        assert.equal((archive.match(/data-in-series="true"/g) ?? []).length, 2);
        const latestIds = [...home.matchAll(/href="\/main\/articles\/(latest-\d)\/"/g)].map(
            (match) => match[1],
        );
        assert.deepEqual(latestIds, ['latest-6', 'latest-5', 'latest-4', 'latest-3', 'latest-2']);
        assert.doesNotMatch(archive, /href="\/main\/articles\/(?:hidden-draft|about)\/"/);
        const about = await readFile(at('dist/main/pages/about/index.html'), 'utf8');
        assert.match(about, /このブログについて/);
        assert.match(about, /<prose-content/);
        assert.match(home, /popovertarget="linked-menu-panel"/);
        assert.match(home, /href="https:\/\/github.com\/monerinngu0\/mone-blog"/);
        assert.doesNotMatch(home, /href="\/linked\/"/);
        assert.equal((await readdir(at('dist'))).includes('linked'), false);
    } finally {
        await rm(fixture, { recursive: true, force: true });
    }
});
