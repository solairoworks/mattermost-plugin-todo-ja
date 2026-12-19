# mattermost-plugin-todo-ja

本リポジトリは [mattermost/mattermost-plugin-todo](https://github.com/mattermost/mattermost-plugin-todo) をフォークし、日本語化（i18n）および独自機能拡張を行った Mattermost 向け Todo プラグインです。

> **注意:** 本リポジトリはコミュニティベースの個人改変版であり、Mattermost 社および元リポジトリの公式サポート対象ではありません。不具合や要望は本リポジトリの Issues へお寄せください。

## 主な特徴・改修内容

- **多言語対応（i18n / 日本語・英語）:**
  - ユーザーのロケール設定（`user.Locale` が `ja` の場合は日本語、それ以外は英語）に応じて UI および Bot 通知メッセージを切り替え（サブコマンドは英語を維持）
  - スラッシュコマンドのオートコンプリート既定言語をシステムコンソール（`plugin.json`）から設定可能（既定値: `en`）
  - DM 通知は受信者側、スレッド返信は実行者側のロケールを参照
- **タスク操作・通知・管理の拡張（実装・改修対象）:**
  - 拒否・削除時の送信者通知および未承認タスク削除時の取り消し通知（自分の Todo は対象外）
  - 任意期限日時・ランク（`SSS`〜`Z`）の設定と、送信時からの変更通知（元の値に戻った場合も含む）
  - 個人リストの並び替え、受領時の配置確認、ユーザー別／システム既定のリマインダー設定、ヘルプ要請通知、保持期間・完了／削除一覧表示

## インストール方法

1. [Releases](https://github.com/solairoworks/mattermost-plugin-todo-ja/releases) から対象の `.tar.gz` ファイルをダウンロードします。
2. Mattermost の **システムコンソール > プラグイン > プラグイン管理** から `.tar.gz` をアップロードします。
3. プラグインを有効化し、必要に応じて **設定** から既定言語などの項目を構成します。

### `0.8.0-ja.00.00.04` 以前からの更新について

`0.8.0-ja.00.01.00` でプラグイン ID を `com.mattermost.plugin-todo` から `works.solairo.plugin-todo-ja` に変更しました。Mattermost 上では別のプラグインとして扱われるため、次の点にご注意ください。

- 旧版のタスク・履歴データは引き継がれません（新規スタートになります）。
- 旧版と新版を同時に有効にすると `/todo` コマンドが衝突します。**旧版を無効化（または削除）してから**新版を有効化してください。
- システムコンソールの設定（既定言語・履歴保持期間など）は初期値に戻るため、再設定してください。

## 開発・ビルド

- ソースコード管理: Git / VS Code
- 自動ビルド・リリース: GitHub Actions（`.github/workflows/`）によりビルドおよび `v*` タグプッシュ時のリリース成果物生成を実行
- テレメトリ（利用状況の送信）: 既定で無効です。自前の RudderStack で収集する場合のみ、`make dist RUDDER_WRITE_KEY=<キー> RUDDER_DATA_PLANE_URL=<送信先URL>` でビルドします。

## ライセンス

本プロジェクトのベースとなっている [mattermost/mattermost-plugin-todo](https://github.com/mattermost/mattermost-plugin-todo) は **Apache License 2.0** のもとでライセンスされています。本リポジトリの改変部分および再配布物も同ライセンスの条件に従います。詳細はリポジトリ内の [LICENSE](./LICENSE) ファイルを参照してください。
