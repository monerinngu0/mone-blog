# モネのブログ / mone-blog

C++や情報科学を中心に、技術の仕組みや理論を深く理解するための個人技術ブログです。

Astro + MDXによる静的サイトとして開発しています。

## 技術構成

| 用途                   | 技術                            |
| ---------------------- | ------------------------------- |
| サイト生成             | Astro                           |
| 記事本文               | MDX                             |
| 数式                   | KaTeX                           |
| インタラクティブグラフ | JSXGraph                        |
| コンテンツ定義・検証   | Astro Content Collections / Zod |
| コード整形             | Prettier                        |
| テスト                 | Node.js Test Runner             |
| CI                     | GitHub Actions                  |

## Setup

Node.jsのバージョンは `.nvmrc` を参照してください。

```bash
git clone https://github.com/monerinngu0/mone-blog.git
cd mone-blog
npm ci
npm run dev
```

開発サーバーのURLはターミナルに表示されます。

## Commands

| コマンド               | 用途                          |
| ---------------------- | ----------------------------- |
| `npm run dev`          | 開発サーバー起動              |
| `npm run build`        | 静的サイトをビルド（`dist/`） |
| `npm run preview`      | ビルド結果をプレビュー        |
| `npm test`             | 記事構造とURL管理のテスト     |
| `npm run format`       | コード整形                    |
| `npm run format:check` | 整形チェック                  |
| `npm run check`        | 整形チェック・テスト・ビルド  |

## Content

`content/site.yaml` で既定のSpaceと表示順を設定します。通常の記事は `/main/`、競プロの問題解説は `/problems/` から読めます。

記事を追加するときは `content/spaces/<space>/articles/<id>/index.mdx` を作成します。公開URLは自動で決まります。例えば `problems/articles/abc304-e/index.mdx` は `/problems/articles/abc304-e/` になります。

- 記事を順番に並べる場合は同じSpaceの `series/*.yaml` に記事IDを書きます。
- テーマで分類する場合は `topics/*.yaml` を定義し、記事の `topics` に指定します。
- 他のSpaceにある記事は前提知識や関連記事として `main:introduction` のように参照できます。

## Development

システムの構造は [Architecture](docs/architecture.md) を参照してください。

`main` へのpushとPull RequestでGitHub ActionsのCIを実行します。CIは整形チェック、テスト、URLの衝突や参照先の検証を含むAstroビルドを実施します。

変更後はローカルで次を実行してください。

```bash
npm run check
```

## Documentation

- [Architecture](docs/architecture.md) — サイト構成と処理の流れ
- [Content Model](docs/content-model.md) — コンテンツの種類・ID・参照・公開仕様
- [URL Management](docs/url-management.md) — 公開URLと転送・予約の管理

## Status

公開準備中です。基本機能とコンテンツ管理機構を実装しています。公開先としてCloudflare Pagesを想定しています。
