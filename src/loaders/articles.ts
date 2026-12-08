import { key, slug } from '../core/identity';
import { existsSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glob, type Loader } from 'astro/loaders';

/** Folder names are stable article IDs, regardless of their grouping folders. */
export function articleFolders(): Loader {
    return {
        name: 'article-folders',
        async load(context) {
            const projectRoot = fileURLToPath(context.config.root);
            const pruneMissingArticles = () => {
                for (const [id, article] of context.store.entries()) {
                    if (article.filePath && !existsSync(resolve(projectRoot, article.filePath))) {
                        context.store.delete(id);
                    }
                }
            };

            // Git can remove a whole article directory while the dev server is running.
            // Clear its cached entry even when the watcher misses the index.mdx unlink event.
            pruneMissingArticles();
            context.watcher?.on('unlinkDir', pruneMissingArticles);

            // Reset on each sync, while retaining the map for glob's dev watcher.
            const pathsById = new Map<string, string>();
            const loader = glob({
                base: './content/spaces',
                pattern: '*/articles/**/index.mdx',
                generateId({ entry, base }) {
                    const [space, , ...parts] = entry.split('/');
                    const articleDirectory = dirname(parts.join('/'));
                    const id = basename(articleDirectory);
                    if (id.startsWith('_')) {
                        throw new Error(
                            `Grouping folder "${articleDirectory}" cannot contain index.mdx. Remove it or rename the article folder without a leading underscore.`,
                        );
                    }
                    if (!slug.test(id)) {
                        throw new Error(
                            `Invalid article folder "${entry}". Use a folder name with lowercase letters, digits and hyphens.`,
                        );
                    }

                    const articlesRoot = resolve(fileURLToPath(base), space, 'articles');
                    const directoryParts = articleDirectory.split(/[\\/]/);
                    for (let depth = 1; depth < directoryParts.length; depth++) {
                        const groupingParts = directoryParts.slice(0, depth);
                        const groupingName = groupingParts.at(-1)!;
                        const groupingPath = groupingParts.join('/');
                        const groupingIsArticle = existsSync(
                            resolve(articlesRoot, ...groupingParts, 'index.mdx'),
                        );
                        if (!groupingIsArticle && !groupingName.startsWith('_')) {
                            throw new Error(
                                `Grouping folder "${groupingPath}" must start with an underscore, for example "_${groupingName}".`,
                            );
                        }
                    }

                    const filePath = resolve(fileURLToPath(base), entry);
                    const scoped = key(space, id);
                    const previousPath = pathsById.get(scoped);
                    // Check before glob's digest cache: identical files must also fail.
                    if (previousPath && previousPath !== filePath && existsSync(previousPath)) {
                        throw new Error(
                            `Duplicate article ID "${id}": ${previousPath} and ${filePath}. Article folder names must be unique, including drafts.`,
                        );
                    }
                    pathsById.set(scoped, filePath);

                    // A move can preserve both ID and contents. Invalidate the old path so
                    // Astro renders the new file and resolves its colocated assets there.
                    const stored = context.store.get(scoped);
                    const projectPath = relative(projectRoot, filePath).split('\\').join('/');
                    if (stored?.filePath && stored.filePath !== projectPath) {
                        context.store.delete(scoped);
                    }
                    return scoped;
                },
            });
            await loader.load(context);
        },
    };
}
