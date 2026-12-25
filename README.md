# Autka

Przeglądarkowa gra 3D o budowaniu dróg. Łączysz garaże z fabrykami tego samego koloru, a kurierzy sami rozwożą paczki. Miasto rośnie, ruch gęstnieje i trzeba go rozładować.

## Jak zagrać

**[Zagraj w przeglądarce](https://ponurypancernik.github.io/Autka/)**

Możesz też pobrać repozytorium i otworzyć `index.html` w przeglądarce z WebGL 2. Nic nie trzeba instalować, a pobrana gra działa też bez internetu.

## Co jest w grze

- trzy mapy: Równina, Kanał i Kamieniołom
- drogi jednokierunkowe, ronda, światła, mosty i autostrady
- podwójne fabryki w dwóch kolorach
- losowe wypadki, od pękniętej opony po karambol, i służba drogowa
- automatyczny zapis, osobny dla każdej mapy

## Sterowanie

| Klawisz | Działanie |
| --- | --- |
| Przeciągnięcie myszą | budowa drogi |
| Prawy przycisk | usuwanie |
| Kółko myszy | przybliżanie; wciśnięte przesuwa widok |
| A, D | płynny obrót kamery |
| Q, E | obrót o 45° |
| 1–6 | wybór narzędzia |
| Spacja, F, M | pauza, tempo, dźwięk |

## Pliki

- `sim.js`: zasady gry
- `render3d.js`: silnik WebGL 2
- `models.js`: modele 3D
- `game.js`: scena, sterowanie i dźwięk
- `bot.test.js`: testy z botem, `node bot.test.js` (trwają kilka minut)
