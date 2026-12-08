# Architecture

すべてのSpaceを1つのAstroプロジェクトで静的に生成します。Spaceごとの違いはコンテンツと設定で表現します。

## ビルドの流れ

1. `src/content.config.ts` が共通のコレクションを定義します。`src/loaders/articles.ts` は整理フォルダと移動時のキャッシュを扱います。
2. `src/core/identity.ts` がコレクション内のキーを `space:id` に統一します。
3. `src/services/content.ts` がAstroからデータを読み込みます。`src/services/repository.ts` の `buildRepository` は `includeDrafts` を受け取り、Spaceごとに所属を解決し、前提記事と関連記事だけは全記事の索引を引きます。下書きも検証してから表示対象を決め、記事からSeries、Topicから記事、TopicGroupからTopicへの逆引き表を作ります。
4. `src/services/urls.ts` にURLの生成規則を集約します。`src/services/manifest.ts` が公開ルートとプレビュー用ルートを分け、`src/services/routes.ts` が環境に応じて選びます。`src/services/routing.ts` はURLの衝突と転送先を検証します。
5. `src/pages/[...path].astro` が各ルートを `src/views/` の画面に割り当てます。`src/pages/[file].ts` は同じ転送規則からCloudflare用の `_redirects` を生成します。

## 表示

ホームには各Spaceの新着5件、公開Seriesがあればおすすめ1件、Topicと記事数を表示します。記事一覧ではSeriesに所属しない記事に絞り込めます。外部リンクはサイト共通の `content/linked.json` から読みます。

## Rendering

- **Markdown / MDX**: 記事と固定ページの本文
- **数式**: remark-math / rehype-katex / KaTeX
- **画像**: Markdown画像と専用画像コンポーネント、画像拡大表示
- **コードブロック**: コードコピー機能
- **インタラクティブ要素**: JSXGraph、YouTube、動画コンポーネント

具体的な記事の執筆方法は本ドキュメントでは扱いません。

## CI

`npm run check` で整形、Node.jsテスト、静的ビルドを確認します。テストでは一時ディレクトリに複数Spaceのコンテンツを用意し、実際にAstroをビルドして生成HTMLと転送規則を検証します。
