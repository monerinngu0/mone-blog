export const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function key(space: string, id: string) {
    if (!slug.test(space) || !slug.test(id)) throw new Error(`Invalid content ID: ${space}:${id}`);
    return `${space}:${id}`;
}

export function referenceKey(space: string, ref: string) {
    return ref.includes(':') ? ref : key(space, ref);
}

export function localId(entry: { id: string }) {
    return entry.id.split(':')[1];
}
