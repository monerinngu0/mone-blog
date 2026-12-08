# URL Management

## 正規URL

| 種類       | URL                           |
| ---------- | ----------------------------- |
| Space      | `/{space}/`                   |
| 記事       | `/{space}/articles/{id}/`     |
| Series     | `/{space}/series/{id}/`       |
| Topic      | `/{space}/topics/{id}/`       |
| TopicGroup | `/{space}/topic-groups/{id}/` |
| 固定ページ | `/{space}/pages/{id}/`        |

記事、Series、Topicの一覧は末尾の `{id}/` を省いたURLです。`main` もSpace名を含みます。記事の整理フォルダや所属Seriesを変えてもURLは変わりません。複数のSeriesから同じ正規URLにリンクします。

## Registry v2

公開URLはビルド時に自動で集めます。`content/url-registry.json` に書くのは転送規則と任意の予約だけです。

```json
{
    "version": 2,
    "redirects": {
        "/articles/introduction/": "/main/articles/introduction/"
    },
    "reserved": ["/main/articles/old-name/"]
}
```

- 記事を移転したら旧URLを `redirects` に追加し、既存の転送元も新URLに直接向けます。
- 使いたくないURLは `reserved` に置きます。予約はページを生成せず、HTTP 410も返しません。
- 削除したURLを再利用する場合は転送や予約を外します。Git履歴による永久予約はありません。過去の301がブラウザーに残る場合があります。
- URLは先頭と末尾に `/` を付けます。現行URL、転送元、予約の衝突や、公開先が存在しない転送、転送の連鎖や循環はビルドエラーです。

開発時も転送先は公開URLに限定します。プレビュー専用の下書きURLは転送先に指定できず、開発時は転送元や予約との衝突も検出します。

## 配信

`/` は `site.yaml` の `defaultSpace` に302で転送します。旧URLは301です。開発サーバーではAstroが転送します。ビルドではCloudflare Pages向けに `dist/_redirects` を出力し、静的配信用に転送先へのリンクとmeta refreshを含むHTMLも生成します。実際のHTTPステータスは配信環境に依存します。
