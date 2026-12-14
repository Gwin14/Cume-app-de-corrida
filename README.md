# Cume

Corra ou caminhe e suba montanhas, arranha-céus e monumentos famosos. Cada atividade vira altitude na sua jornada: Everest, Burj Khalifa, Torre Eiffel, Pão de Açúcar, Cristo Redentor e mais de 40 lugares, todos em 3D. Há temporadas com prazo, expedições em grupo (iOS) e o app fala português, inglês, espanhol, francês, alemão e italiano.

## Rodar

```bash
npm install
npx expo start
```

Abra no **Expo Go** (iOS ou Android). Tudo funciona no Expo Go, com estas trocas:

| Recurso | Expo Go | Build de desenvolvimento |
| --- | --- | --- |
| Gravar atividade | GPS em primeiro plano ou GPS simulado | GPS em segundo plano |
| Apple Saúde / Health Connect | Treinos de exemplo | Leitura e escrita reais |
| Widget e Live Activity | Desligados | iOS (widget + Dynamic Island) e widget Android |
| Expedições em grupo | Ocultas | iOS, com iCloud (CloudKit) |

Para o build completo:

```bash
npx expo run:ios
```

```bash
npx eas-cli@latest build --profile development
```

## Estrutura

- `src/app`: rotas (Expo Router). Abas: Jornada, Atividades, Cumes, Você.
- `src/domain`: regras do jogo (créditos, marcos, sequência, missões, conquistas, recordes).
- `src/three`: modelos 3D procedurais (three.js em expo-gl), sem arquivos de modelo.
- `src/services`: GPS, saúde, importação GPX/TCX, voz, notificações, widgets e Live Activity.
- `src/widgets`: widget da jornada e Live Activity da corrida (expo-widgets).

- `src/i18n`: textos de todas as telas, avisos, voz, widgets e conquistas (`locales/*.ts`) e dos cumes e marcos (`content/*.ts`).
- `modules/cloud-groups`: módulo Expo nativo (Swift) que fala com o CloudKit.

Os dados ficam só no aparelho (SQLite key-value). Não há conta nem servidor próprio. As expedições em grupo sincronizam pelo iCloud só nome, foto e altitude; nunca rota ou localização.

## Idiomas e regiões

- Idiomas: pt-BR (fonte), en, es, fr, de e it. O app segue o idioma do aparelho e pode ser trocado em Ajustes › Idioma.
- Números, datas e unidades (km/mi, m/ft) seguem a região do aparelho.
- `src/i18n/locales/pt.ts` é a fonte. As outras línguas têm o tipo `Dict`, então o `tsc` acusa qualquer chave faltando.
- Cumes: o texto em português fica em `src/data/landmarks.ts`; as traduções ficam em `src/i18n/content/<idioma>.ts`, por id, com os marcos na mesma ordem dos dados. Se faltar uma tradução, vale a do inglês e depois a do português.
- A região do aparelho destaca os cumes próximos (`src/i18n/regions.ts`): eles aparecem primeiro, numa seção “Perto de você”, e pesam na recomendação inicial. Todos continuam disponíveis para todos.

Cumes regionais adicionados:

| Região | Cumes |
| --- | --- |
| EUA e Canadá | Mount Whitney, Half Dome, Empire State, CN Tower |
| Reino Unido | Ben Nevis, Snowdon |
| Espanha | Teide, Mulhacén, Sagrada Família |
| México | Pico de Orizaba, Pirâmide do Sol |
| Peru | Huayna Picchu |
| França | Puy de Dôme, Mont-Saint-Michel |
| Alemanha e Áustria | Zugspitze, Catedral de Colônia, Großglockner |
| Itália | Etna, Vesúvio, Tre Cime di Lavaredo |

## Temporadas

Desafios com início e fim (`src/data/seasons.ts`). Cada temporada tem um cume exclusivo, contagem regressiva e uma medalha para quem chega ao topo dentro do prazo.

Para criar uma temporada, sem tocar em lógica:

1. Acrescente uma entrada em `SEASONS` (`id`, `landmarkId`, `window`, `goalKm`, `icon`). Datas `MM-DD` se repetem todo ano; `AAAA-MM-DD` valem uma vez só.
2. Se o cume for exclusivo, crie-o em `src/data/landmarks.ts` com `season: '<id>'` (ele sai do catálogo comum) e traduza-o em `src/i18n/content/*.ts`.
3. Escreva `seasons.list.<id>` (`title`, `blurb`, `badge`) em cada arquivo de `src/i18n/locales/`.

## Expedições em grupo (CloudKit)

Grupos sobem um cume juntos, com prazo, somando a altitude de todos. Cada membro vê o progresso e o ranking, e o convite vai por link (`cume://expeditions/<código>`) ou pelo código de 8 letras. Só no iOS; no Android a função fica oculta.

Usa o banco **público** do container `iCloud.app.cume.ios`. Não há custo nem backend. Configuração, uma vez:

1. No Apple Developer, crie o container `iCloud.app.cume.ios` e ative iCloud/CloudKit no App ID. Os entitlements já estão em `app.json`.
2. No CloudKit Console, ambiente Development, crie os record types:
   - `Expedition`: `code` (String), `name` (String), `landmarkId` (String), `startAt` (Date/Time), `endAt` (Date/Time), `metersPerKm` (Double), `ownerName` (String).
   - `ExpeditionMember`: `code` (String), `name` (String), `climbed` (Double), `activities` (Int64), `updatedAt` (Date/Time), `avatar` (Asset).
3. Crie os índices: `code` como **Queryable** em `ExpeditionMember` e `recordName` como **Queryable** nos dois tipos.
4. Em Security Roles, deixe `_world` só com leitura e `_icloud` com criação (é o padrão). Cada pessoa só altera o próprio registro.
5. Rode o app uma vez em Development e depois faça **Deploy Schema Changes** para Production antes de publicar.

É preciso um build de desenvolvimento (`npx expo run:ios` ou EAS) com uma conta iCloud logada no aparelho.
