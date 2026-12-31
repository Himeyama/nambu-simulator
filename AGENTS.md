# nambu-simulator

ビルドの要らない、three.js の鉄道シミュレーター。手元では `python -m http.server 8765` で開く。

## モデルを作るときの決まり

- 改札は、絵で済ませず、必ず 3D モデル（`app/wickets.js` の改札機）を使う。
- 3D モデルを作ったり形を変えたりしたら、必ず、公開する前に陰影を焼き直す（ベイク）。やり方は、街と駅の外側が「陰影の焼き直し」、川崎駅の中が「川崎駅の中」、車両の中が「車内」、自動車や信号機などが「自動車」の節にある。

## 川崎市と鶴見区の街・東京湾

沿線の外側の建物・地形・水面は、`app/data/city/` に 1024 m の区画ごとに分けてあり、`app/city.js` が近づいた所だけ読む。元データ（約 2.2 GB）の出典は `scripts/fetch_city.py` にある。沿線の `buildings.json`・`terrain.*`・`water.json`・`lines.json`・`roads.json` を変えたら、重なりを除き直すために `build_city.py` を走らせる（約80秒。その間は手元のページを開かない）。外側の街の陰影も、下の「陰影の焼き直し」で焼いてある。建物が大きく変わったら焼き直す。

```powershell
python -I scripts/fetch_city.py 元データ --list  # 大きさだけを見る。--list を外すと取る
14101, 14131, 14132, 14133, 14134, 14135, 14136, 14137 | ForEach-Object { uv run --no-project --with numpy --with shapely --with DracoPy python -I scripts/read_city.py 元データ $_ }
uv run --no-project --with numpy --with scipy --with pillow --with shapely --with mapbox-vector-tile --with mapbox-earcut python -I scripts/build_city.py 元データ app/data
```

沿線から離れた所の道路は `app/streets.js` が、国土地理院の地図から作った `app/data/city/roads.bin` を読んで描く。トンネルは描かない。`build_city.py` の後に走らせ、`app/streets.js` の `roads.bin?v=` を上げる。

```powershell
uv run --no-project --with numpy --with scipy --with shapely --with mapbox-vector-tile python -I -X utf8 scripts/build_streets.py 元データ app/data
```

## 京浜東北線と横須賀線

運転できる路線は `app/rides.js` に書く。線路は、整える前の `lines.json`（`git show 0def588:app/data/lines.json`）から作り、`app/data/lines.json` に `rides` として入れてある。

```powershell
uv run --no-project --with numpy python -I -X utf8 scripts/build_rides.py 整える前のlines.json app/data/lines.json
```

横須賀線の E235系 `e235-yokosuka.glb` は、南武線の車両から作る。`e233-nambu-6cars.glb` を変えたら作り直し、`app/rides.js` の `?v=` を上げる。前面の形は、真横から撮った写真で測った値（`LEAN`）から決めている。

```powershell
blender -b --factory-startup -P scripts/build_e235.py -- e233-nambu-6cars.glb e235-yokosuka.glb
```

### 東海道線のグリーン車

京浜東北線の横を走る東海道線の2階建てグリーン車は、`build_green.py` が作る。外側 `e233-green.glb` の寸法は、真横から撮った写真で測ってある。車内 `e233-green-cabin.glb` は「車両モデル一覧」だけが読む。座席や壁を作る道具は `scripts/coach.py` にあり、N700S の車内と共用する。作り直したら、`app/main.js` と `app/gallery.js` の `?v=` を上げる。

```powershell
blender -b --factory-startup -P scripts/build_green.py -- e233-nambu-6cars.glb e233-green.glb
```

## 小田原線

登戸〜新百合ヶ丘の線路・道路・高架橋・地形は、小田原線を入れる前のデータから `build_odakyu.py` で作る。元データは、上の `fetch_city.py` で取ったもの。作ったら、続けて `build_city.py` を走らせる。

```powershell
git archive -o 前.tar f309eac app/data/lines.json app/data/roads.json app/data/overpasses.json app/data/terrain.json app/data/terrain.bin  # 5つを1つのフォルダーに取り出す
uv run --no-project --with numpy --with scipy --with pillow --with shapely --with mapbox-vector-tile --with mapbox-earcut python -I -X utf8 scripts/build_odakyu.py 取り出したフォルダー 元データ app/data
```

駅のホームと駅舎は `app/rides.js` の `SPECS` に書く。登戸駅の大屋根だけは `app/noborito.js` にある。

小田原線の高架は、登戸駅の写真のとおり砂利を敷かず、`app/rails.js` の `slabTrack` で描く。南武線の高架は、武蔵中原駅の写真のとおり砂利を敷く。

4000形 `odakyu-4000.glb` は、南武線の車両から作る。`e233-nambu-6cars.glb` か `build_e235.py` を変えたら作り直し、`app/rides.js` の `?v=` を上げる。前面の寸法は、真正面から撮った写真で測ってある。

```powershell
blender -b --factory-startup -P scripts/build_odakyu_train.py -- e233-nambu-6cars.glb odakyu-4000.glb
```

## 京浜電鉄（京急線）

画面に出す会社と路線の名前は「京浜電鉄」とし、京急のロゴは入れない。駅名（京急川崎・京急鶴見）は実際のまま残す。駅名標・番線案内・入口の白い看板の絵は `app/keikyu.js`、入口のガラスのひさしは `app/entrances.js` の `canopy`。

京急川崎〜京急鶴見の線路は、`build_keikyu.py` が、小田原線まで入れた `lines.json`（`git show 1f362d9:app/data/lines.json`）と OpenStreetMap から作る。取り方は、スクリプトの先頭にある。線路と周りの街の重なりは、`app/city.js` が開いたときに避けるので、`build_city.py` は走らせなくてよい。

