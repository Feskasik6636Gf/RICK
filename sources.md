# Источники
- Озвучка Dyatlov: файл пользователя (ElevenLabs), public/audio/voice.mp3.
- Озвучка Tide («Our town sits inside a stomach…»): файл пользователя, public/audio/tide_voice.mp3 (английская, 69 с). Тайминги слов — faster-whisper, src/tide/words.ts.
- Шрифт субтитров: Titan One (Google Fonts, OFL), public/fonts/TitanOne.ttf. В Dyatlov (русский текст) для кириллицы подставляется Nunito Black; в Tide текст английский — только Titan One.
- Звуковые эффекты Tide: пак roblox-story-kit (public/sfx/*.wav: whoosh, boom, thud, rope, hammer, clink, cheer, crowd, gasp, sparkle, ding, rise, splat, wind, stomp, glitch, zombie, footsteps, place, pop, door, crickets) + синтез кодом в scripts/mix_tide.py (сердцебиение, бульканье, кашель, рвотные спазмы, шипение, колокола, риферы, дрон и музыка).
- Музыка, ветер, эффекты Dyatlov: синтезированы кодом в scripts/mix.py.
- Картинка: three.js + Remotion, всё кодом (мир, люди-человечки, камера).
