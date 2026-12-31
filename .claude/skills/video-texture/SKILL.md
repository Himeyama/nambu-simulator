---
name: video-texture
description: 撮影した動画(大きい4K/8K可)から、3Dモデル用のテクスチャ素材と正面から見た合成画像を作る。haiku での索引作成、フレーム切り出し、射影補正と複数フレーム合成(ノイズ除去)、看板・ポスターの Canvas API でのトレースを含む。
---

# 動画からテクスチャ素材を作る

スクリプトは `.claude/skills/video-texture/scripts/`。作業ファイルは `tmp/vt/` に置く。

## 原則(トークンを節約する)
- 動画や原寸フレームを AI に直接読ませない。読むのは縮小した一覧画像・目盛り付き画像・比較画像だけ。
- 原寸の素材と合成画像は PNG(無劣化)で保存する。

## 1. 向きを確かめる
スマホの縦撮りは、回転情報が無いまま横倒し(例: 7680x4320)で記録されていることがある。
一覧の1枚目で地面がどちら側かを見る。地面が右なら `--rotate cw`、左なら `ccw`。以降の全工程で同じ向きを指定する。

## 2. 一覧画像を作る
```powershell
uv run --no-project .claude/skills/video-texture/scripts/overview.py 動画.mp4 tmp/vt/overview --rotate cw
```
キーフレーム(約1秒おき)だけを復号するので、8K・10分でも数分。`--step`(秒)、`--start` `--end` で絞れる。
出力は `sheet_NN.jpg`(時刻つき、24コマ/枚)と `sheets.json`。

## 3. haiku で索引を作る
Agent を `model: "haiku"` で起動し、一覧画像を3〜4枚ずつ分担させる。指示に含めること:
- 読むのは指定した sheet だけ。
- JSON 配列を書き出す: `{"start","end","place","objects":[],"front":[{"t","object","note"}]}`。
- `front` はテクスチャにできる物が正面に近く、大きく、ぶれずに写るコマだけ。見えないものは書かない。

結果を `tmp/vt/index.json` に結合する。索引は目安で、時刻は次の手順で確かめる。

## 4. 原寸フレームを切り出す
```powershell
uv run --no-project .claude/skills/video-texture/scripts/tex.py frames 動画.mp4 tmp/vt/sign --t 15.5 --span 1.4 --count 30 --rotate cw
```
「鮮明な順」が表示される。**先頭のコマを基準(`--ref`)にする**。中央のコマは手ぶれしていることがある。
対象が画面からはみ出していたら、`overview.py --start --end --step 0.9` で全体が入る時刻を探し直す。

## 5. 四隅を読む
```powershell
uv run --no-project .claude/skills/video-texture/scripts/tex.py preview tmp/vt/sign/f002.png tmp/vt/p.jpg
uv run --no-project .claude/skills/video-texture/scripts/tex.py preview tmp/vt/sign/f002.png tmp/vt/p.jpg --crop 1400 600 4100 3000 --quad x1 y1 x2 y2 x3 y3 x4 y4
```
**四隅の読み取りは haiku に任せない。** 試すと右上が82px、左下が29pxずれた。

目盛りは原寸の画素。全体→対象を `--crop` で拡大、の2段で読み、`--quad` で枠を重ねて確かめる。順は左上・右上・右下・左下。

**四隅は表示面の内側に置く。外枠・筐体・影は含めない。** 迷ったら数px内側にする。

## 6. 奥行きと縦横比を、画像全体と複数フレームから求める
面の一部や1枚の四隅だけから奥行きを決めない(利用者の指示)。
```powershell
uv run --no-project .claude/skills/video-texture/scripts/depth.py tmp/vt/sign tmp/vt/out/sign_depth.json --ref f002.png --quad x1 y1 x2 y2 x3 y3 x4 y4
```
画面全体の特徴点を全フレームで追い、カメラの動き・焦点距離・歪みをまとめて合わせて、面の向きと縦横比を出す。`sign_depth.jpg` は奥行きの確認図。
視差が要るので、足りなければ `--span` を2〜4秒に広げて切り出し直す(合成用とは別のフォルダーでよい)。
縦横比の決め方は、この順。
1. 実物の寸法が分かる、または面の中に正方形・真円がある(駅番号の枠、丸い標識)なら、そこから決める。
2. `depth.py` の `aspect`。`skew`(求めた四隅の長方形からのずれ)と `reliable` を一緒に報告し、0.06を超えたら推定値と明記する。四隅の読みも見直す。
3. 視差が足りないときだけ、`front` の焦点距離固定の推定を使う。
駅名標では、番号枠から約3.75、この方法で3.95、1枚の四隅からは3.1(横に2割縮む)だった。