```powershell
uv run --no-project --with numpy python -I -X utf8 scripts/build_keikyu.py 元のlines.json keikyu.json app/data/lines.json
```

1000形 `keikyu-1000.glb` は、南武線の車両の部品を並べ替えて、18 m・片側3扉・標準軌にする。前面の寸法は、写真で測ってある。`e233-nambu-6cars.glb` か `build_e235.py` を変えたら作り直し、`app/rides.js` と `app/gallery.js` の `?v=` を上げる。

```powershell
blender -b --factory-startup -P scripts/build_keikyu_train.py -- e233-nambu-6cars.glb keikyu-1000.glb
```

車両の長さ・台車・扉・座席の位置は、路線ごとに `app/stock.js` に書く（ほかの路線は、どれも 20 m・4扉）。陰影の絵の名前 `sheet` も、車両ごとにここへ書く。発車メロディーは鳴らさない。

## 東海道新幹線

武蔵小杉をまたぐ約2.8 km を、N700S（16両）が自動で走る。運転はできない。線路と経路は `app/data/lines.json` の `paths`（`kind` が `express`）で、レールの間隔だけを `app/rails.js` で標準軌にする（京急線も同じ）。

N700S `n700s.glb` は、公表値と写真で測った値から形を作る。先頭車・パンタグラフのある中間車・ない中間車・最後尾の4両だけを持ち、`app/e233.js` の `LIVERIES` の `express` が16両に並べる。会社の標章は入れない。普通車の車内は、同じスクリプトが `n700s-cabin.glb` に書き、「車両モデル一覧」だけが読む。作り直したら、`app/main.js` と `app/gallery.js` の `?v=` を上げる。

```powershell
blender -b --factory-startup -P scripts/build_n700s.py -- e233-nambu-6cars.glb n700s.glb
```

## 宿河原駅の看板と掲示

駅の中・ホーム・駅前の看板、案内図、駅前の舗装は、撮った動画から `video-texture` スキルで作った画像 `app/signs/` を貼る（`app/signpics.js`）。素材を作り直したら `pack_signs.py` で書き出し、`app/signpics.js` の `VERSION` を上げる。駅前の店の看板の位置は、`find_sign_walls.py` が OpenStreetMap の店の座標から壁を選んで出し、`app/shukugawara.js` の `SHOPS` に写す。広場の向かいと郵便局の先の通りの店は、建物の壁の前に専用の店構えを作る（形は `scripts/build_storefronts.py`、陰影とレンダリングは `scripts/bake_storefronts.py`、読むのは `app/storefronts.js`）。並びは撮った動画の順、位置は推定。掲示や案内図の置き場所も、動画に写った所に合わせる。入れないのは鉄道会社のロゴだけで（駅舎の切妻の看板にも JR のロゴと社名は入れない）、店や銀行のロゴは実物を入れる。宿河原の街の陰影は `-17,-14 -16,-14 -17,-13 -16,-13` の区画。

```powershell
uv run --no-project --with pillow --with numpy python -I -X utf8 scripts/pack_signs.py 素材のフォルダー app/signs
uv run --no-project --with numpy --with scipy --with shapely --with pillow python -I -X utf8 scripts/find_sign_walls.py app/data
```

## 店などの建物を作るときの決まり

- 看板の絵を壁に貼るだけにせず、建物の作り（壁の材料、窓、ひさし、入口、屋上や袖の看板）を実際の店に似せて、看板がなじむようにする。昼の見た目は、動画に加えてストリートビューで確かめる。
- 作った画像（看板・掲示・案内図）は、周りの壁と同じように光と影を受ける材質で貼り、暗い所で浮いて明るく見えないようにする。夜の動画の色は、そのまま写さない。
- 舗装の色の塗り分けや曲線は、升目を塗り分けて近似しない（境目がぎざぎざになる）。境目の線で面を切り分け、歩く人の高さから撮って、境目が滑らかなことを確かめる。
- 建物は、1棟ごとに Blender で陰影を焼き（ベイク）、1棟ごとにレンダリングして、実物の写真と比べてから公開する。
- 専用の建物が街のデータ (PLATEAU) の建物と重なる所は、街の建物を切り取り、ストリートビューに基づいた建物だけにする。店の建物は、奥行きのある本体まで作る。切り取る所と、除く店構え (shops.json) は `build_storefronts.py` が `app/data/storefronts-cut.json` に書き、`app/cut.js` が読む。作り直したら `app/cut.js` の `?v=` と `app/storefronts.js` の `VERSION` を上げる。
- 正面の向き・位置・階数・壁の色と材料は、ストリートビューと突き合わせる。汎用の店構え (`shops.js`) は、隣の路地を向くことがある。
- 画像を貼る材質は、光と影の計算 (`light.adopt`) に登録する。登録しないと太陽4つ分の明るさになり、光って見える。`app/signpics.js` の `picture` を使えば登録される。
- 看板の文字は、白飛びした動画の形をなぞらず、フォントで描く（タイシンの「ン」の点が抜けた）。
- 車止めは、丸い管と円柱で作り、金属の材質 (`MATERIALS.inox`) にする。並びと舗装の境目は、写真のとおりにする。

