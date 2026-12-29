[out:json][timeout:120][bbox:35.46,139.45,35.65,139.81];
(
nwr["shop"="convenience"];
nwr["name"~"セブン|7-Eleven|ローソン|ファミリーマート|成城石井|吉野家|すき家|ガスト|マクドナルド|銀行.*ATM|ATM|ゆうちょ"];
nwr["amenity"="atm"];
nwr["atm"="yes"]["amenity"="bank"];
nwr["amenity"="bank"];
nwr["amenity"="post_office"];
nwr["amenity"="post_box"];
nwr["amenity"="place_of_worship"]["religion"="shinto"];
nwr["building"="shrine"];
nwr["man_made"="torii"];
nwr["historic"="wayside_shrine"];
);
out geom;
