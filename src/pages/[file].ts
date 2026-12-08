import { getSiteContent } from '../services/routes';
import { cloudflareRules } from '../services/routing';

export async function getStaticPaths() {
    const { redirects } = await getSiteContent();
    return [{ params: { file: '_redirects' }, props: { rules: cloudflareRules(redirects) } }];
}

export function GET({ props }: { props: { rules: string } }) {
    return new Response(props.rules);
}