- 曲面・斜面・円柱を、段差の箱を並べて近似しない。`build_storefronts.py` の `arc`・`rounded`・`band`・`tube`・`rod`（なめらかな法線が付く）で作り、近くから撮って滑らかなことを確かめる。
- 店のロゴは公式のものを、看板は撮った素材 (`app/signs/`) を使い、似た字で描き直さない。まいばすけっとは公式サイトの `app/logos/mybasket.png`。
- ガラスの店は、中も立体で作る。店構えの `glass(inside=True)` と `room` に部屋の名前を書くと、`app/rooms.js` の部屋がガラスの奥に見える。部屋の天井は 2.5 m なので、それより上は幕板でふさがれる。
- 資材（タイル・れんが・コンクリート・木・金属・ガラス・舗装）は、色を塗るだけにせず、`kind` で `app/storefronts.js` の材質を選ぶ。写真は CC0 (Poly Haven) を `app/photos.js` の `SKINS` に足し、色・法線・粗さを使う。ガラスは反射と奥の見え方、金属は金属の反射を付ける。色は実物の写真に合わせ、近くで見て縮尺と、遠くで目地がちらつかないことを確かめる。レンダリングの近似は `bake_storefronts.py` の `LOOKS` でそろえる。
- 駅前の舗装は、車止めの列のすぐ外で終わらせ、車道へはみ出させない。境目と車止めと案内板の位置は `app/shukugawara.js` の `plaza` にあり、昼の写真の画素から測った。

```powershell
uv run --no-project --with pillow --with numpy --with shapely --with resvg-py --with scikit-image python -I -X utf8 scripts/build_storefronts.py app
blender -b --factory-startup -P scripts/bake_storefronts.py -- app レンダリングのフォルダー  # 末尾に店の名前を付けると、その店だけを焼く
```

## 高架の柱

柱の列は `app/piers.js` の `Rows` が決める。線路は 20 m、道路は 30 m の一定の間隔で、並んで走るものは同じ列にそろえる。南武線の高架だけは `app/scenery.js` で、10 m おき、横は 5.3 m おきに立てる。下を車道や線路や別の高架道が通る列は、両側に立ててまたぐか、並びをずらさずに飛ばす。地上へ下りる高架道の端は、`app/overpasses.js` の `#settle` が地面の高さまで下ろす。

## 東名高速道路

`app/data/overpasses.json` の東名（E1）は、`build_tomei.py` で東京インターから川崎市の西の端までつなぐ。`motorway.json` の取り方は、スクリプトの先頭にある。

```powershell
uv run --no-project --with numpy --with scipy python -I -X utf8 scripts/build_tomei.py motorway.json app/data
```

## 車両の連結部分

通路の幌・転落防止の幌・連結器・ホース・雨どいは、`app/couplers.js` が、開いたときに各車両の端へ半分ずつ付ける。幅や高さの違いは `app/stock.js` の `joint` に書く。N700S の全周の幌だけは `build_n700s.py` が作る。

## 電車区

武蔵中原と武蔵新城の間の電車区に停める南武線の車両は、`app/trains.js` の `#stable` が並べる。留置線の80%を埋める。

## 停止位置とオーバーラン

判定は `app/main.js` の `drive`。停止位置を 5 m 以上過ぎて止まると「オーバーラン」とし、停止位置まで自動で下がってからドアを開ける。評価の停止位置は、行き過ぎた距離で決める。`OVERRUN`（150 m）より先へ進むか、止まらずに走り抜けると「通過」。

## 線路の分岐

分岐は、線路の位置関係から `app/turnouts.js` が求める。南武線の側線の端は `app/lines.js` が、ほかの路線の端・二重の線路・渡り線の高さは `Junctions` が、描く前に整える。線路の曲がりは `app/curve.js` で滑らかにする。

## 架線と発車メロディー

- 架線は `app/catenary.js`。鋼管柱・可動ブラケット・ハンガ・ばね式と滑車式のバランサは、博物館の展示の写真に合わせてある。近くだけ細かい形で描く。柱を立てる所は `app/scenery.js`（南武線）と `app/rails.js`（ほかの路線）が決める。駅の階段の中には立てない（`app/lines.js` の `onStairs`・`stairTop`、`app/main.js` の `offStairs`）。
- 発車メロディーは `app/sound.js` の `MELODIES`。小田原線と京急線は `null` で、鳴らさずにドアを閉める。

## 自動車