## 7. 正面化と合成
```powershell
uv run --no-project .claude/skills/video-texture/scripts/tex.py front tmp/vt/sign tmp/vt/out/sign.png --ref f002.png --quad 1655 936 3608 2212 3593 2981 1556 2026
```
処理: 面の中の SIFT 特徴点で射影変換(合わないコマは隣のコマ経由)→オプティカルフローで残りのずれを補正→原寸画素から1回だけ再標本化→ぼけたコマを除き、外れ値(通行人・反射)を捨てて平均。

出力: `sign.png`(合成)、`_single.png`(基準1枚)、`_check.jpg`(左1枚・右合成)、`_zoom.jpg`(等倍)、`.json`(使ったコマ数とノイズ指標)。
- 出来上がりで水平の線が傾いていたら、四隅を直して作り直す。
- 端の帯の警告が出たら、`_check.jpg` を見て、外枠や背景なら四隅を内側へ直す。
- 上で決めた比を `--aspect 幅/高さ` で指定する。
- 平面にしか使えない。奥行きのある物(自販機の取り出し口など)は、面ごとに分ける。

## 8. 対象ごとに仕上げ方を分ける(利用者の指示)
| 対象 | 仕上げ |
|---|---|
| 看板・ポスター・地図・案内図・ホームドアの表示・店の看板 | **イラスト化**。単純な図形と色の組み合わせで Canvas に描き直す |
| 点字ブロック・券売機・マンホール・路面など | **写真のテクスチャ**を、きれいに仕上げる |

テクスチャの仕上げ: 鮮明なコマを選び直す、照明むらと色かぶりを除く、汚れや映り込みを消す、繰り返し模様は1単位を整えて敷き詰められるようにする。円いものは真円に直す。写っていない模様を作り足さない。作り足した所があれば報告する。

地図は、川・緑地・道路を色で分けて `poly` と `line` にする。読めない字は作らない。

## 9. Canvas API でイラスト化(トレース)する
合成画像を下絵に `spec.json` を書き(例: `references/station-sign.json`)、次を実行する。
```powershell
uv run --no-project python -I .claude/skills/video-texture/scripts/trace.py spec.json tmp/vt/out/sign.png tmp/vt/out/trace
```
画面なしの Edge で描き、写真との差が最小になるように位置・大きさ・太さ・色を自動で合わせる。
出力: `texture.png`(テクスチャ用)、`traced.png`(撮影時の色)、`compare.png`(写真・トレース・差分×4)、`overlay.png`(写真と重ねた図。上は半透明、下は赤=写真・青緑=トレースで、色の縁がずれ)、`result.json`(合わせた後の値と平均誤差)。
下絵の座標は `tex.py preview 合成.png 目盛り.png --size 1400` で目盛り付きにする。

**文字の箱の下書きは haiku に任せる。** 指示: 目盛りの値で答える、文字は `{"text","box":[x0,y0,x1,y1]}`、漢字の見出しと隣駅名は1文字ずつ、ひらがなとローマ字は単語で、見えない字は書かない。
下書きの誤差は中央値22px・最大62px(幅2893px)でも、`trace.py` の調整後は手で書いた場合と同じ差になった。
抜け(小さい字、番号枠の中)があるので数を確かめて足す。図形、`ink`・`tex`・`fixed` は自分で書く。

規則:
- **表示面に無いものは描かない**(外枠・吊り金具・影)。写真に写っていても、枠は3Dの形で作る。端の細い図形は `trace.py` が拒否する(面の模様なら `"edge": true`)。
- **単純な図形(`rect`(`radius` で角丸)、`ellipse`(`box`)、`poly`、`line`(`points`, `width`))と文字(`text`)で組む。** 独自書体だけは `path`。
- **フォントは Noto Sans JP**(`C:\Windows\Fonts\NotoSansJP-VF.ttf`)。無い文字(ハングル等)だけ `family` で別のフォントにする。
- 配置は、差分画像を見て限りなく差が無くなるまで直す。書体の違いによる字の縁のずれは許容する。字間の広い見出しは1文字ずつ置く。
- 最初の要素は地の色の矩形。少し外へはみ出させて `"fixed": true`。

