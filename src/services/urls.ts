export type ContentKind = 'articles' | 'series' | 'topics' | 'topic-groups' | 'pages';

export function spaceUrl(space: string) {
    return `/${space}/`;
}

export function collectionUrl(space: string, kind: ContentKind) {
    return `${spaceUrl(space)}${kind}/`;
}

export function contentUrl(space: string, kind: ContentKind, id: string) {
    return `${collectionUrl(space, kind)}${id}/`;
}
