import registry from '../../content/url-registry.json';
import { getRepository } from './content';
import { buildManifest } from './manifest';
import { validateRoutes } from './routing';

export async function getSiteContent() {
    const repository = await getRepository();
    const { publicRoutes, previewRoutes, previewOnly } = buildManifest(repository);
    const redirects = validateRoutes(
        publicRoutes.map((r) => r.href),
        repository.site.defaultSpace,
        registry,
        previewOnly,
    );
    return { routes: import.meta.env.DEV ? previewRoutes : publicRoutes, redirects };
}