| 項目 | 意味 |
|---|---|
| `fit` (全体) | `false` で色と位置の自動調整を省き、指定どおりに描く。要素が数百ある地図など |
| `box` / `points` | 原寸画素。`text` は墨の端がこの箱に合う |
| `fixed` | 位置を動かさない。小さくてぼけた部分は固定しないと崩れる |
| `weight`, `lockWeight` | 細い欧文は `500` で固定(自動だと太字になる) |
| `ink` | 同じ名前の要素は同じ色。小さい字の色が薄くなるのを防ぐ |
| `tex` | テクスチャにだけ使う色 |
| `white` (全体) | テクスチャの地の白。暗さと色かぶりを除く |
| `blur` (全体) | 写真のぼけ。省くと自動 |

**ロゴやラインの色は写真から採らず、ネットで調べて `tex` に入れる**(夜の写真は色が大きくずれる)。出典を報告し、公式値かどうかも書く。
今までに使った値(第三者サイトによる。公式指定値は未確認): 南武線 `#FFD400`、JR東日本の緑 `#378640`。

### 文字はフォントが原則。明らかな独自書体だけ写し取る
- 普通の書体は `text`(Noto Sans JP)で描き、輪郭をなぞらない。大きな漢字に10px前後の縁ずれが残るのは許容する。
- **店名のロゴ文字や筆文字など、明らかな独自書体は輪郭を写し取る**(利用者の指示)。
```powershell
uv run --no-project .claude/skills/video-texture/scripts/glyph.py tmp/vt/out/sign.png tmp/vt/g1.json --box x0 y0 x1 y1 --preview tmp/vt/g1.png
```
出てきた `{"type":"path",...}` に `color` を足して `elements` に入れる。箱は地の色が1色になるように、1字か1語ずつ囲む。
- **写し取った文字は誤差の対象に含める。** `compare.py` は `without_text`(フォントの文字を除く)に含め、`custom_text` にも分けて出す。

## 10. 別のエージェントに判定させる
自分の目だけで合格にしない。**判定は haiku でよい**(`model: "haiku"`)。帯の写り込み・字の欠け・位置ずれを入れた3枚と正しい1枚を、4枚とも正しく判定した(写真と texture の2枚を見せた1回の試行)。1つの agent には1組だけを見せる。写真・`texture.png`・`overlay.png` を幅1600pxに縮小して `tmp/vt/judge/` に置き、新しい Agent に判定させる(fork にしない)。
指示に含めること: 文字はフォントで描く決まりなので字形の違いは不合格の理由にしない、読むのはこの3枚だけ、ファイルは変えない、色の置き換えは不合格の理由にしない、合否と問題点を300字以内で返す。
不合格なら直して、もう一度判定させる。

## 11. 誤差を測る
```powershell
uv run --no-project .claude/skills/video-texture/scripts/compare.py tmp/vt/out/sign.png tmp/vt/out/trace tmp/vt/out/compare_texture.png
```
元の画像・照明を直した元の画像・テクスチャ・差分(4倍)を縦に並べ、平均の差と「差が30を超える画素の割合」を出す。`compare_texture_matched.png` は、色を差し替える前のトレースと元の画像の差分。
- フォントのずれは許容する。形と配置は `shape_photo_color` の `without_text` で判断する(駅名標では平均4.4、30超は0.3%)。
- `texture` の差は、公式風の色に替えた分が大半。形の良し悪しには使わない。
- 地が白いはずの看板は、`white` を `[255, 255, 255]` にする。

## 12. ユーザーに見せる
`compare.py` が作る `compare_texture_four.png`(上から元の画像、色を合わせたトレース、テクスチャ、差分)をファイル欄で開いて見せる。**4枚は縦に並べる**(利用者が確認して決めた形)。
先に `overlay.png`・`texture.png` を自分で見て、文字の抜け・崩れ・傾きがないか確かめる。誤差の表(文字を除く・文字の周り・全体)も添える。
看板やロゴを公開物に使うときは、このリポジトリの決まり(会社の標章を入れない)を守る。

## 13. つまずいた点
- `depth.py` は、小さい面、短い `--span`、斜めの撮影で `skew` が大きくなる(0.3〜2)。その値は使わず、面の中の真円・正方形か、固定焦点の推定に切り替えて、根拠を報告する。途中の行の `reliable` ではなく、最後の行を見る。
- 要素が数百以上の地図は、`trace.py` がぼかしの描画で10分近くかかる。長い処理は背景で動かす。
- `glyph.py` は地が1色の箱向け。多色の地や電線の写り込みがあるときは、先に色で分けたマスク画像を作って渡す。
- `path` の `rings` が空だと `trace.py` が落ちる。小さい字や円は `"fixed": true` にする。
- 歩きながら撮った床は `tex.py front` でほとんどのコマが外れることがある。追跡しながら合成する。
