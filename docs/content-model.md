# Content Model

## Site と Space

`content/site.yaml` の `spaces` は表示順を兼ねます。`defaultSpace` はこの中から選びます。各Spaceに `content/spaces/<space>/space.yaml` を置きます。

```yaml
name: 競プロ問題解説
description: コンテストや解法から探せます。
labels:
    articles: 問題解説
navigation: [home, articles, series, topics]
```

`icon` は任意の文字列です。`navigation` には同じSpaceの固定ページも `pages/about` のように指定できます。`labels` で各項目の表示名を変更できます。

IDは「Space、種類、ローカルID」の組で識別します。異なるSpaceで同じ記事IDを使えます。所属を決める項目はローカルIDのみ受け付けます。

## Article

Articleは独立した記事です。

```text
content/spaces/main/articles/
├── introduction/
│   ├── index.mdx
│   └── img/
└── _cpp/
    └── vector-capacity/
        ├── index.mdx
        └── img/
```

`index.mdx` のあるフォルダをArticleとして認識します。記事IDはその直上のフォルダ名です。

例えば `content/spaces/main/articles/_cpp/vector-capacity/index.mdx` の記事IDは `vector-capacity`、URLは `/main/articles/vector-capacity/` です。

### ID Rules

Spaceや各コンテンツのIDは次の形式です。

```regex
^[a-z0-9]+(?:-[a-z0-9]+)*$
```

- 下書きを含め、Article IDはSpace内で一意でなければなりません。
- 整理用フォルダの階層はID・URLに影響しません。
- 記事フォルダ以外の整理用フォルダは `_` で始める必要があります。
- 整理用フォルダに `index.mdx` は置けません。
- Articleの中に別のArticleフォルダを置くこともできます。
- 記事フォルダ名を保って移動すれば、URLと参照IDは変わりません。

### Metadata

| Field           | Type           | Required | Default |
| --------------- | -------------- | -------- | ------- |
| `title`         | string         | Yes      | —       |
| `description`   | string         | Yes      | —       |
| `publishedAt`   | date           | Yes      | —       |
| `updatedAt`     | date           | No       | —       |
| `topics`        | Topic ID[]     | No       | `[]`    |
| `prerequisites` | Prerequisite[] | No       | `[]`    |
| `related`       | Article参照[]  | No       | `[]`    |
| `draft`         | boolean        | No       | `false` |

### 参照

次は `problems` の記事から、同じSpaceの `abc304-e` と別のSpaceの `main:introduction` を参照する例です。

```yaml
prerequisites:
    - グラフの基礎
    - article: main:introduction
related: [abc304-e, main:introduction]
```

`prerequisites` の文字列は説明文です。`text` でも指定できます。記事参照には `article` を使います。本文の通常のMarkdownリンクはURLを直接書きます。本文中のリンクは参照検証の対象外です。

## Series

`series/<id>.yaml` の `articles` が章順です。1記事は複数のSeriesに参加できます。同じSeries内の重複、空の章一覧、別Spaceの記事の組み込みはエラーです。前提記事はSpaceをまたいで参照できます。

```yaml
title: ABC 304
description: コンテストの解説を問題順に読む
articles: [abc304-a, abc304-e]
prerequisites:
    - article: main:introduction
featured: true
draft: false
```

公開中の `featured: true` はSpaceごとに最大1件です。指定がなければタイトル順で先頭のSeriesをホームに表示します。所属先が1件なら目次が開いた状態で表示されます。複数なら本文の前に件数付きの折りたたみを表示し、シリーズごとに目次を開けます。記事末尾では各シリーズの前後リンクを直接使えます。

## Topic と TopicGroup

`topic-groups/<id>.yaml` に `name` と `description` を定義します。`topics/<id>.yaml` は同じ2項目に加えて任意の `group` を1つ持てます。例えば `topic-groups/algorithm.yaml` を用意してから `topics/dsu.yaml` に次のように書きます。

```yaml
name: Union-Find
description: 集合の併合と連結判定
group: algorithm
```

記事に `topics: [dsu]` を指定するとTopic詳細に掲載されます。Topic一覧からグループで絞り込めます。

## Page と公開範囲

固定ページは `pages/<id>/index.mdx` に置き、`title` と `description` を指定します。記事、Series、固定ページは `draft: true` で開発時のみ表示されます。ナビゲーションに登録した固定ページが下書きの場合、本番ではその項目だけを自動で隠します。存在しない固定ページの指定、公開コンテンツから下書きへの参照、存在しない参照、記事の自己参照はビルドエラーです。
