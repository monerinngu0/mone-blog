import assert from 'node:assert/strict';
import test from 'node:test';
import { validateRoutes, cloudflareRules } from '../src/services/routing.ts';

const paths = ['/main/', '/main/articles/a/', '/problems/'];
const validate = (redirects, reserved) =>
    validateRoutes(paths, 'problems', { version: 2, redirects, reserved });

test('default entry follows configuration and redirects support both slash forms', () => {
    assert.equal(
        cloudflareRules(validate({ '/old/': '/main/articles/a/' })),
        '/ /problems/ 302\n/old/ /main/articles/a/ 301\n/old /main/articles/a/ 301\n',
    );
});

test('active, reserved and redirect paths cannot overlap', () => {
    for (const path of ['/main/', '/']) {
        assert.throws(() => validate({ [path]: '/problems/' }), /collision/);
        assert.throws(() => validate({}, [path]), /collision/);
    }
    assert.throws(() => validate({ '/old/': '/main/' }, ['/old/']), /collision/);
    assert.throws(() => validate({}, ['/old/', '/old/']), /collision/);
});

test('only direct redirects to active paths are allowed', () => {
    for (const target of ['/missing/', '/old/', 'https://example.com', '/']) {
        assert.throws(() => validate({ '/old/': target }), /public URL/);
    }
    assert.throws(() => validate({ '/a/': '/b/', '/b/': '/main/' }), /public URL/);
    for (const path of ['/a', '/../', '//host/', '/abc?x/'])
        assert.throws(() => validate({ [path]: '/main/' }), /Invalid URL/);
});
