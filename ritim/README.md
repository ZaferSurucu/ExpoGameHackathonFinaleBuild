# GEON Ritim

Tarayıcıda çalışan ritimli şekil oyunu. Her şekil, şarkının ana melodisindeki bir notadır.

- `src/song.js`: şarkı ve engel haritası (tek kaynak). Tempo, bölümler ve notalar burada değişir.
- `src/synth.js`: Web Audio ile üretilen enstrümanlar ve altyapı.
- `src/main.js`: sahne, kontroller, yakalama kuralları.
- `vendor/`: three.js 0.170.0 (MIT).

Windows'ta `OyunuAc.bat` dosyasına çift tıklamak yeter, deneme sürümü tarayıcıda açılır. Başka sistemde çalıştırmak için bu klasörde `python -m http.server 8000`, sonra http://localhost:8000. Dosyaya çift tıklamak yetmez, modüller bir sunucu ister.

## Tasarımlar

`src/themes.js` içindeki her nesne bir dünyadır; `src/world.js` onu çizer. `designs.html` hepsini yan yana gösterir, `index.html` ise `<body data-theme="...">` içindeki dünyayı kullanır.

## Deneme sürümü

`deneme.html` yeni oynanışı açar (`<body data-song="plus">`): uzun nota, oklu şekil, hayalet, seri katmanları ve tam vuruş. İki şarkısı var: kolay `EASY` ve zor `PLUS`, ikisi de `src/song.js` içinde. `index.html` klasik şarkıyla kalır.

Şarkı bir turda biter (`finish`): yüzdenin 80'i yakalanan şekillerden, 20'si tam vuruşlardan gelir, not `GRADES` listesinden seçilir. İstenirse aynı puanla daha hızlı bir tura geçilir (`nextLap`). Tam vuruşun sesi `synth.js` içindeki `spark`.

Kenardayken dışa basmak davul çalar; o an duvar paneli varsa akor patlar, 20 puan gelir ve panel kaçırılmadıkça süren el davulları eklenir (`placeWalls`, `slam`, `grooveStep`). Puan kademeleri `src/main.js` içindeki `RANKS` ve `RANK_AT` ile, şarkıya göre ölçeği `song.rank` ile ayarlanır. Kademe, ölçü başında puan sınırını ekranda gösterir (`#mark`), yolun rengini değiştirir ve şarkıyı yarım ses yükseltir (`planRankUp`, `levelUp`, `lift`).