走る車と駐車中の車は、[mint.gg](https://mint.gg/free-3d-models/category/cars) の CC0 のモデル8点から作る。形と材質は `app/fleet.js` が読む。寸法・塗り分け・ナンバープレートは `scripts/pack_cars.py` の `CARS` にある。作り直したら、`app/fleet.js` の `VERSION` を上げる。

```powershell
blender -b --factory-startup -P scripts/slim_cars.py -- 元のGLBのフォルダー 軽くした車のフォルダー
uv run --no-project --with numpy --with scipy --with pillow python -I -X utf8 scripts/pack_cars.py 軽くした車のフォルダー app
```

### 自動車・スクーター・自動販売機・踏切・ホームドア・駅名標・店と神社の陰影

すき間と足元の暗さは `bake_vehicles.py` で計算し、信号機は `signal-foot.jpg`（柱の足元）と `signal-shade.bin`、ほかは `app/textures/` の `cars-shade.jpg`・`vending-shade.jpg`・`contact.jpg`（地面に落ちる陰り）・`crossing-shade.jpg`（踏切の溝と、警報機の足元）と、`app/data/` の `scooter-shade.bin`・`crossing-shade.bin` に焼いてある。画面に重ねるのは `app/shade.js`。`app/data/cars.bin`、スクーターの形、踏切の警報機と遮断機の形（`app/crossings.js` の `gear`）、信号機の形（`app/lamps.js` の `signalGear`）、自動販売機の正面の絵の配置のどれかを変えたら焼き直し、`app/shade.js` の `VERSION` を上げる。ホームドアと駅名標は `fixture-shade.jpg`（面の陰り）・`fixture-dim.jpg`（床・天井・板の際に重ねる陰り）・`gate-shade.bin`（扉）に焼いてあり、絵の升は `app/fixtures.js` の `SHEETS` にある。`app/gates.js` か駅名標の断面を変えたら、`fixture` を付けて焼き直す。自動販売機の凹凸は、スクリプトの `relief` に、絵と同じ画素の位置で書いてある。

```powershell
python scripts/export_scooter.py 書き出しのフォルダー  # http://localhost:8771/ を開き、「書き出しました」と出たら Ctrl+C で止める
blender -b --factory-startup -P scripts/bake_vehicles.py -- 書き出しのフォルダー app  # 末尾に crossing・signal・fixture・shops を付けると、踏切・信号機・ホームドアと駅名標・店と神社だけを焼く
```

## 店・郵便局・ポスト・神社

コンビニ3社・成城石井・銀行の ATM・吉野家・すき家・ガスト・マクドナルド・郵便局・郵便ポスト・神社は `app/shops.js`。形と色は Wikimedia Commons の写真に合わせてある。

- 場所は `app/data/shops.json`。`build_shops.py` が OpenStreetMap の場所から、通りに面した建物の壁を選んで決める。建物か道路のデータを変えたら作り直し、`app/shops.js` の `shops.json?v=` を上げる。`pois.json` は `scripts/pois.ql` を Overpass API に送って取る。

```powershell
uv run --no-project --with numpy --with scipy --with shapely python -I -X utf8 scripts/build_shops.py pois.json app/data
```

- 店は、いまある建物の壁の面に埋め込む（間口 11・8・5 m）。壁から出っ張らせず、突き出し看板もゴミ箱も置かない。道路ぎわのポール看板は、平屋の独立した店だけに立てる。付ける建物では、`app/scenery.js` の1階の店を作らない。社殿に替える建物は `gone` に入れてあり、街から除く。`gone` が変わったら、その区画の `app/light/`・`app/near/` を焼き直す。
- 壁の穴は、`app/shops.js` が、中・ガラス・穴の順に建物より先に描いて見せる（ステンシルと `renderOrder`）。
- ガラスの奥の部屋は `app/rooms.js` が立体で作り、150 m 以内の店だけに描く。明るさは頂点ごとに `app/data/rooms/*.bin` に焼いてある。部屋の形か、絵の升の並びを変えたら焼き直し、`app/rooms.js` の `VERSION` を上げる。

```powershell
python -X utf8 scripts/export_rooms.py 部屋のフォルダー  # http://localhost:8773/ を開き、題名が「書き出しました」になったら Ctrl+C で止める
blender -b --factory-startup -P scripts/bake_rooms.py -- 部屋のフォルダー app/data/rooms  # 末尾に部屋の名前（store・cafe など）を付けると、その部屋だけを焼く
```

- 駅の高架下に作った店（登戸駅の吉野家とスターバックス）の場所は、`scripts/build_shops.py` の `FIXED` に書く。
- ロゴは `app/logos/` の実際のものを、1枚の絵にまとめて使う。アゼリアの看板も同じ絵を使う。ローソンのポール看板 `lawson-can.svg` だけは、写真で測った割合から `scripts/build_lawson.py` が作る。
- すき間の陰影は、頂点ごとに `app/data/shops-shade.bin` に焼いてある。形を変えたら、上の `bake_vehicles.py` に `shops` を付けて焼き直し、`app/shade.js` の `VERSION` を上げる。

## 踏切の坂

道から踏切の路面へ上がる坂は `app/ramps.js` が作る。走る車と、歩く人・スクーターの足元の高さも、ここの `at` で決める。

## 信号機

灯器・腕・柱・制御箱は `app/lamps.js`。[信号機の資料](https://signal-net.sakura.ne.jp/sig_now.htm)の写真に合わせた2種類（平型 250 mm と、薄型 300 mm）があり、交差点ごとに決まる。

### 地名標識

信号機の腕に付ける交差点の名前は `app/plates.js` が描く。名前は `app/data/traffic.json` の `signals` の6番目の値で、OpenStreetMap から取る。35 m 以内に名前の無い信号には付けない。取り方は、スクリプトの先頭にある。

```powershell
python -I -X utf8 scripts/build_signal_names.py names.json app/data
```

## 道路の白線

道は区切りごとに別の線になっていて、端の `trim` の分だけ白線を消す。まっすぐ続く相手がある端では、`app/ground.js` の `through` が `trim` を 0 にする。

## 線路ぎわの柵

高架でも橋でもない線路の両側の柵は、`app/fences.js` が、線路・ホーム・踏切・道路の位置から作る。

## 車両モデル一覧

メニューの「車両モデル一覧」は `app/gallery.js`。車両を足したら `TRAINS` に足す。`.glb` の `?v=` は、`app/main.js`・`app/rides.js` とそろえる。

## 風景の仕上げ

- 画面の仕上げは `app/post.js`。物のすき間の陰、近くの面からの色の照り返し、日の方向のかすみ、輪郭の締まり、にじみ、露出の順に重ねる。1コマの計算は、全部で 3 ms ほどに収める。
- 遠くの木は、球のまま `app/props.js` の `CROWN` が、葉のかたまりの凹凸とぎざぎざの輪郭を描く。形は変えないので、陰影の焼き直しは要らない。
- 影のずらし量は `app/light.js` の `shadow.bias`。大きくすると、影が足元から離れる。

## 空と表面の写真

空と、壁・屋根・舗装・草の写真（CC0）は、ページが Poly Haven から直接読む。素材の一覧は `app/photos.js`、復号は `app/photo-worker.js`（別スレッド）にある。届かないときは、計算で描いた空と、模様のない面で動く。

太陽の向きは、焼いた陰影とそろえた `app/surface.js` の `SUN_AT` で決める。空の写真のほうを、これに合わせて回す。変えたら陰影を焼き直す。太陽の色と強さは、`app/light.js` と `app/bake.js` の `SUNLIGHT` を同じにする。

## 建物の壁

壁の絵は `app/facades.js`（上の階）と `app/fronts.js`（1階）が、開いたときに描く。色のほかに奥行きを持ち、`app/surface.js` の `FACADE` が、ベランダや窓枠を立体に見せて影を落とす。外側の街（`app/city.js`）も同じ絵を使う。形は平らなままなので、絵を変えても陰影の焼き直しは要らない。

## 駅の設備と道路標識

寸法はどれもメートルで、公表値と、写真から測った値から決めてある。

- 点字ブロック（JIS T 9251）と溝ぶたは `app/blocks.js`。突起は、高さから作った法線の絵で見せる。
- ホームドアは `app/gates.js`。スマートホームドア（`bar`）と従来型（`wall`）があり、寸法は `TYPES` にある。京浜東北線の `panel`、小田原線の `sky` もここにある。
- 停止位置目標（オレンジの縁のひし形）は `app/stations.js` の `stopMark`。割合は写真から測ってある。
- 駅名標は、原則として上から吊るす（`app/stations.js` の `plates`）。38 m おきを目安に近くの天井の下へ寄せ、天井がどこにも無い所だけホームに立てる。ほかのファイルで作る床の下に吊るすときは、駅のデータの `floors` に下面の高さを書く。
- 小田原線の駅名標と番線の数字は `app/numerals.js` と `app/stations.js`。時計・券売機・自販機・ホームドア・スクーターには、会社の標章を入れない。
- 券売機は `app/sellers.js`、自動販売機は `app/drinks.js`。
- 改札機は `app/wickets.js`。扉の開け閉めと、歩く人が IC カードを当てる動きは `app/passage.js`、「ピピッ」は `app/sound.js` の `tap`。扉はふだん閉じていて、入れる向きから当てると開く。逆向きでは開かない。各駅は、並べる場所を渡すだけにする。機械の色は `steel` で決まり、私鉄（京浜電鉄・小田急）はステンレス色、JR は黒と緑。どの駅も、改札を通って道まで歩いて出られる。外へ移す仕組みは無い（「改札から道まで」の節）。
- 改札機の形は、[JR東日本の改札機の写真](https://commons.wikimedia.org/wiki/File:JR-East-ticket-gate-machine_01.jpg)（01〜10）から測ってある。IC カードの音は `app/sounds/ic-touch.mp3`。実際の音の録音から測った高さと長さを `scripts/build_touch.py` が MIDI に書き、MP3 にする。
- エスカレーターは、どの駅でも `app/escalators.js` の `escalator` を使う。寸法は三菱電機のカタログ、形と色は写真による。踏段は動き、乗ると運ばれる。両端の床の下に受けの板があるので、周りの床はその上に重ねる。材質を写すときは `defines` を `clone()` が引き継がないので、`MOVING` を必ず写す（抜けると、運ばれるのに踏段が止まって見える）。
- 階段の手すりや坂の側面は、`app/plaza.js` の `slope`（両端の高さを渡す斜めの板）で作る。箱を高さを変えて並べると、階段状に見える。階段の裏は `app/plaza.js` の `underside` で平らにふさぎ、踊り場のある階段は `app/kawasaki.js` の `stepLine` で線を作って渡す。
- 川崎駅の東口の地下街アゼリアは `app/azalea.js`。降り口の穴の位置と深さは `app/underground.js`（地面にも同じ形の穴をあける）、降り口の上屋は `app/plaza.js`。通りと店の並びは[館内図](https://www.azalea.co.jp/floorguide/)から、見た目は中を歩く動画から決めた。市役所ロードの両端などはシャッターで閉じてある。地下は、駅の中心から 340 m 以内を歩くときだけ描く。
- 道路標識は `app/roadsigns.js`。絵と板の輪郭は `app/sign-shapes.js` にあり、手元のサーバーで `/scripts/trace_signs.html` を開いて、標準図（Wikimedia Commons）から測り直せる。立てる場所は道路のデータから決めていて、実際の標識の位置ではない。

## 川崎駅の中

中央通路・中央南改札・中央北改札・北改札・アトレ改札・のりかえ専用通路・中央東口の大階段と、3つのホームへの階段18本は `app/kawasaki.js`。外側の建物は `app/plaza.js`、柱型の案内板・改札の上の看板・時計台・ラゾーナへの通路は `app/concourse.js`。部屋の並びは [JR東日本の構内図](https://www.jreast.co.jp/estation/stations/526.html)から、壁・天井・案内板の見た目は駅の中を歩く動画と写真から決めた。高さと細かい寸法は推定。

- 北改札と、北口の通路の内装は `app/kawasaki-north.js`。
- 階段の位置は `STAIRS`、ホームの中心と高さは `ISLANDS`。同じ位置を、`app/stations-data.js`（南武線）と `app/rides.js`（京浜東北線。向きが逆）の `stairs` にも書く。駅のデータの `inside: true` は、階段を `app/stations.js` が描かず、改札の中まで歩いて行ける印。
- 中の明るさは、天井の灯りと照り返しを面ごとに焼いた `app/textures/room.webp`。面を絵に並べるのは `app/roomlight.js` で、並べ方は形だけから決まる。形・部品の順番・改札機（`app/wickets.js`）・券売機（`app/sellers.js`）を変えたら、1つでも焼き直し、`app/roomlight.js` の `VERSION` を上げる。焼き直さないと、陰りが別の面に出る。
- 人のように、絵を持たない物が灯りの下に入る範囲は `app/bake.js` の `inRoom_`。部屋を広げたら、ここも広げる。

```powershell
python -X utf8 scripts/export_room.py 形のフォルダー  # http://localhost:8772/ を開き、題名が「書き出しました」になったら Ctrl+C で止める
blender -b --factory-startup -P scripts/bake_room.py -- 形のフォルダー app/textures  # 末尾に again を付けると、計算はせず、絵だけを作り直す
```

- 地下街の明るさも同じ `room.webp` に焼く。
- ラゾーナの側は、ガラスの扉の外の通路を `app/kawasaki.js` の `lazonaGate` が作る。扉の開いた所は3か所で、ほかのガラスは通れない。東口の外の舗装は `forecourt`、大屋根の下の明るさは `app/bake.js` の `porch_`。
- ラゾーナの広場は地面より高いので、`scripts/export_town.py` が `app/lazona.js` の `PLAZA` を「床」として書き出す。床の高さだけなら `http://localhost:8770/?deck` で書き直せる。
- 川崎駅の形を変えたら、`4,4 4,5 5,4 5,5` の区画の陰影を焼き直す。

## 京急川崎駅の中

1階のコンコース・大師線のホーム（3番・1番）・大階段、中2階、本線の2つのホームへの階段とエスカレーターは `app/keikyu-kawasaki.js`。並びは[駅の構内図](https://trainstation.jp/keikyu-line/station-map-kk20)と写真、見た目は駅の中を歩く動画から決め、高さと細かい寸法は推定。

- 改札は2か所。中央口は JR 川崎駅に近い南西の端の1階で、手前の高架下の広場へ、JR の側と川崎ダイスの側の両方から入れる。西口は北東寄りの中2階。z は南西が正。
- ホームへの階段の位置は、`app/rides.js` の京急川崎の `stairs` にも書く。駅の中には、高架の柱（`app/rails.js`）と、大師線の粗いホーム（`app/main.js`）を置かない。
- 灯りの下に置く材質は、川崎駅の `Lit` に対して `Kk` が付く。明るさは `app/textures/room2.webp` に焼き、灯りの下に入る範囲は `app/bake.js` の `inRoom2_`。形・改札機・券売機・`app/kawasaki.js` の店やロッカーを変えたら焼き直し、`app/roomlight.js` の `VERSION` を上げる。

```powershell
python -X utf8 scripts/export_room.py 形のフォルダー keikyu
blender -b --factory-startup -P scripts/bake_room.py -- 形のフォルダー app/textures keikyu
```

- 形を変えたら、`5,4 5,5` の区画の陰影も焼き直す。

## 改札から道まで

どの駅も、ホームから改札を通って道まで、途中で別の所へ移されずに歩いて出られるようにする。駅の形を変えたら、すべてのホームから道まで歩けるかを確かめる。

- 橋上駅舎は `app/ways.js` の `overHall`、高架下の改札は `lowHall` が作る。並びと寸法は推定。大きい駅（川崎・京急川崎・登戸・向ヶ丘遊園）は、駅ごとのファイルが作る。
- 橋上駅舎は、駅のデータの `halls` に書く。`exits` は、地上へ下りる階段を付ける側（左が 1、右が −1）、`gates` は改札を置く端。
- 高架下の改札は、駅のデータの `below` に書く。`span` は中を作る範囲、`pass` は通路の範囲、`door` は左の駅舎の裏へつなぐ口。
- 天井の灯りが照らす範囲は、作るときに `b.rooms` へ足す。`app/stations.js` が集め、`app/bake.js` の `hall_` が明るくする。
- 駅舎と、屋根付きの通路（駅のデータの `decks`）の下には木を植えない（`app/rides.js` の `housed`）。

## 向ヶ丘遊園駅

跨線橋と、北口・南口の駅舎は `app/yuen.js`。並びは[駅の構内図](https://www.odakyu.jp/station/data/o5oaa10000000ksh-img/mukogaoka_yuen_all.jpg)、見た目は動画と写真、置く場所は航空写真から決め、寸法は推定。

- 駅のデータ（`app/rides.js`）の `razed` は、駅舎に替えるために除く街の建物の範囲、`paving` はホームの舗装の色、`posts` はホームの柱と保護材の色。
- 街の陰影は `-19,-14` と `-18,-15` の周りの区画。

## 反対側の列車

反対側のホームの端に立つと、その向きの列車に乗れる（`app/main.js` の `across`・`hail`）。停車中なら自分の電車と入れ替わり、いなければ「〇〇方面の電車を呼ぶ」で呼ぶ。着いたら歩いて乗り、自動運転で走る。その駅が終点になる向きでは呼べない。

## 登戸駅の中

南武線の改札階とホームへの階段・エスカレーター（`noboritoGates`）、広場のデッキ（`noboritoDeck`）、小田急の中央口とホームへの階段・エスカレーター（`noboritoOdakyu`）は `app/noborito-inside.js`。駅舎の外側、生田緑地口と多摩川口の階段は `app/noborito.js`。多摩川口からデッキを通って小田急の改札まで歩いて乗り換えられる。

- 小田急の並びは[公式の構内図](https://www.odakyu.jp/station/noborito/homeview/)から。中央口の改札は2か所で、改札の外の広間を L 字に囲む。券売機は小田原の側の壁。階段は小田原の側へ、エスカレーターは新宿の側へ上がる。北口改札は作っていない。
- 地上へは2か所で下りられる。改札の外の広間から高架下の通路へ下りる階段とエスカレーター（`DOWN`）と、連絡通路の道路側の階段（`roadStairs`）。高架下の通路（`street`）に面して、吉野家とスターバックスが入る棟（`STALLS`）がある。棟を動かしたら、`scripts/build_shops.py` の `FIXED` も直す。
- 駅名の表記は「小田原線　登戸駅」とし、会社の標章は入れない。
- ホームへの階段の位置は、`app/stations-data.js`（南武線）と `app/rides.js`（小田原線）の `stairs` にも書く。大屋根の柱（`app/noborito.js`）と高架の柱（`app/main.js`）は、階段の所を避ける。
- 灯りの下の材質は、南武線の側が `Nb`、小田急の側が `Od`。明るさは `room3.webp` と `room4.webp` に焼き、範囲は `app/bake.js` の `inRoom3_`・`inRoom4_`。形を変えたら焼き直し、`app/roomlight.js` の `VERSION` を上げる。街の陰影は `-18,-15` の区画。

```powershell
python -X utf8 scripts/export_room.py 形のフォルダー noborito  # 小田急の側は odakyu
blender -b --factory-startup -P scripts/bake_room.py -- 形のフォルダー app/textures noborito
```

## 車内

- ドアの上の画面（南武線・京浜東北線・横須賀線・京浜電鉄）は `app/doorheads.js`。左右とも駅の案内で、片方が日本語のとき、もう片方は英語にする。京浜電鉄だけは写真のとおり、左が日本語・右が英語で入れ替わらず、路線図が左から右へ続く（絵は `app/keikyu.js`）。
- 車内の明かりは `bake_cabin.py` で計算し、車両ごとに `app/textures/` へ焼いてある（E233系は `cabin.webp`、ほかは `cabin-e235.webp` のように名前が付く）。車内の形を変えたら焼き直し、`app/bake.js` の `cabin${sheet}.webp?v=` を上げる。N700S とグリーン車は、隣にある `-cabin.glb` を読んで焼く。

```powershell
blender -b --factory-startup -P scripts/bake_cabin.py -- e233-nambu-6cars.glb app/textures
blender -b --factory-startup -P scripts/bake_cabin.py -- e235-yokosuka.glb app/textures e235
blender -b --factory-startup -P scripts/bake_cabin.py -- odakyu-4000.glb app/textures odakyu
blender -b --factory-startup -P scripts/bake_cabin.py -- keikyu-1000.glb app/textures keikyu
blender -b --factory-startup -P scripts/bake_cabin.py -- e233-green.glb app/textures green
blender -b --factory-startup -P scripts/bake_cabin.py -- n700s.glb app/textures n700s
```

- つり革の輪は `round_rings.py` で滑らかにしてある。直した車両に走らせても変わらない。

```powershell
uv run --no-project --with numpy --with scipy python -I -X utf8 scripts/round_rings.py e233-nambu-6cars.glb e235-yokosuka.glb odakyu-4000.glb
```

## 街歩きとスクーター

- 歩くのは `app/walker.js`。改札は、ボタンを押さずに歩いて通れる。水面には入れず、道路の橋の上だけ川を渡れる。沿線から離れた外側の街には道路のデータが無く、そこの川は渡れない。
- 速さは、歩き 6 km/h・走り 25 km/h（`app/walker.js` の `WALK`・`RUN`）。
- 歩く・走る動きは `app/gait.js`。関節の角度は動作分析の標準的な曲線、腰の上下は力学から決め、接地した足は地面に対して滑らない。モデルの脚の長さから歩幅を計算する。`app/avatar.js` が骨に当てる。
- 右下の地図は `app/minimap.js`。ホイールで拡大縮小、ドラッグで移動、押すとそこへ移る。縮めたとき（1 m あたり 0.15 画素より小）は、あらかじめ焼いた全体の絵 `app/data/map.png`（道路・水・高架・線路だけ）を使う。道路や線路を変えたら焼き直し、`app/minimap.js` の `map.png?v=` を上げる（`python scripts/export_map.py` を動かし、`http://127.0.0.1:8775/?bakemap` を開く。題名が「書き出しました」になったら止める）。音は、歩いている人の位置で聞こえる大きさを決める（`app/sound.js`）。
- 歩いてホームに入るか、改札を通ると、運転画面の「いまの駅」が、その駅に切り替わる（`app/main.js` の `settle`）。別の路線の駅なら、路線も切り替わる。
- スクーターの速さは 60 km/h まで。Shift を押している間は 30 km/h まで（`app/walker.js`）。
- スクーターは `app/scooter.js`。形は、真横から撮った写真の画素の座標から作り、公表値の軸距で縮尺を合わせてある。乗る間だけかぶるヘルメットは `app/helmet.js`。

## 陰影の焼き直し

陰影は Blender で計算して、ファイルに焼いてある。形を変えたら焼き直す。`pack_town.py` には numpy・scipy・pillow が要る。

- 街（建物・駅・線路・木・地形）を変えたら、`app/light/` を作り直す。書き出しは、開いたブラウザーの題名が「書き出しました」になるまで待つ。

```powershell
python scripts/export_town.py 街の形のフォルダー  # http://localhost:8770/ と、続けて http://localhost:8770/?city（外側の街）を開く
blender -b --factory-startup -P scripts/bake_town.py -- 街の形のフォルダー 焼いた値のフォルダー
python scripts/pack_town.py 焼いた値のフォルダー app/light
```

- 建物と高架の細かい陰影（壁の際・建物のすき間・屋上・橋脚の足元・高架の裏）は、同じ街の形から 0.5 m 間隔で焼き、`app/near/` に入れる。街の形を変えたら、上の `app/light/` に続けて作り直し、`app/bake.js` の `NEAR_VERSION` を上げる。近く（740 m まで）だけに重ねる。焼く計算は、分担を付けて3つ同時に動かすと約8分で終わる。

```powershell
0..2 | ForEach-Object -Parallel { blender -b --factory-startup -P scripts/bake_near.py -- 街の形のフォルダー 焼いた値のフォルダー "$_/3" }
uv run --no-project --with numpy --with scipy --with pillow python scripts/pack_near.py 焼いた値のフォルダー app/near
```

- 外側の街まで合わせると795区画あり、どちらも1時間以上かかる。末尾に `0/2` と `1/2` を付けると分担して焼き、途中で止めても続きから焼ける。`-3,4 -3,5` のように番号を書くと、その区画だけを焼く。
- 一部の区画だけ焼いたときは、その `.webp` だけを `app/light/`（`app/near/`）へ写し、`tiles.json` は上書きしない。

- 車両の外側を変えたら、その車両の `app/textures/train*.jpg` を作り直し、`app/bake.js` の `train${sheet}.jpg?v=` を上げる。側面・屋根・正面を1枚に収めてある。

```powershell
blender -b --factory-startup -P scripts/bake_train.py -- e233-nambu-6cars.glb app/textures
blender -b --factory-startup -P scripts/bake_train.py -- e235-yokosuka.glb app/textures e235
blender -b --factory-startup -P scripts/bake_train.py -- odakyu-4000.glb app/textures odakyu
blender -b --factory-startup -P scripts/bake_train.py -- keikyu-1000.glb app/textures keikyu
blender -b --factory-startup -P scripts/bake_train.py -- n700s.glb app/textures n700s
blender -b --factory-startup -P scripts/bake_train.py -- e233-green.glb app/textures green
```

## 公開の手順

変更したら、版番号を上げ、コミットと push をしてから、`aws s3 sync` で S3 へ上げる。

### 1. 版番号を上げる

配信元の Cloudflare は、js・css・データを長くキャッシュする。`no-cache` を付けても効かないので、URL の `?v=` を変えて新しいファイルを読ませる。

- js か css を1つでも変えたら、`app/*.js` のすべての import と `index.html` の `?v=` を、同じ新しい番号にそろえる。
- `app/data/` を変えたら `app/route.js`（`shops.json` は `app/shops.js`）の、`app/data/city/` を変えたら `app/city.js` の、`app/logos/` を変えたら `app/plaza.js` と `app/shops.js` の、`app/textures/` を変えたら `app/surface.js`（`train*.jpg` と `cabin*.webp` は `app/bake.js`、`fixture-*.jpg` は `app/shade.js`）の、`app/light/` を変えたら `app/bake.js` の、`models/` を変えたら `app/avatar.js` の `?v=` を、直下の `.glb` を変えたら `app/main.js`・`app/rides.js` の `?v=` を上げる。`models/ningen-web.vrm` は、元の `models/ningen.vrm` から `scripts/slim_avatar.py` で作る。

### 2. S3 へ上げる

`aws s3 cp` でファイルを1つずつ上げず、`aws s3 sync` を使う。リポジトリの直下で、PowerShell から上から順に実行する。`index.html` は、ほかがすべて成功してから最後に上げる。

```powershell
$to = 's3://1finity/static/nambu-line'
$common = '--region', 'ap-south-1', '--cache-control', 'no-cache'

aws s3 sync app "$to/app" @common --exclude '*' --include '*.js' --include '*.mjs' --content-type 'text/javascript; charset=utf-8'
aws s3 sync app "$to/app" @common --exclude '*' --include '*.css' --content-type 'text/css; charset=utf-8'
aws s3 sync app "$to/app" @common --exclude '*.js' --exclude '*.mjs' --exclude '*.css'
aws s3 sync . $to @common --exclude '*' --include 'favicon.svg' --include 'og-image.jpg' --include 'train-nambu-v0.2.2.mp3' --include 'train-yokosuka-v1.0.0.mp3'
aws s3 sync . $to @common --exclude '*' --include 'e233-nambu-6cars.glb' --include 'e235-yokosuka.glb' --include 'odakyu-4000.glb' --include 'keikyu-1000.glb' --include 'n700s.glb' --include 'e233-green.glb' --include 'e233-green-cabin.glb' --include 'n700s-cabin.glb' --content-type 'model/gltf-binary'
aws s3 sync models "$to/models" @common --exclude '*' --include 'ningen-web.vrm' --content-type 'model/gltf-binary'

aws s3 sync . $to @common --exclude '*' --include 'index.html' --content-type 'text/html; charset=utf-8'
```

- 送られるファイルを先に見るには、各行に `--dryrun` を付ける。
- 直下を sync するときは、必ず `--exclude '*'` から始める。省くと `.git` や `.claude` まで公開される。直下に公開するファイルを足したら、`--include` も足す。
- `--delete` は付けない。前の版を開いている人のファイルまで消えることがある。
- 複数の `aws` を同時に動かさない。認証の回数制限（429）で失敗する。
- セッションが切れていたら、`aws login` をやり直す。

### 3. 確かめる

S3 の URL ではなく、利用者が開く https://nambu.hikari-dev.com/ で、新しい `?v=` のファイルが読まれ、エラーなく動くことを見る。

## リアルな街のサンプル

`samples/street/` は、路地をリアルに描く独立したサンプルで、公開の手順の対象に入れていない。手元のサーバーで `/samples/street/` を開く。写真素材（CC0）は、ページが Poly Haven から直接読む。`?webgl` を付けると WebGL2 で、`?light` を付けると間接光（SSGI）なしで描く。
